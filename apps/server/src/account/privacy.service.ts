import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  normalizePrivacy,
  type BlockedPlayer,
  type PrivacySettings,
  type UpdatePrivacyBody,
} from '@poker/protocol';
import { nanoid } from 'nanoid';
import { DataSource } from 'typeorm';
import { AuthService } from '../auth/auth.service.js';
import type { User } from '../auth/auth.types.js';
import { dataSourceAsQueryable } from '../database/queryable.js';
import type { Queryable } from '../database/queryable.js';

@Injectable()
export class PrivacyService implements OnModuleInit {
  private pool: Queryable | null = null;
  private blocks = new Map<string, { id: string; blockerId: string; blockedId: string; reason: string | null; createdAt: number }>();

  constructor(
    private readonly auth: AuthService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async onModuleInit(): Promise<void> {
    this.pool = dataSourceAsQueryable(this.dataSource);
    try {
      const rows = await this.pool.query(
        `SELECT id, blocker_id, blocked_id, reason, created_at FROM user_blocks`,
      );
      for (const row of rows.rows as {
        id: string;
        blocker_id: string;
        blocked_id: string;
        reason: string | null;
        created_at: Date | string;
      }[]) {
        this.blocks.set(row.id, {
          id: row.id,
          blockerId: row.blocker_id,
          blockedId: row.blocked_id,
          reason: row.reason,
          createdAt:
            row.created_at instanceof Date
              ? row.created_at.getTime()
              : new Date(row.created_at).getTime(),
        });
      }
    } catch {
      // Table may not exist yet on the first boot before AuthStore alters schema.
    }
  }

  privacyOf(user: User): PrivacySettings {
    return normalizePrivacy(user.privacy);
  }

  async updatePrivacy(userId: string, patch: UpdatePrivacyBody): Promise<PrivacySettings> {
    const user = this.auth.getUser(userId);
    const next = normalizePrivacy({ ...this.privacyOf(user!), ...patch });
    await this.auth.setPrivacy(userId, next);
    return next;
  }

  isBlockedEitherWay(a: string, b: string): boolean {
    for (const row of this.blocks.values()) {
      if (
        (row.blockerId === a && row.blockedId === b) ||
        (row.blockerId === b && row.blockedId === a)
      ) {
        return true;
      }
    }
    return false;
  }

  blockedIds(userId: string): Set<string> {
    const ids = new Set<string>();
    for (const row of this.blocks.values()) {
      if (row.blockerId === userId) ids.add(row.blockedId);
    }
    return ids;
  }

  canSeeProfile(viewerId: string | null, subject: User, areFriends: boolean): boolean {
    if (viewerId === subject.id) return true;
    if (viewerId && this.isBlockedEitherWay(viewerId, subject.id)) return false;
    const visibility = this.privacyOf(subject).profileVisibility;
    if (visibility === 'everyone') return true;
    if (visibility === 'friends') return areFriends;
    return false;
  }

  canReceiveInvite(fromId: string, to: User, areFriends: boolean, kind: 'table' | 'challenge'): boolean {
    if (this.isBlockedEitherWay(fromId, to.id)) return false;
    const privacy = this.privacyOf(to);
    const scope = kind === 'table' ? privacy.tableInvitesFrom : privacy.challengesFrom;
    return scope === 'everyone' || areFriends;
  }

  showsOnline(user: User): boolean {
    return this.privacyOf(user).showOnlineStatus;
  }

  allowsSuggestions(user: User): boolean {
    return this.privacyOf(user).allowFriendSuggestions;
  }

  sharesHands(user: User): boolean {
    return this.privacyOf(user).shareHandsWithFriends;
  }

  listBlocks(userId: string): BlockedPlayer[] {
    const out: BlockedPlayer[] = [];
    for (const row of this.blocks.values()) {
      if (row.blockerId !== userId) continue;
      const other = this.auth.getUser(row.blockedId);
      if (!other) continue;
      out.push({
        userId: other.id,
        username: other.username,
        name: other.name,
        avatarId: other.avatarId,
        avatarUrl: other.avatarUrl,
        reason: row.reason,
        blockedAt: row.createdAt,
      });
    }
    return out.sort((a, b) => b.blockedAt - a.blockedAt);
  }

  async block(blockerId: string, blockedId: string, reason?: string): Promise<BlockedPlayer> {
    if (blockerId === blockedId) throw new Error('You cannot block yourself');
    const other = this.auth.getUser(blockedId);
    if (!other) throw new Error('Player not found');
    const existing = [...this.blocks.values()].find(
      (row) => row.blockerId === blockerId && row.blockedId === blockedId,
    );
    if (existing) {
      return this.listBlocks(blockerId).find((row) => row.userId === blockedId)!;
    }
    const row = {
      id: nanoid(),
      blockerId,
      blockedId,
      reason: reason?.trim() ? reason.trim().slice(0, 120) : null,
      createdAt: Date.now(),
    };
    this.blocks.set(row.id, row);
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO user_blocks (id, blocker_id, blocked_id, reason, created_at)
         VALUES ($1, $2, $3, $4, to_timestamp($5 / 1000.0))
         ON CONFLICT (blocker_id, blocked_id) DO NOTHING`,
        [row.id, blockerId, blockedId, row.reason, row.createdAt],
      );
    }
    return {
      userId: other.id,
      username: other.username,
      name: other.name,
      avatarId: other.avatarId,
      avatarUrl: other.avatarUrl,
      reason: row.reason,
      blockedAt: row.createdAt,
    };
  }

  async unblock(blockerId: string, blockedId: string): Promise<void> {
    for (const [id, row] of this.blocks) {
      if (row.blockerId === blockerId && row.blockedId === blockedId) this.blocks.delete(id);
    }
    if (this.pool) {
      await this.pool.query(`DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2`, [
        blockerId,
        blockedId,
      ]);
    }
  }

  purgeUser(userId: string): void {
    for (const [id, row] of this.blocks) {
      if (row.blockerId === userId || row.blockedId === userId) this.blocks.delete(id);
    }
  }
}

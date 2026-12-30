import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DmConversationEntity, DmMessageEntity } from '@poker/db';
import { DM_TEXT_MAX, type DmConversation, type DmMessage, type DmPeer } from '@poker/protocol';
import { nanoid } from 'nanoid';
import { DataSource, type Repository } from 'typeorm';
import { AuthService } from '../auth/auth.service.js';
import { PrivacyService } from '../account/privacy.service.js';
import { FriendsService } from '../friends/friends.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PresenceService } from '../presence/presence.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';

const MESSAGE_PAGE_SIZE = 50;
const RATE_MAX = 10;
const RATE_WINDOW_MS = 5_000;

function pairKey(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

function previewText(text: string, max = 140): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

@Injectable()
export class DmsService {
  private readonly conversations: Repository<DmConversationEntity>;
  private readonly messages: Repository<DmMessageEntity>;
  private readonly rateBuckets = new Map<string, number[]>();

  constructor(
    @InjectDataSource() dataSource: DataSource,
    private readonly auth: AuthService,
    private readonly friends: FriendsService,
    private readonly presence: PresenceService,
    private readonly realtime: RealtimeService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly privacy?: PrivacyService,
  ) {
    this.conversations = dataSource.getRepository(DmConversationEntity);
    this.messages = dataSource.getRepository(DmMessageEntity);
  }

  async listConversations(userId: string): Promise<DmConversation[]> {
    const rows = await this.conversations
      .createQueryBuilder('c')
      .where('c.user_low_id = :userId OR c.user_high_id = :userId', { userId })
      .andWhere('c.last_message_at IS NOT NULL')
      .orderBy('c.last_message_at', 'DESC')
      .take(100)
      .getMany();

    const out: DmConversation[] = [];
    for (const row of rows) {
      const view = this.toConversationView(row, userId);
      if (!view) continue;
      view.unreadCount = await this.countUnread(row, userId);
      out.push(view);
    }
    return out;
  }

  async getThread(
    userId: string,
    peerUserId: string,
    options?: { before?: string; limit?: number },
  ): Promise<{
    conversation: DmConversation;
    messages: DmMessage[];
    nextBefore: string | null;
  }> {
    await this.requireFriends(userId, peerUserId);
    const conversation = await this.getOrCreateConversation(userId, peerUserId);
    const limit = Math.min(Math.max(options?.limit ?? MESSAGE_PAGE_SIZE, 1), 100);

    const qb = this.messages
      .createQueryBuilder('m')
      .where('m.conversation_id = :conversationId', { conversationId: conversation.id })
      .orderBy('m.created_at', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .take(limit + 1);

    if (options?.before) {
      const beforeMsg = await this.messages.findOne({
        where: { id: options.before, conversationId: conversation.id },
      });
      if (beforeMsg) {
        qb.andWhere(
          '(m.created_at < :beforeAt OR (m.created_at = :beforeAt AND m.id < :beforeId))',
          { beforeAt: beforeMsg.createdAt, beforeId: beforeMsg.id },
        );
      }
    }

    const rows = await qb.getMany();
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const messages = page.reverse().map((m) => this.toMessageView(m));
    const nextBefore = hasMore ? (page[0]?.id ?? null) : null;

    const view = this.toConversationView(conversation, userId);
    if (!view) throw new NotFoundException({ error: 'Friend not found' });

    return { conversation: view, messages, nextBefore };
  }

  async sendMessage(userId: string, peerUserId: string, textRaw: string): Promise<{
    message: DmMessage;
    conversation: DmConversation;
  }> {
    const text = textRaw.trim();
    if (!text) throw new BadRequestException({ error: 'Message required' });
    if (text.length > DM_TEXT_MAX) {
      throw new BadRequestException({ error: `Message too long (max ${DM_TEXT_MAX})` });
    }
    if (!this.rateLimit(userId)) {
      throw new BadRequestException({ error: 'Slow down — too many messages' });
    }

    await this.requireFriends(userId, peerUserId);
    if (this.privacy?.isBlockedEitherWay(userId, peerUserId)) {
      throw new ForbiddenException({ error: 'You cannot message this player' });
    }
    const conversation = await this.getOrCreateConversation(userId, peerUserId);
    const now = new Date();
    const message = this.messages.create({
      id: nanoid(12),
      conversationId: conversation.id,
      senderId: userId,
      text,
      createdAt: now,
    });
    await this.messages.save(message);

    conversation.lastMessageAt = now;
    conversation.lastMessageText = previewText(text);
    conversation.lastMessageSenderId = userId;
    if (conversation.userLowId === userId) {
      conversation.userLowLastReadAt = now;
    } else {
      conversation.userHighLastReadAt = now;
    }
    await this.conversations.save(conversation);

    const messageView = this.toMessageView(message);
    const senderView = this.toConversationView(conversation, userId);
    const peerView = this.toConversationView(conversation, peerUserId);
    if (!senderView || !peerView) {
      throw new NotFoundException({ error: 'Friend not found' });
    }

    const payload = { type: 'dm_message' as const, message: messageView, conversation: peerView };
    this.realtime.sendToUser(peerUserId, payload);
    this.realtime.sendToUser(userId, {
      type: 'dm_message' as const,
      message: messageView,
      conversation: senderView,
    });

    const sender = this.auth.getUser(userId);
    const senderName = sender?.username || sender?.name || 'A friend';
    void this.notifications?.notify(peerUserId, {
      type: 'dm_message',
      title: senderName,
      body: previewText(text, 120),
      href: `/messages/${encodeURIComponent(userId)}`,
      actorUserId: userId,
      payload: { conversationId: conversation.id, messageId: message.id },
      dedupeKey: `dm_message:${message.id}`,
    });

    return { message: messageView, conversation: senderView };
  }

  async markRead(userId: string, peerUserId: string): Promise<{ ok: true; conversation: DmConversation }> {
    await this.requireFriends(userId, peerUserId);
    const conversation = await this.getOrCreateConversation(userId, peerUserId);
    const now = new Date();
    if (conversation.userLowId === userId) {
      conversation.userLowLastReadAt = now;
    } else {
      conversation.userHighLastReadAt = now;
    }
    await this.conversations.save(conversation);
    const view = this.toConversationView(conversation, userId);
    if (!view) throw new NotFoundException({ error: 'Friend not found' });
    return { ok: true, conversation: view };
  }

  private async requireFriends(userId: string, peerUserId: string): Promise<void> {
    if (!peerUserId || peerUserId === userId) {
      throw new BadRequestException({ error: 'Invalid recipient' });
    }
    const { relationship } = await this.friends.getRelationship(userId, peerUserId);
    if (relationship !== 'friends') {
      throw new ForbiddenException({ error: 'You can only message friends' });
    }
  }

  private async getOrCreateConversation(
    userId: string,
    peerUserId: string,
  ): Promise<DmConversationEntity> {
    const [userLowId, userHighId] = pairKey(userId, peerUserId);
    const existing = await this.conversations.findOne({ where: { userLowId, userHighId } });
    if (existing) return existing;

    const created = this.conversations.create({
      id: nanoid(12),
      userLowId,
      userHighId,
      lastMessageAt: null,
      lastMessageText: null,
      lastMessageSenderId: null,
      userLowLastReadAt: null,
      userHighLastReadAt: null,
    });
    try {
      return await this.conversations.save(created);
    } catch {
      const raced = await this.conversations.findOne({ where: { userLowId, userHighId } });
      if (raced) return raced;
      throw new BadRequestException({ error: 'Could not open conversation' });
    }
  }

  private toPeer(userId: string): DmPeer | null {
    const user = this.auth.getUser(userId);
    if (!user) return null;
    return {
      userId: user.id,
      name: user.name,
      username: user.username,
      avatarId: user.avatarId,
      avatarUrl: user.avatarUrl,
      online: this.presence.isOnline(user.id),
    };
  }

  private toConversationView(row: DmConversationEntity, viewerId: string): DmConversation | null {
    const peerId = row.userLowId === viewerId ? row.userHighId : row.userLowId;
    const peer = this.toPeer(peerId);
    if (!peer) return null;
    return {
      id: row.id,
      peer,
      lastMessageText: row.lastMessageText,
      lastMessageAt: row.lastMessageAt?.toISOString() ?? null,
      lastMessageSenderId: row.lastMessageSenderId,
      unreadCount: this.unreadCount(row, viewerId),
    };
  }

  private async countUnread(row: DmConversationEntity, viewerId: string): Promise<number> {
    const lastRead = row.userLowId === viewerId ? row.userLowLastReadAt : row.userHighLastReadAt;
    const qb = this.messages
      .createQueryBuilder('m')
      .where('m.conversation_id = :id', { id: row.id })
      .andWhere('m.sender_id <> :viewerId', { viewerId });
    if (lastRead) qb.andWhere('m.created_at > :lastRead', { lastRead });
    return qb.getCount();
  }

  private unreadCount(row: DmConversationEntity, viewerId: string): number {
    if (!row.lastMessageAt || row.lastMessageSenderId === viewerId) return 0;
    const lastRead =
      row.userLowId === viewerId ? row.userLowLastReadAt : row.userHighLastReadAt;
    if (!lastRead) return 1;
    return row.lastMessageAt.getTime() > lastRead.getTime() ? 1 : 0;
  }

  private toMessageView(row: DmMessageEntity): DmMessage {
    return {
      id: row.id,
      conversationId: row.conversationId,
      senderId: row.senderId,
      text: row.text,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private rateLimit(userId: string): boolean {
    const now = Date.now();
    const prev = this.rateBuckets.get(userId) ?? [];
    const recent = prev.filter((t) => now - t < RATE_WINDOW_MS);
    if (recent.length >= RATE_MAX) {
      this.rateBuckets.set(userId, recent);
      return false;
    }
    recent.push(now);
    this.rateBuckets.set(userId, recent);
    return true;
  }
}

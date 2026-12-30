import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  learnModulesDone,
  type TrophyDefinition,
  type TrophyShelfItem,
} from '@poker/protocol';
import { DataSource } from 'typeorm';
import { AuthService } from '../auth/auth.service.js';
import { ContestsService } from '../contests/contests.service.js';
import { dataSourceAsQueryable } from '../database/queryable.js';
import { FriendsService } from '../friends/friends.service.js';
import { HistoryService } from '../history/history.service.js';
import type { TogetherTableMeta } from '../history/tables-together.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import { TrophyStore } from './trophy.store.js';

export type TrophyStats = Record<string, number>;

export function trophyIdsToAward(
  catalog: TrophyDefinition[],
  stats: TrophyStats,
  earnedIds: Iterable<string>,
): string[] {
  const earned = new Set(earnedIds);
  return catalog
    .filter((trophy) => trophy.enabled && !earned.has(trophy.id) && (stats[trophy.metric] ?? 0) >= trophy.threshold)
    .map((trophy) => trophy.id);
}

export function shelfRows(
  catalog: TrophyDefinition[],
  stats: TrophyStats,
  earnedAt: Map<string, number>,
  includeLocked: boolean,
): TrophyShelfItem[] {
  const rows = catalog
    .filter((trophy) => trophy.enabled)
    .map((trophy) => {
      const at = earnedAt.get(trophy.id) ?? null;
      return {
        id: trophy.id,
        title: trophy.title,
        criteria: trophy.criteria,
        metric: trophy.metric,
        threshold: trophy.threshold,
        badgeImage: trophy.badgeImage,
        badgeAlt: trophy.badgeAlt,
        earned: at != null,
        earnedAt: at,
        progress: Math.max(0, Math.floor(stats[trophy.metric] ?? 0)),
      } satisfies TrophyShelfItem;
    });
  return includeLocked ? rows : rows.filter((row) => row.earned);
}

@Injectable()
export class TrophyService implements OnModuleInit {
  private readonly store: TrophyStore;

  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly site: SiteConfigService,
    private readonly auth: AuthService,
    private readonly history: HistoryService,
    private readonly contests: ContestsService,
    private readonly friends: FriendsService,
  ) {
    const dataDir = this.config.get<string>('DATA_DIR') ?? `${process.cwd()}/data`;
    this.store = new TrophyStore(dataDir, dataSourceAsQueryable(this.dataSource));
  }

  async onModuleInit(): Promise<void> {
    await this.store.init();
  }

  /** Unit-test escape hatch. */
  asStore(): TrophyStore {
    return this.store;
  }

  catalog(): TrophyDefinition[] {
    return this.site.getTrophies();
  }

  async purgeUser(userId: string): Promise<void> {
    await this.store.purgeUser(userId);
  }

  async shelfFor(
    userId: string,
    opts: { includeLocked: boolean },
  ): Promise<TrophyShelfItem[]> {
    const catalog = this.site.getTrophies();
    const enabled = catalog.filter((trophy) => trophy.enabled);
    if (enabled.length === 0) return [];
    const stats = await this.statsFor(userId, enabled);
    const earnedRows = await this.store.listForUser(userId);
    const earnedAt = new Map(earnedRows.map((row) => [row.trophyId, row.earnedAt]));
    const newly = trophyIdsToAward(enabled, stats, earnedAt.keys());
    if (newly.length > 0) {
      const at = Date.now();
      await this.store.award(userId, newly, at);
      for (const id of newly) earnedAt.set(id, at);
    }
    return shelfRows(catalog, stats, earnedAt, opts.includeLocked);
  }

  private async statsFor(userId: string, catalog: TrophyDefinition[]): Promise<TrophyStats> {
    const needed = new Set(catalog.map((trophy) => trophy.metric));
    const stats: TrophyStats = {
      hands_played: 0,
      hands_won: 0,
      showdowns_won: 0,
      contests_played: 0,
      contest_wins: 0,
      friends: 0,
      heads_up_tables: 0,
      private_tables_hosted: 0,
      learn_modules: 0,
    };
    const user = this.auth.getUser(userId);
    if (needed.has('hands_played')) {
      stats.hands_played = Math.max(0, Math.floor(user?.handsPlayed ?? 0));
    }
    if (needed.has('learn_modules')) {
      stats.learn_modules = learnModulesDone(user?.learnProgress);
    }
    if (needed.has('hands_won') || needed.has('showdowns_won')) {
      const handStats = await this.history.handStatsForUser(userId);
      stats.hands_won = Math.max(0, Math.floor(handStats.handsWon));
      stats.showdowns_won = Math.max(0, Math.floor(handStats.showdownsWon));
    }
    if (needed.has('contests_played') || needed.has('contest_wins')) {
      const contests = this.contests.listForUser(userId).filter((contest) => contest.status === 'completed');
      const entered = contests.filter((contest) =>
        contest.entrants.some((entrant) => entrant.userId === userId),
      );
      stats.contests_played = entered.length;
      stats.contest_wins = entered.filter((contest) =>
        contest.placements.some((place) => place.userId === userId && place.place === 1),
      ).length;
    }
    if (needed.has('friends')) {
      stats.friends = Math.max(0, Math.floor(await this.friends.countFriends(userId)));
    }
    if (needed.has('heads_up_tables')) {
      stats.heads_up_tables = await this.history.countHeadsUpTables(
        userId,
        (ids: string[], metas: Map<string, TogetherTableMeta>) => this.friends.headsUpTableIds(ids, metas),
      );
    }
    if (needed.has('private_tables_hosted')) {
      stats.private_tables_hosted = await this.history.countPrivateTablesHosted(userId);
    }
    return stats;
  }
}

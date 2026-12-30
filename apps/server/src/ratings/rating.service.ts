import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { PlayerRating, RatingHistoryEntry, RatingOverview, RatingSource } from '@poker/protocol';
import { DataSource } from 'typeorm';
import { dataSourceAsQueryable } from '../database/queryable.js';
import {
  PROVISIONAL_DEVIATION,
  RATING_PERIOD_MS,
  clampDeviation,
  defaultGlicko,
  inflateDeviation,
  updateGlicko,
} from './glicko2.js';
import {
  PostgresRatingStore,
  type RatingChange,
  type RatingEvent,
  type RatingStore,
  type StoredRating,
} from './rating.store.js';
import {
  scoreContest,
  scoreHand,
  type ContestFinish,
  type HandPlayerNet,
  type ScoredEvent,
} from './scoring.js';

export interface RatedHand {
  tableId: string;
  tableName: string;
  handId: string;
  bigBlind: number;
  players: HandPlayerNet[];
}

export interface RatedContest {
  contestId: string;
  name: string;
  finishes: ContestFinish[];
}

export interface RatingDelta {
  before: number;
  after: number;
}

const HISTORY_SCAN = 1000;
const HISTORY_ENTRIES = 10;

function current(stored: StoredRating, now: number): StoredRating {
  const periods = (now - stored.lastRatedAt) / RATING_PERIOD_MS;
  return { ...stored, ...inflateDeviation(stored, periods) };
}

function toView(r: StoredRating): PlayerRating {
  return {
    value: Math.round(r.rating),
    deviation: Math.round(r.deviation),
    provisional: r.deviation > PROVISIONAL_DEVIATION,
    ratedHands: r.ratedHands,
    ratedContests: r.ratedContests,
  };
}

/** Fold consecutive hands at one table into a single entry. Input is newest first. */
export function groupRatingHistory(events: readonly RatingEvent[], limit = HISTORY_ENTRIES): RatingHistoryEntry[] {
  const out: RatingHistoryEntry[] = [];
  for (const e of events) {
    const last = out[out.length - 1];
    if (last && e.source === 'hand' && last.source === 'hand' && last.refId === e.refId) {
      last.ratingBefore = Math.round(e.ratingBefore);
      last.count += 1;
      continue;
    }
    if (out.length >= limit) break;
    out.push({
      id: `${e.source}:${e.sourceId}`,
      source: e.source,
      refId: e.refId,
      label: e.label,
      ratingBefore: Math.round(e.ratingBefore),
      ratingAfter: Math.round(e.ratingAfter),
      count: 1,
      at: e.at,
    });
  }
  return out;
}

export class RatingEngine {
  private chain: Promise<unknown> = Promise.resolve();
  private readonly purged = new Set<string>();

  constructor(private readonly store: RatingStore) {}

  private enqueue<T>(op: () => Promise<T>): Promise<T> {
    const run = this.chain.then(op);
    this.chain = run.catch(() => undefined);
    return run;
  }

  async flush(): Promise<void> {
    await this.chain;
  }

  private async load(userId: string, now: number): Promise<StoredRating> {
    const stored = await this.store.get(userId);
    if (stored) return current(stored, now);
    return {
      ...defaultGlicko(),
      userId,
      ratedHands: 0,
      ratedContests: 0,
      lastRatedAt: now,
      volatilityAt: 0,
    };
  }

  async ratingFor(userId: string, now = Date.now()): Promise<PlayerRating> {
    return toView(await this.load(userId, now));
  }

  async overview(userId: string): Promise<RatingOverview> {
    const [rating, events] = await Promise.all([
      this.ratingFor(userId),
      this.store.recentEvents(userId, HISTORY_SCAN),
    ]);
    return { rating, history: groupRatingHistory(events) };
  }

  recordHand(hand: RatedHand, now = Date.now()): Promise<Map<string, RatingDelta>> {
    return this.record(
      'hand',
      `${hand.tableId}:${hand.handId}`,
      hand.tableId,
      hand.tableName,
      scoreHand(hand.players, hand.bigBlind),
      now,
    );
  }

  recordContest(contest: RatedContest, now = Date.now()): Promise<Map<string, RatingDelta>> {
    return this.record('contest', contest.contestId, contest.contestId, contest.name, scoreContest(contest.finishes), now);
  }

  purgeUser(userId: string): Promise<void> {
    this.purged.add(userId);
    return this.enqueue(() => this.store.purgeUser(userId));
  }

  private record(
    source: RatingSource,
    sourceId: string,
    refId: string,
    label: string,
    event: ScoredEvent,
    now: number,
  ): Promise<Map<string, RatingDelta>> {
    if (event.size === 0) return Promise.resolve(new Map());
    return this.enqueue(async () => {
      const deltas = new Map<string, RatingDelta>();
      if (await this.store.hasEvent(source, sourceId)) return deltas;

      const ids = [...event.keys()].filter((id) => !this.purged.has(id));
      const before = new Map<string, StoredRating>();
      await Promise.all(ids.map(async (id) => before.set(id, await this.load(id, now))));

      const changes: RatingChange[] = [];
      for (const id of ids) {
        const prev = before.get(id)!;
        const outcomes = event
          .get(id)!
          .filter((o) => before.has(o.opponentId))
          .map((o) => ({ opponent: before.get(o.opponentId)!, score: o.score, weight: o.weight }));
        if (outcomes.length === 0) continue;
        const refreshVolatility = now - prev.volatilityAt >= RATING_PERIOD_MS;
        const next = updateGlicko(prev, outcomes, { inflate: false, updateVolatility: refreshVolatility });
        const rating: StoredRating = {
          userId: id,
          rating: next.rating,
          deviation: clampDeviation(next.deviation),
          volatility: next.volatility,
          ratedHands: prev.ratedHands + (source === 'hand' ? 1 : 0),
          ratedContests: prev.ratedContests + (source === 'contest' ? 1 : 0),
          lastRatedAt: Math.max(now, prev.lastRatedAt),
          volatilityAt: refreshVolatility ? now : prev.volatilityAt,
        };
        changes.push({
          rating,
          event: {
            source,
            sourceId,
            userId: id,
            refId,
            label,
            ratingBefore: prev.rating,
            ratingAfter: rating.rating,
            deviationBefore: prev.deviation,
            deviationAfter: rating.deviation,
            at: now,
          },
        });
      }
      if (changes.length === 0 || !(await this.store.apply(changes))) return deltas;
      for (const { event: e } of changes) {
        deltas.set(e.userId, { before: Math.round(e.ratingBefore), after: Math.round(e.ratingAfter) });
      }
      return deltas;
    });
  }
}

@Injectable()
export class RatingService extends RatingEngine implements OnModuleInit, OnModuleDestroy {
  private readonly pg: PostgresRatingStore;

  constructor(@InjectDataSource() dataSource: DataSource) {
    const store = new PostgresRatingStore(dataSourceAsQueryable(dataSource));
    super(store);
    this.pg = store;
  }

  async onModuleInit(): Promise<void> {
    await this.pg.init();
  }

  async onModuleDestroy(): Promise<void> {
    await this.flush();
  }
}

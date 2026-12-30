import type { RatingSource } from '@poker/protocol';
import type { Queryable } from '../database/queryable.js';
import type { GlickoRating } from './glicko2.js';

export interface StoredRating extends GlickoRating {
  userId: string;
  ratedHands: number;
  ratedContests: number;
  lastRatedAt: number;
  volatilityAt: number;
}

export interface RatingEvent {
  source: RatingSource;
  sourceId: string;
  userId: string;
  refId: string;
  label: string;
  ratingBefore: number;
  ratingAfter: number;
  deviationBefore: number;
  deviationAfter: number;
  at: number;
}

export interface RatingChange {
  rating: StoredRating;
  event: RatingEvent;
}

export interface RatingStore {
  init(): Promise<void>;
  get(userId: string): Promise<StoredRating | null>;
  hasEvent(source: RatingSource, sourceId: string): Promise<boolean>;
  /** Atomically write every change. Returns false when the event was already applied. */
  apply(changes: readonly RatingChange[]): Promise<boolean>;
  /** Newest first. */
  recentEvents(userId: string, limit: number): Promise<RatingEvent[]>;
  purgeUser(userId: string): Promise<void>;
}

type Row = Record<string, unknown>;

function ms(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  const n = new Date(value as string).getTime();
  return Number.isFinite(n) ? n : 0;
}

export class PostgresRatingStore implements RatingStore {
  private ready: Promise<void> | null = null;

  constructor(private readonly pool: Queryable) {}

  init(): Promise<void> {
    this.ready ??= (async () => {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS user_ratings (
          user_id text PRIMARY KEY,
          rating double precision NOT NULL,
          deviation double precision NOT NULL,
          volatility double precision NOT NULL,
          rated_hands integer NOT NULL DEFAULT 0,
          rated_contests integer NOT NULL DEFAULT 0,
          last_rated_at timestamptz NOT NULL,
          volatility_at timestamptz NOT NULL
        )
      `);
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS rating_events (
          id bigserial PRIMARY KEY,
          source text NOT NULL,
          source_id text NOT NULL,
          user_id text NOT NULL,
          ref_id text NOT NULL,
          label text NOT NULL,
          rating_before double precision NOT NULL,
          rating_after double precision NOT NULL,
          deviation_before double precision NOT NULL,
          deviation_after double precision NOT NULL,
          created_at timestamptz NOT NULL,
          UNIQUE (source, source_id, user_id)
        )
      `);
      await this.pool.query(
        `CREATE INDEX IF NOT EXISTS rating_events_user_idx ON rating_events (user_id, id DESC)`,
      );
    })().catch((err) => {
      this.ready = null;
      throw err;
    });
    return this.ready;
  }

  async get(userId: string): Promise<StoredRating | null> {
    await this.init();
    const res = await this.pool.query(`SELECT * FROM user_ratings WHERE user_id = $1`, [userId]);
    const row = res.rows[0] as Row | undefined;
    if (!row) return null;
    return {
      userId,
      rating: Number(row.rating),
      deviation: Number(row.deviation),
      volatility: Number(row.volatility),
      ratedHands: Number(row.rated_hands),
      ratedContests: Number(row.rated_contests),
      lastRatedAt: ms(row.last_rated_at),
      volatilityAt: ms(row.volatility_at),
    };
  }

  async hasEvent(source: RatingSource, sourceId: string): Promise<boolean> {
    await this.init();
    const res = await this.pool.query(
      `SELECT 1 FROM rating_events WHERE source = $1 AND source_id = $2 LIMIT 1`,
      [source, sourceId],
    );
    return res.rows.length > 0;
  }

  async apply(changes: readonly RatingChange[]): Promise<boolean> {
    if (changes.length === 0) return false;
    await this.init();
    const rows = changes.map(({ rating: r, event: e }) => ({
      user_id: r.userId,
      rating: r.rating,
      deviation: r.deviation,
      volatility: r.volatility,
      rated_hands: r.ratedHands,
      rated_contests: r.ratedContests,
      last_rated_at: new Date(r.lastRatedAt).toISOString(),
      volatility_at: new Date(r.volatilityAt).toISOString(),
      source: e.source,
      source_id: e.sourceId,
      ref_id: e.refId,
      label: e.label,
      rating_before: e.ratingBefore,
      rating_after: e.ratingAfter,
      deviation_before: e.deviationBefore,
      deviation_after: e.deviationAfter,
      created_at: new Date(e.at).toISOString(),
    }));
    const res = await this.pool.query(
      `WITH input AS (
         SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(
           user_id text, rating double precision, deviation double precision,
           volatility double precision, rated_hands integer, rated_contests integer,
           last_rated_at timestamptz, volatility_at timestamptz, source text, source_id text,
           ref_id text, label text, rating_before double precision, rating_after double precision,
           deviation_before double precision, deviation_after double precision, created_at timestamptz
         )
       ),
       events AS (
         INSERT INTO rating_events (source, source_id, user_id, ref_id, label, rating_before,
           rating_after, deviation_before, deviation_after, created_at)
         SELECT source, source_id, user_id, ref_id, label, rating_before,
           rating_after, deviation_before, deviation_after, created_at
         FROM input
         WHERE NOT EXISTS (
           SELECT 1 FROM rating_events e WHERE e.source = $2 AND e.source_id = $3
         )
         ON CONFLICT (source, source_id, user_id) DO NOTHING
         RETURNING user_id
       )
       INSERT INTO user_ratings (user_id, rating, deviation, volatility, rated_hands,
         rated_contests, last_rated_at, volatility_at)
       SELECT i.user_id, i.rating, i.deviation, i.volatility, i.rated_hands,
         i.rated_contests, i.last_rated_at, i.volatility_at
       FROM input i JOIN events ev ON ev.user_id = i.user_id
       ON CONFLICT (user_id) DO UPDATE SET
         rating = EXCLUDED.rating,
         deviation = EXCLUDED.deviation,
         volatility = EXCLUDED.volatility,
         rated_hands = EXCLUDED.rated_hands,
         rated_contests = EXCLUDED.rated_contests,
         last_rated_at = EXCLUDED.last_rated_at,
         volatility_at = EXCLUDED.volatility_at
       RETURNING user_id`,
      [JSON.stringify(rows), changes[0]!.event.source, changes[0]!.event.sourceId],
    );
    return res.rows.length > 0;
  }

  async recentEvents(userId: string, limit: number): Promise<RatingEvent[]> {
    await this.init();
    const res = await this.pool.query(
      `SELECT * FROM rating_events WHERE user_id = $1 ORDER BY id DESC LIMIT $2`,
      [userId, limit],
    );
    return (res.rows as Row[]).map((row) => ({
      source: row.source as RatingSource,
      sourceId: String(row.source_id),
      userId,
      refId: String(row.ref_id),
      label: String(row.label),
      ratingBefore: Number(row.rating_before),
      ratingAfter: Number(row.rating_after),
      deviationBefore: Number(row.deviation_before),
      deviationAfter: Number(row.deviation_after),
      at: ms(row.created_at),
    }));
  }

  async purgeUser(userId: string): Promise<void> {
    await this.init();
    await this.pool.query(
      `WITH gone AS (DELETE FROM rating_events WHERE user_id = $1)
       DELETE FROM user_ratings WHERE user_id = $1`,
      [userId],
    );
  }
}

/** In-memory store for tests. */
export class MemoryRatingStore implements RatingStore {
  private ratings = new Map<string, StoredRating>();
  private events: RatingEvent[] = [];

  async init(): Promise<void> {}

  async get(userId: string): Promise<StoredRating | null> {
    const r = this.ratings.get(userId);
    return r ? { ...r } : null;
  }

  async hasEvent(source: RatingSource, sourceId: string): Promise<boolean> {
    return this.events.some((e) => e.source === source && e.sourceId === sourceId);
  }

  async apply(changes: readonly RatingChange[]): Promise<boolean> {
    const first = changes[0];
    if (!first || (await this.hasEvent(first.event.source, first.event.sourceId))) return false;
    for (const { rating, event } of changes) {
      this.ratings.set(rating.userId, { ...rating });
      this.events.push({ ...event });
    }
    return true;
  }

  async recentEvents(userId: string, limit: number): Promise<RatingEvent[]> {
    return this.events.filter((e) => e.userId === userId).reverse().slice(0, limit);
  }

  async purgeUser(userId: string): Promise<void> {
    this.ratings.delete(userId);
    this.events = this.events.filter((e) => e.userId !== userId);
  }
}

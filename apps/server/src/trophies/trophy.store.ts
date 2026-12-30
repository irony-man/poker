import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Queryable } from '../database/queryable.js';

export interface TrophyAward {
  userId: string;
  trophyId: string;
  earnedAt: number;
}

type AwardMap = Record<string, Record<string, number>>;

/** Earned trophies. Postgres `user_trophies` when a pool is set, else `data/user-trophies.json`. */
export class TrophyStore {
  private readonly filePath: string;
  private pool: Queryable | null = null;
  private awards: AwardMap = {};
  private loaded = false;
  private schemaReady = false;

  constructor(dataDir = path.join(process.cwd(), 'data'), pool: Queryable | null = null) {
    this.filePath = path.join(dataDir, 'user-trophies.json');
    this.pool = pool;
  }

  setPool(pool: Queryable | null): void {
    this.pool = pool;
  }

  async init(): Promise<void> {
    await this.ensureReady();
  }

  async listForUser(userId: string): Promise<TrophyAward[]> {
    await this.ensureReady();
    if (this.pool) {
      const res = await this.pool.query(
        `SELECT trophy_id, earned_at FROM user_trophies WHERE user_id = $1`,
        [userId],
      );
      return res.rows.flatMap((row) => {
        const rec = row as { trophy_id?: unknown; earned_at?: unknown };
        if (typeof rec.trophy_id !== 'string' || !rec.trophy_id) return [];
        const earnedAt =
          rec.earned_at instanceof Date
            ? rec.earned_at.getTime()
            : typeof rec.earned_at === 'string' || typeof rec.earned_at === 'number'
              ? new Date(rec.earned_at).getTime()
              : Date.now();
        return [
          {
            userId,
            trophyId: rec.trophy_id,
            earnedAt: Number.isFinite(earnedAt) ? earnedAt : Date.now(),
          },
        ];
      });
    }
    const bag = this.awards[userId] ?? {};
    return Object.entries(bag).map(([trophyId, earnedAt]) => ({ userId, trophyId, earnedAt }));
  }

  /** Insert awards that are not already stored. Returns the ids newly written. */
  async award(userId: string, trophyIds: string[], earnedAt = Date.now()): Promise<string[]> {
    const unique = [...new Set(trophyIds.filter((id) => typeof id === 'string' && id.trim()))];
    if (!userId || unique.length === 0) return [];
    await this.ensureReady();
    const existing = new Set((await this.listForUser(userId)).map((row) => row.trophyId));
    const fresh = unique.filter((id) => !existing.has(id));
    if (fresh.length === 0) return [];
    if (this.pool) {
      for (const trophyId of fresh) {
        await this.pool.query(
          `INSERT INTO user_trophies (user_id, trophy_id, earned_at)
           VALUES ($1, $2, to_timestamp($3 / 1000.0))
           ON CONFLICT (user_id, trophy_id) DO NOTHING`,
          [userId, trophyId, earnedAt],
        );
      }
      return fresh;
    }
    const bag = { ...(this.awards[userId] ?? {}) };
    for (const trophyId of fresh) bag[trophyId] = earnedAt;
    this.awards[userId] = bag;
    await this.persistFile();
    return fresh;
  }

  async purgeUser(userId: string): Promise<void> {
    if (!userId) return;
    await this.ensureReady();
    if (this.pool) {
      await this.pool.query(`DELETE FROM user_trophies WHERE user_id = $1`, [userId]);
      return;
    }
    if (!this.awards[userId]) return;
    delete this.awards[userId];
    await this.persistFile();
  }

  private async ensureReady(): Promise<void> {
    if (this.pool) {
      if (this.schemaReady) return;
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS user_trophies (
          user_id text NOT NULL,
          trophy_id text NOT NULL,
          earned_at timestamptz NOT NULL DEFAULT NOW(),
          PRIMARY KEY (user_id, trophy_id)
        )
      `);
      this.schemaReady = true;
      return;
    }
    if (this.loaded) return;
    await mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = JSON.parse(await readFile(this.filePath, 'utf8')) as unknown;
      this.awards = normalizeAwardMap(raw);
    } catch {
      this.awards = {};
    }
    this.loaded = true;
  }

  private async persistFile(): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, JSON.stringify(this.awards, null, 2), 'utf8');
  }
}

function normalizeAwardMap(raw: unknown): AwardMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: AwardMap = {};
  for (const [userId, bag] of Object.entries(raw as Record<string, unknown>)) {
    if (!userId || !bag || typeof bag !== 'object' || Array.isArray(bag)) continue;
    const next: Record<string, number> = {};
    for (const [trophyId, earnedAt] of Object.entries(bag as Record<string, unknown>)) {
      const at = typeof earnedAt === 'number' ? earnedAt : Number(earnedAt);
      if (!trophyId || !Number.isFinite(at)) continue;
      next[trophyId] = Math.max(0, Math.floor(at));
    }
    out[userId] = next;
  }
  return out;
}

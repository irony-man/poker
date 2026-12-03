import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CourtpieceMatchRecord } from '@poker/protocol';
import type { Queryable } from '../database/queryable.js';

/** Newest matches kept; older ones drop off (stats are computed from what's kept). */
export const COURTPIECE_HISTORY_CAP = 5000;
/** Row id in the existing social_store (id text, payload jsonb) table — no new schema. */
export const COURTPIECE_HISTORY_ROW = 'courtpiece_history';

interface Snapshot {
  matches: CourtpieceMatchRecord[];
}

/**
 * Finished Court Piece matches for stats, match history and trick replay.
 * Postgres: one jsonb row in social_store; otherwise data/courtpiece-history.json.
 */
export class CourtpieceHistoryStore {
  private matches: CourtpieceMatchRecord[] = [];
  private loaded: Promise<void> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private readonly filePath: string;

  constructor(
    dataDir = path.join(process.cwd(), 'data'),
    private readonly pool: Queryable | null = null,
  ) {
    this.filePath = path.join(dataDir, 'courtpiece-history.json');
  }

  private ensureLoaded(): Promise<void> {
    this.loaded ??= this.load();
    return this.loaded;
  }

  private async load(): Promise<void> {
    try {
      if (this.pool) {
        const res = await this.pool.query(`SELECT payload FROM social_store WHERE id = $1`, [
          COURTPIECE_HISTORY_ROW,
        ]);
        const row = res.rows[0] as { payload?: Snapshot } | undefined;
        this.matches = Array.isArray(row?.payload?.matches) ? row!.payload!.matches : [];
        return;
      }
      const raw = await readFile(this.filePath, 'utf8');
      const snap = JSON.parse(raw) as Snapshot;
      this.matches = Array.isArray(snap.matches) ? snap.matches : [];
    } catch {
      this.matches = [];
    }
  }

  private persist(): Promise<void> {
    const snap: Snapshot = { matches: this.matches };
    this.writing = this.writing
      .catch(() => undefined)
      .then(async () => {
        if (this.pool) {
          await this.pool.query(
            `INSERT INTO social_store (id, payload, updated_at)
             VALUES ($1, $2::jsonb, NOW())
             ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
            [COURTPIECE_HISTORY_ROW, JSON.stringify(snap)],
          );
          return;
        }
        await mkdir(path.dirname(this.filePath), { recursive: true });
        await writeFile(this.filePath, JSON.stringify(snap), 'utf8');
      });
    return this.writing;
  }

  async record(match: CourtpieceMatchRecord): Promise<void> {
    await this.ensureLoaded();
    if (this.matches.some((m) => m.id === match.id)) return;
    this.matches.unshift(match);
    if (this.matches.length > COURTPIECE_HISTORY_CAP) this.matches.length = COURTPIECE_HISTORY_CAP;
    await this.persist();
  }

  async listForUser(userId: string, limit = 50): Promise<CourtpieceMatchRecord[]> {
    await this.ensureLoaded();
    const n = Math.max(1, Math.min(limit, 500));
    return this.matches.filter((m) => m.players.some((p) => p.userId === userId)).slice(0, n);
  }

  async allForUser(userId: string): Promise<CourtpieceMatchRecord[]> {
    await this.ensureLoaded();
    return this.matches.filter((m) => m.players.some((p) => p.userId === userId));
  }

  async get(id: string): Promise<CourtpieceMatchRecord | null> {
    await this.ensureLoaded();
    return this.matches.find((m) => m.id === id) ?? null;
  }
}

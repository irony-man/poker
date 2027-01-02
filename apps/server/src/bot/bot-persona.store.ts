import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { BotPersonalityId } from '@poker/engine';
import type { Queryable } from '../database/queryable.js';
import {
  foldBotPersonaAnalytics,
  type BotHandResult,
  type BotPersona,
  type BotPersonaAnalytics,
} from './bot-personas.js';

export interface BotPersonaLedgerRow {
  tableId: string;
  handId: string;
  personaId: string | null;
  userId: string;
  name: string;
  personality: BotPersonalityId;
  net: number;
  vsHumans: number;
  isPrivate: boolean;
  matchmade: boolean;
  at: number;
}

export interface BotPersonaLedger {
  init(): Promise<void>;
  recordHand(hand: BotHandResult): Promise<boolean>;
  analytics(personas: readonly BotPersona[]): Promise<BotPersonaAnalytics>;
}

function rowKey(tableId: string, handId: string, userId: string): string {
  return `${tableId}:${handId}:${userId}`;
}

export class MemoryBotPersonaLedger implements BotPersonaLedger {
  private readonly rows: BotPersonaLedgerRow[] = [];
  private readonly keys = new Set<string>();

  async init(): Promise<void> {}

  async recordHand(hand: BotHandResult): Promise<boolean> {
    let wrote = false;
    const at = Date.now();
    for (const bot of hand.bots) {
      const key = rowKey(hand.tableId, hand.handId, bot.userId);
      if (this.keys.has(key)) continue;
      this.keys.add(key);
      this.rows.push({
        tableId: hand.tableId,
        handId: hand.handId,
        personaId: bot.personaId,
        userId: bot.userId,
        name: bot.name,
        personality: bot.personality,
        net: bot.net,
        vsHumans: bot.vsHumans,
        isPrivate: hand.isPrivate,
        matchmade: hand.matchmade,
        at,
      });
      wrote = true;
    }
    return wrote;
  }

  async analytics(personas: readonly BotPersona[]): Promise<BotPersonaAnalytics> {
    return foldBotPersonaAnalytics(personas, this.rows);
  }
}

export class FileBotPersonaLedger implements BotPersonaLedger {
  private readonly memory = new MemoryBotPersonaLedger();
  private loaded = false;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async init(): Promise<void> {
    if (this.loaded) return;
    await mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await readFile(this.filePath, 'utf8');
      for (const line of raw.split('\n')) {
        if (!line.trim()) continue;
        const parsed = JSON.parse(line) as BotHandResult;
        if (parsed?.tableId && parsed?.handId && Array.isArray(parsed.bots)) {
          await this.memory.recordHand(parsed);
        }
      }
    } catch {
      /* first boot */
    }
    this.loaded = true;
  }

  async recordHand(hand: BotHandResult): Promise<boolean> {
    await this.init();
    const wrote = await this.memory.recordHand(hand);
    if (!wrote) return false;
    const run = this.writeChain.then(() =>
      writeFile(this.filePath, `${JSON.stringify(hand)}\n`, { encoding: 'utf8', flag: 'a' }),
    );
    this.writeChain = run.catch(() => undefined);
    await run;
    return true;
  }

  async analytics(personas: readonly BotPersona[]): Promise<BotPersonaAnalytics> {
    await this.init();
    return this.memory.analytics(personas);
  }
}

export class PostgresBotPersonaLedger implements BotPersonaLedger {
  private ready: Promise<void> | null = null;

  constructor(private readonly pool: Queryable) {}

  init(): Promise<void> {
    this.ready ??= this.ensureSchema();
    return this.ready;
  }

  private async ensureSchema(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS bot_persona_hands (
        table_id text NOT NULL,
        hand_id text NOT NULL,
        user_id text NOT NULL,
        persona_id text,
        name text NOT NULL,
        personality text NOT NULL,
        net integer NOT NULL,
        vs_humans integer NOT NULL,
        is_private boolean NOT NULL,
        matchmade boolean NOT NULL,
        at timestamptz NOT NULL DEFAULT NOW(),
        PRIMARY KEY (table_id, hand_id, user_id)
      )
    `);
    await this.pool.query(
      `CREATE INDEX IF NOT EXISTS bot_persona_hands_personality_idx ON bot_persona_hands (personality)`,
    );
    await this.pool.query(
      `CREATE INDEX IF NOT EXISTS bot_persona_hands_persona_idx ON bot_persona_hands (persona_id)`,
    );
  }

  async recordHand(hand: BotHandResult): Promise<boolean> {
    return this.recordHands([hand]);
  }

  async recordHands(hands: readonly BotHandResult[]): Promise<boolean> {
    await this.init();
    const rows: unknown[][] = [];
    for (const hand of hands) {
      for (const bot of hand.bots) {
        rows.push([
          hand.tableId,
          hand.handId,
          bot.userId,
          bot.personaId,
          bot.name,
          bot.personality,
          Math.trunc(bot.net),
          Math.trunc(bot.vsHumans),
          hand.isPrivate,
          hand.matchmade,
          hand.at ? new Date(hand.at).toISOString() : null,
        ]);
      }
    }
    if (rows.length === 0) return false;
    let wrote = false;
    const chunkSize = 200;
    for (let offset = 0; offset < rows.length; offset += chunkSize) {
      const chunk = rows.slice(offset, offset + chunkSize);
      const values: unknown[] = [];
      const placeholders: string[] = [];
      for (const row of chunk) {
        const start = values.length;
        placeholders.push(
          `($${start + 1},$${start + 2},$${start + 3},$${start + 4},$${start + 5},$${start + 6},$${start + 7},$${start + 8},$${start + 9},$${start + 10},COALESCE($${start + 11}::timestamptz, NOW()))`,
        );
        values.push(...row);
      }
      const res = await this.pool.query(
        `INSERT INTO bot_persona_hands (
           table_id, hand_id, user_id, persona_id, name, personality, net, vs_humans, is_private, matchmade, at
         ) VALUES ${placeholders.join(',')}
         ON CONFLICT (table_id, hand_id, user_id) DO NOTHING
         RETURNING user_id`,
        values,
      );
      if ((res.rowCount ?? res.rows.length) > 0) wrote = true;
    }
    return wrote;
  }

  async analytics(personas: readonly BotPersona[]): Promise<BotPersonaAnalytics> {
    await this.init();
    const res = await this.pool.query(
      `SELECT persona_id, name, personality, net, vs_humans, is_private
       FROM bot_persona_hands`,
    );
    const rows = (res.rows as Record<string, unknown>[]).map((row) => ({
      personaId: typeof row.persona_id === 'string' ? row.persona_id : null,
      name: String(row.name ?? ''),
      personality: String(row.personality ?? 'balanced') as BotPersonalityId,
      net: Number(row.net) || 0,
      vsHumans: Number(row.vs_humans) || 0,
      isPrivate: Boolean(row.is_private),
    }));
    return foldBotPersonaAnalytics(personas, rows);
  }

  async listCashHistoryHands(): Promise<
    Array<{
      tableId: string;
      handId: string;
      startedAt: number;
      endedAt: number | null;
      isPrivate: boolean;
      buyIn: number;
      result: unknown;
    }>
  > {
    await this.init();
    const res = await this.pool.query(
      `SELECT h.table_id, h.hand_id, h.started_at, h.ended_at, h.result_json,
              COALESCE(t.is_private, true) AS is_private,
              COALESCE(t.min_buy_in, 0) AS buy_in
       FROM hand_history h
       LEFT JOIN tables t ON t.id = h.table_id
       WHERE h.contest_id IS NULL
         AND h.hand_id <> '__game_complete__'
       ORDER BY h.table_id, h.started_at`,
    );
    return (res.rows as Record<string, unknown>[]).map((row) => ({
      tableId: String(row.table_id ?? ''),
      handId: String(row.hand_id ?? ''),
      startedAt: new Date(String(row.started_at)).getTime(),
      endedAt: row.ended_at ? new Date(String(row.ended_at)).getTime() : null,
      isPrivate: Boolean(row.is_private),
      buyIn: Number(row.buy_in) || 0,
      result: row.result_json,
    }));
  }

  async recordedHandKeys(): Promise<Set<string>> {
    await this.init();
    const res = await this.pool.query(
      `SELECT DISTINCT table_id, hand_id FROM bot_persona_hands`,
    );
    return new Set(
      (res.rows as Record<string, unknown>[]).map(
        (row) => `${String(row.table_id)}:${String(row.hand_id)}`,
      ),
    );
  }

  async hasStoredBotPersonas(): Promise<boolean> {
    await this.init();
    const res = await this.pool.query(
      `SELECT payload ? 'botPersonas' AS stored FROM site_config WHERE id = 'default'`,
    );
    const row = res.rows[0] as { stored?: unknown } | undefined;
    return row?.stored === true;
  }

  async distinctPersonas(): Promise<Array<{ id: string; name: string; personality: BotPersonalityId }>> {
    await this.init();
    const res = await this.pool.query(
      `SELECT DISTINCT ON (persona_id) persona_id, name, personality
       FROM bot_persona_hands
       WHERE persona_id IS NOT NULL
       ORDER BY persona_id, at DESC`,
    );
    return (res.rows as Record<string, unknown>[])
      .map((row) => ({
        id: String(row.persona_id ?? ''),
        name: String(row.name ?? ''),
        personality: String(row.personality ?? 'balanced') as BotPersonalityId,
      }))
      .filter((row) => row.id && row.name);
  }
}

import { Injectable, Optional, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { ChatMessageRow, HandHistoryRow } from '@poker/db';
import {
  handOpponents,
  handPayouts,
  isAnalyzableHand,
  type HandOpponents,
  type HandResultPayload,
} from '@poker/engine';
import { AuthService } from '../auth/auth.service.js';
import { BotChatService } from '../bot/bot-chat.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import {
  clampAnalysisDailyLimit,
  DEFAULT_ANALYSIS_COACH_PROMPT,
} from '../site-config/site-config.types.js';
import { isBotUserId } from '../bot.js';
import { dataSourceAsQueryable } from '../database/queryable.js';
import type { TableMeta } from '../rooms/room.js';
import {
  HAND_SCAN_CAP,
  buildTableSessions,
  presentTablesTogether,
  toTogetherHand,
  type TablesTogetherPayload,
  type TogetherQuery,
  type TogetherTableMeta,
} from './tables-together.js';
import {
  buildRecapYear,
  parseStoredRecapPayload,
  togetherHandsFromRows,
  withRecapIdentity,
  type RecapIdentity,
} from './recap.js';
import {
  RECAP_BANTER_MAX_TOKENS,
  RECAP_BANTER_TIMEOUT_MS,
  buildRecapBanterPrompt,
  clipRecapBanter,
  fallbackRecapBanter,
} from './recap-banter.js';
import type { RecapBanterResponse, RecapYearPayload } from '@poker/protocol';
import { RECAP_MIN_HANDS, recapYearBounds } from '@poker/protocol';
import {
  FileHistoryStore,
  PostgresHistoryStore,
  clampUserHandsLimit,
  playerUserIdsFromResult,
  type HandHistoryPage,
  type HandHistoryStore,
  type ListChatQuery,
  type ListHandsPageQuery,
  type ListUserHandsQuery,
  type RecordChatInput,
  type RecordHandInput,
  writeSchemaDoc,
} from './history.store.js';
import {
  COACH_CHUNK_HANDS,
  COACH_HAND_CAP,
  COACH_LLM_TIMEOUT_MS,
  buildCoachPrompt,
  buildTableSummaryPrompt,
  coachPromptHandIds,
  coachPromptKey,
  decideCoach,
  coachMaxTokens,
  mergeCoachReviews,
  parseHandReviews,
  runTableCoach,
  splitCoachHands,
  summaryFromRaw,
  utcCoachDay,
  type CoachOutcome,
  type CoachQuota,
  type CoachReviewRow,
  coachQuota,
  reviewsFromStored,
  summaryFromStored,
} from './hand-coach.js';

class CoachSlotDenied extends Error {
  constructor() {
    super('coach-limit');
  }
}

export type CoachQueueOutcome =
  | {
      ok: true;
      queued: true;
      cached: false;
      limit: number;
      used: number;
      remaining: number;
    }
  | {
      ok: true;
      queued: false;
      cached: true;
      limit: number;
      used: number;
      remaining: number;
      reviews: Record<string, string>;
      summary: string;
    }
  | {
      ok: false;
      code: 'limit' | 'empty' | 'llm' | 'unconfigured';
      message: string;
      limit: number;
      used: number;
      remaining: number;
    };

export interface HandHistorySummary {
  id: string;
  tableId: string;
  handId: string;
  contestId: string | null;
  source: string;
  startedAt: Date;
  endedAt: Date | null;
  playerNames: string[];
  winners: { seat: number; amount: number; name?: string; handName?: string }[];
}

function parseResult(resultJson: unknown): Record<string, unknown> | null {
  if (resultJson && typeof resultJson === 'object') {
    return resultJson as Record<string, unknown>;
  }
  if (typeof resultJson !== 'string') return null;
  try {
    const parsed = JSON.parse(resultJson) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Public history APIs must not leak unrevealed hole cards. */
export function redactUnrevealedHoleCards(resultJson: string, viewerUserId?: string): string {
  const result = parseResult(resultJson);
  if (!result || !Array.isArray(result.players)) return resultJson;
  const players = result.players.map((p) => {
    if (!p || typeof p !== 'object') return p;
    const rec = p as { revealed?: unknown; userId?: unknown };
    if (rec.revealed === true) return p;
    if (viewerUserId && rec.userId === viewerUserId) return p;
    return { ...rec, holeCards: null };
  });
  return JSON.stringify({ ...result, players });
}

export type AnalysisQuery = Omit<ListUserHandsQuery, 'userId'> & {
  opponents?: HandOpponents;
  /** Only hands/tables that include this opponent (user id or display-name match). */
  vs?: string;
};

function analysisOpponentMatches(
  result: HandResultPayload,
  viewerUserId: string,
  vs: string,
): boolean {
  const q = vs.trim().toLowerCase();
  if (!q) return true;
  return (result.players ?? []).some((p) => {
    if (!p?.userId || p.userId === viewerUserId) return false;
    const id = p.userId.toLowerCase();
    const name = typeof p.name === 'string' ? p.name.trim().toLowerCase() : '';
    return id === q || name === q || (q.length >= 2 && name.includes(q));
  });
}

export interface AnalysisTableSummary {
  tableId: string;
  source: string;
  opponents: HandOpponents;
  firstAt: number;
  lastAt: number;
  hands: number;
  handsWon: number;
  /** Other players dealt in at this table, most recent first. */
  players: AnalysisTablePlayer[];
  /** A coaching review has been saved for this table. */
  coached: boolean;
}

export interface AnalysisTablePlayer {
  userId: string;
  name: string;
  isBot: boolean;
}

export interface AnalysisOpponentSplit {
  tables: number;
  hands: number;
  handsWon: number;
}

/** Totals over every analysable table matching the filters, not just the returned page. */
export interface AnalysisTablesSummary {
  tables: number;
  hands: number;
  handsWon: number;
  analyzedTables: number;
  vsBots: AnalysisOpponentSplit;
  vsPlayers: AnalysisOpponentSplit;
  /** Distinct opponents dealt in across those tables. */
  opponents: { players: number; bots: number };
  /** False when the history scan budget ran out before the oldest table. */
  complete: boolean;
}

const MAX_TABLE_PLAYERS = 50;

function addTablePlayers(
  table: AnalysisTableSummary,
  result: HandResultPayload,
  viewerUserId: string,
): void {
  for (const p of result.players ?? []) {
    if (table.players.length >= MAX_TABLE_PLAYERS) return;
    const id = p?.userId;
    if (!id || id === viewerUserId || table.players.some((x) => x.userId === id)) continue;
    const name = typeof p.name === 'string' && p.name.trim() ? p.name.trim() : null;
    if (!name) continue;
    table.players.push({ userId: id, name, isBot: isBotUserId(id) });
  }
}

/** Returned uncalled chips do not count as a win. */
function viewerWon(result: HandResultPayload, userId: string): boolean {
  const seat = result.players?.find((p) => p?.userId === userId)?.seat;
  if (typeof seat !== 'number') return false;
  return handPayouts(result).some((p) => p.seat === seat && p.won > 0);
}

/** Analysis view: the viewer's cards, showdown reveals, and every bot's cards. */
export function redactForAnalysis(resultJson: string, viewerUserId: string): string {
  const result = parseResult(resultJson);
  if (!result || !Array.isArray(result.players)) return resultJson;
  const players = result.players.map((p) => {
    if (!p || typeof p !== 'object') return p;
    const rec = p as { revealed?: unknown; userId?: unknown };
    if (rec.revealed === true || rec.userId === viewerUserId) return p;
    if (typeof rec.userId === 'string' && isBotUserId(rec.userId)) return p;
    return { ...rec, holeCards: null };
  });
  return JSON.stringify({ ...result, players });
}

export function toPublicHandRows(rows: HandHistoryRow[]): HandHistoryRow[] {
  return rows.map((row) => ({ ...row, resultJson: redactUnrevealedHoleCards(row.resultJson) }));
}

/** Profile /me/hands: keep the viewer's hole cards, redact everyone else's folds. */
export function toOwnerHandRows(rows: HandHistoryRow[], userId: string): HandHistoryRow[] {
  return rows.map((row) => ({
    ...row,
    resultJson: redactUnrevealedHoleCards(row.resultJson, userId),
  }));
}

export function summarizeHand(row: HandHistoryRow): HandHistorySummary {
  const result = parseResult(row.resultJson);
  const players = Array.isArray(result?.players) ? result.players : [];
  const playerNames: string[] = [];
  const nameBySeat = new Map<number, string>();
  for (const p of players) {
    if (!p || typeof p !== 'object') continue;
    const rec = p as { seat?: unknown; name?: unknown };
    const name = typeof rec.name === 'string' && rec.name ? rec.name : null;
    if (name) playerNames.push(name);
    if (typeof rec.seat === 'number' && name) nameBySeat.set(rec.seat, name);
  }
  const winnersRaw = Array.isArray(result?.winners) ? result.winners : [];
  const winners = winnersRaw.flatMap((w) => {
    if (!w || typeof w !== 'object') return [];
    const rec = w as { seat?: unknown; amount?: unknown; handName?: unknown };
    if (typeof rec.seat !== 'number' || typeof rec.amount !== 'number') return [];
    return [
      {
        seat: rec.seat,
        amount: rec.amount,
        name: nameBySeat.get(rec.seat),
        handName: typeof rec.handName === 'string' ? rec.handName : undefined,
      },
    ];
  });
  return {
    id: row.id,
    tableId: row.tableId,
    handId: row.handId,
    contestId: row.contestId ?? null,
    source: row.source ?? 'online',
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    playerNames,
    winners,
  };
}

/** Profile Hands tab stats for the viewer, all-time within the scan budget. */
export interface HandStatsView {
  handsPlayed: number;
  handsWon: number;
  /** Hands the viewer stayed in until the cards were turned over. */
  showdownsPlayed: number;
  showdownsWon: number;
  /** Viewer's best made hand so far; `at` is the end time of the session it was made in. */
  bestHand: { handName: string; at: number } | null;
  favouriteTable: { name: string; hands: number } | null;
  bestHands: { handName: string; net: number; at: number; tableName: string | null }[];
  byPosition: { position: string; hands: number; won: number; winRate: number }[];
}

function positionFor(result: HandResultPayload, userId: string): string | null {
  const seat = result.players?.find((p) => p?.userId === userId)?.seat;
  if (typeof seat !== 'number') return null;
  const blinds = (result.actions ?? []).find((action) => action?.type === 'blinds_posted');
  const sb = typeof blinds?.sbSeat === 'number' ? blinds.sbSeat : null;
  const bb = typeof blinds?.bbSeat === 'number' ? blinds.bbSeat : null;
  if (sb == null || bb == null) return null;
  const seats = (result.players ?? [])
    .map((p) => p?.seat)
    .filter((value): value is number => typeof value === 'number')
    .sort((a, b) => a - b);
  if (seats.length < 2) return null;
  if (seat === sb) return seats.length === 2 ? 'BTN' : 'SB';
  if (seat === bb) return 'BB';
  const button = seats.length === 2 ? sb : (sb - 1 + Math.max(...seats) + 1) % (Math.max(...seats) + 1);
  if (seat === button) return 'BTN';
  const order = seats.filter((s) => s !== sb && s !== bb);
  const fromButton = order.sort((a, b) => {
    const da = (a - button + seats.length) % seats.length;
    const db = (b - button + seats.length) % seats.length;
    return da - db;
  });
  const idx = fromButton.indexOf(seat);
  if (idx < 0) return 'MP';
  if (idx === fromButton.length - 1) return 'CO';
  if (idx === 0) return 'UTG';
  return 'MP';
}

/** True when the viewer is still live at the end and at least two seats reached the end, so the hand went to showdown. */
function liveAtShowdown(result: HandResultPayload, seat: number): boolean {
  const folded = new Set<number>();
  for (const a of result.actions ?? []) {
    const foldSeat = a?.seat;
    if (a?.type === 'action' && a.action === 'fold' && typeof foldSeat === 'number') {
      folded.add(foldSeat);
    }
  }
  if (folded.has(seat)) return false;
  const live = (result.players ?? []).filter(
    (p) => typeof p?.seat === 'number' && !folded.has(p.seat),
  );
  return live.length >= 2;
}

@Injectable()
export class HistoryService implements HandHistoryStore, OnModuleInit {
  private store!: HandHistoryStore;
  private readonly coachJobs = new Set<string>();
  private readonly recapBanterInflight = new Map<string, Promise<RecapBanterResponse>>();

  constructor(
    private readonly config: ConfigService,
    private readonly auth: AuthService,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Optional() private readonly chat?: BotChatService,
    @Optional() private readonly siteConfig?: SiteConfigService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {
    this.store = new PostgresHistoryStore(dataSourceAsQueryable(this.dataSource));
  }

  async onModuleInit(): Promise<void> {
    const dataDir = this.config.get<string>('DATA_DIR') ?? `${process.cwd()}/data`;
    await writeSchemaDoc(dataDir);
    try {
      await this.ensureHandsPlayedColumn();
      await this.ensureHistorySchema();
      await this.backfillHandsPlayed();
    } catch (err) {
      console.error('[history] schema/backfill failed', err);
    }
  }

  /** RoomManager should call through this wrapper so handsPlayed increments. */
  asStore(): HandHistoryStore {
    return this;
  }

  recordTable(meta: TableMeta): Promise<void> {
    return this.store.recordTable(meta);
  }

  async recordHand(input: RecordHandInput): Promise<boolean> {
    const inserted = await this.store.recordHand(input);
    if (!inserted) return false;
    try {
      await this.incrementFromResult(input.result);
    } catch (err) {
      console.error('[history] handsPlayed increment failed', err);
    }
    return true;
  }

  recordChat(input: RecordChatInput): Promise<void> {
    return this.store.recordChat(input);
  }

  listHands(tableId: string, limit?: number): Promise<HandHistoryRow[]> {
    return this.store.listHands(tableId, limit);
  }

  listHandsForContest(contestId: string, limit?: number): Promise<HandHistoryRow[]> {
    return this.store.listHandsForContest(contestId, limit);
  }

  listHandsForUser(userId: string, limit?: number): Promise<HandHistoryRow[]> {
    return this.store.listHandsForUser(userId, limit);
  }

  listHandsForUserPage(query: ListUserHandsQuery): Promise<HandHistoryRow[]> {
    return this.store.listHandsForUserPage(query);
  }

  /**
   * Analysable hands for the viewer, redacted for analysis. Filtering happens after
   * the query (dealt-in + opponent kind), so it scans batches until the page is
   * full, history runs out, or the scan budget is spent.
   */
  async listAnalysisHands(
    userId: string,
    query: AnalysisQuery,
  ): Promise<{ hands: HandHistoryRow[]; nextBefore: number | null }> {
    const limit = clampUserHandsLimit(query.limit, 30);
    const hands: HandHistoryRow[] = [];
    const scan = await this.scanAnalysable(userId, query, (row) => {
      hands.push({ ...row, resultJson: redactForAnalysis(row.resultJson, userId) });
      return hands.length >= limit ? 'stop-after' : 'continue';
    });
    const nextBefore =
      !scan.exhausted && scan.lastScanned ? new Date(scan.lastScanned.startedAt).getTime() : null;
    return { hands, nextBefore };
  }

  /**
   * Tables with analysable hands, most recently played first.
   * First page (`before` unset) also returns totals in one history scan.
   * Later pages skip the full summary scan — clients keep the first-page summary.
   */
  async listAnalysisTables(
    userId: string,
    query: AnalysisQuery,
  ): Promise<{
    tables: AnalysisTableSummary[];
    nextBefore: number | null;
    summary?: AnalysisTablesSummary;
  }> {
    const limit = Math.min(50, Math.max(1, Math.floor(query.limit ?? 20)));
    const wantSummary = query.before === undefined;
    const byTable = new Map<string, AnalysisTableSummary>();
    const summaryByTable = new Map<
      string,
      { hands: number; handsWon: number; opponents: HandOpponents }
    >();
    const playerIds = new Set<string>();
    const botIds = new Set<string>();
    let pageFrozen = false;
    let stoppedBeforeRow: HandHistoryRow | null = null;

    const scan = await this.scanAnalysable(userId, query, (row, result) => {
      if (wantSummary) {
        let split = summaryByTable.get(row.tableId);
        if (!split) {
          split = { hands: 0, handsWon: 0, opponents: handOpponents(result, userId, row.source) };
          summaryByTable.set(row.tableId, split);
        }
        split.hands += 1;
        if (handOpponents(result, userId, row.source) === 'players') split.opponents = 'players';
        if (viewerWon(result, userId)) split.handsWon += 1;
        for (const p of result.players ?? []) {
          if (!p?.userId || p.userId === userId) continue;
          (isBotUserId(p.userId) ? botIds : playerIds).add(p.userId);
        }
      }

      if (!pageFrozen) {
        let table = byTable.get(row.tableId);
        if (!table) {
          if (byTable.size >= limit) {
            pageFrozen = true;
            stoppedBeforeRow = row;
            return wantSummary ? 'continue' : 'stop-before';
          }
          table = {
            tableId: row.tableId,
            source: row.source ?? 'online',
            opponents: handOpponents(result, userId, row.source),
            firstAt: new Date(row.startedAt).getTime(),
            lastAt: new Date(row.startedAt).getTime(),
            hands: 0,
            handsWon: 0,
            players: [],
            coached: false,
          };
          byTable.set(row.tableId, table);
        }
        table.hands += 1;
        addTablePlayers(table, result, userId);
        table.firstAt = Math.min(table.firstAt, new Date(row.startedAt).getTime());
        if (handOpponents(result, userId, row.source) === 'players') table.opponents = 'players';
        if (viewerWon(result, userId)) table.handsWon += 1;
      }
      return 'continue';
    });

    let nextBefore: number | null = null;
    if (stoppedBeforeRow || scan.stoppedBefore) {
      const edge = stoppedBeforeRow ?? scan.stoppedBefore!;
      nextBefore = new Date(edge.startedAt).getTime() + 1;
    } else if (!scan.exhausted && scan.lastScanned) {
      nextBefore = new Date(scan.lastScanned.startedAt).getTime();
    }

    const tables = [...byTable.values()];
    const coachIds = wantSummary ? [...summaryByTable.keys()] : tables.map((t) => t.tableId);
    const coached = await this.coachedTableIds(userId, coachIds);
    for (const table of tables) table.coached = coached.has(table.tableId);

    let summary: AnalysisTablesSummary | undefined;
    if (wantSummary) {
      summary = {
        tables: summaryByTable.size,
        hands: 0,
        handsWon: 0,
        analyzedTables: 0,
        vsBots: { tables: 0, hands: 0, handsWon: 0 },
        vsPlayers: { tables: 0, hands: 0, handsWon: 0 },
        opponents: { players: playerIds.size, bots: botIds.size },
        complete: scan.exhausted,
      };
      for (const table of summaryByTable.values()) {
        summary.hands += table.hands;
        summary.handsWon += table.handsWon;
        const split = table.opponents === 'bots' ? summary.vsBots : summary.vsPlayers;
        split.tables += 1;
        split.hands += table.hands;
        split.handsWon += table.handsWon;
      }
      summary.analyzedTables = [...summaryByTable.keys()].reduce(
        (n, id) => n + (coached.has(id) ? 1 : 0),
        0,
      );
    }

    return { tables, nextBefore, summary };
  }

  /** Tables that already have a saved coaching review, on any day. */
  private async coachedTableIds(userId: string, tableIds: string[]): Promise<Set<string>> {
    if (tableIds.length === 0 || typeof this.dataSource?.query !== 'function') return new Set();
    const res = await this.dataSource.query(
      `SELECT DISTINCT table_id as "tableId"
       FROM hand_coach_reviews
       WHERE user_id = $1 AND table_id = ANY($2::text[])`,
      [userId, tableIds],
    );
    const rows = Array.isArray(res) ? (res as { tableId: string }[]) : [];
    return new Set(rows.map((r) => r.tableId));
  }

  /**
   * Walks the viewer's history newest first in batches, handing analysable hands
   * (dealt-in rule and opponent filter applied) to `visit` until it stops, history
   * runs out, or the scan budget is spent.
   */
  private async scanAnalysable(
    userId: string,
    query: AnalysisQuery,
    visit: (
      row: HandHistoryRow,
      result: HandResultPayload,
    ) => 'continue' | 'stop-after' | 'stop-before',
  ): Promise<{
    exhausted: boolean;
    lastScanned: HandHistoryRow | null;
    stoppedBefore: HandHistoryRow | null;
  }> {
    const batchSize = 200;
    const maxScanned = 2000;
    let before = query.before;
    let scanned = 0;
    let lastScanned: HandHistoryRow | null = null;
    while (scanned < maxScanned) {
      const rows = await this.store.listHandsForUserPage({
        userId,
        tableId: query.tableId,
        since: query.since,
        before,
        limit: batchSize,
      });
      for (const row of rows) {
        const result = parseResult(row.resultJson) as HandResultPayload | null;
        const matches =
          !!result &&
          isAnalyzableHand(result, userId, row.source) &&
          (!query.opponents || handOpponents(result, userId, row.source) === query.opponents) &&
          (!query.vs || analysisOpponentMatches(result, userId, query.vs));
        if (matches) {
          const next = visit(row, result);
          if (next === 'stop-before') return { exhausted: false, lastScanned, stoppedBefore: row };
          lastScanned = row;
          scanned += 1;
          if (next === 'stop-after') return { exhausted: false, lastScanned, stoppedBefore: null };
          continue;
        }
        lastScanned = row;
        scanned += 1;
      }
      if (rows.length < batchSize || !lastScanned) {
        return { exhausted: true, lastScanned, stoppedBefore: null };
      }
      before = new Date(lastScanned.startedAt).getTime();
    }
    return { exhausted: false, lastScanned, stoppedBefore: null };
  }

  listHandsForUsers(
    userIdA: string,
    userIdB: string,
    limit?: number,
  ): Promise<HandHistoryRow[]> {
    return this.store.listHandsForUsers(userIdA, userIdB, limit);
  }

  /**
   * Profile Hands tab: all-time stats from the viewer's own hand history.
   * Scans the most recent HAND_SCAN_CAP hands, the same budget the recap uses.
   */
  async handStatsForUser(userId: string): Promise<HandStatsView> {
    const rows: HandHistoryRow[] = [];
    let before: number | undefined;
    while (rows.length < HAND_SCAN_CAP) {
      const batch = await this.listHandsForUserPage({
        userId,
        before,
        limit: Math.min(200, HAND_SCAN_CAP - rows.length),
      });
      if (batch.length === 0) break;
      rows.push(...batch);
      if (batch.length < 200) break;
      before = new Date(batch[batch.length - 1]!.startedAt).getTime();
    }

    const hands = togetherHandsFromRows(rows);
    const sessions = buildTableSessions({
      viewerId: userId,
      otherId: null,
      hands,
      tables: await this.tableMetaByIds(hands.map((hand) => hand.tableId)),
      headsUpTableIds: new Set(),
    });

    let handsPlayed = 0;
    let handsWon = 0;
    let bestHand: HandStatsView['bestHand'] = null;
    let bestRank = -1;
    let favourite: (typeof sessions)[number] | null = null;
    for (const session of sessions) {
      handsPlayed += session.sharedHands;
      handsWon += session.viewerHandsWon;
      if (
        session.bestHandOwner === 'you' &&
        session.bestHandName &&
        session.bestHandRank > bestRank
      ) {
        bestRank = session.bestHandRank;
        bestHand = { handName: session.bestHandName, at: session.endedAt };
      }
      if (!favourite || session.sharedHands > favourite.sharedHands) favourite = session;
    }

    let showdownsPlayed = 0;
    let showdownsWon = 0;
    for (const row of rows) {
      const result = parseResult(row.resultJson) as HandResultPayload | null;
      if (!result) continue;
      const seat = result.players?.find((p) => p?.userId === userId)?.seat;
      if (typeof seat !== 'number' || !liveAtShowdown(result, seat)) continue;
      showdownsPlayed += 1;
      if (viewerWon(result, userId)) showdownsWon += 1;
    }

    const bestHands: HandStatsView['bestHands'] = [];
    const positionStats = new Map<string, { hands: number; won: number }>();
    for (const session of sessions) {
      if (session.bestHandOwner === 'you' && session.bestHandName) {
        bestHands.push({
          handName: session.bestHandName,
          net: session.viewerNet,
          at: session.endedAt,
          tableName: session.name,
        });
      }
    }
    bestHands.sort((a, b) => b.net - a.net);
    for (const row of rows) {
      const result = parseResult(row.resultJson) as HandResultPayload | null;
      if (!result) continue;
      const position = positionFor(result, userId);
      if (!position) continue;
      const slot = positionStats.get(position) ?? { hands: 0, won: 0 };
      slot.hands += 1;
      if (viewerWon(result, userId)) slot.won += 1;
      positionStats.set(position, slot);
    }
    const order = ['SB', 'BB', 'UTG', 'MP', 'CO', 'BTN'];
    const byPosition = order
      .filter((position) => positionStats.has(position))
      .map((position) => {
        const slot = positionStats.get(position)!;
        return {
          position,
          hands: slot.hands,
          won: slot.won,
          winRate: slot.hands ? slot.won / slot.hands : 0,
        };
      });

    return {
      handsPlayed,
      handsWon,
      showdownsPlayed,
      showdownsWon,
      bestHand,
      favouriteTable: favourite ? { name: favourite.name, hands: favourite.sharedHands } : null,
      bestHands: bestHands.slice(0, 5),
      byPosition,
    };
  }

  async presentSharedTables(opts: {
    viewerId: string;
    otherId: string | null;
    query: TogetherQuery;
    headsUpTableIds: (
      tableIds: string[],
      metas: Map<string, TogetherTableMeta>,
    ) => Promise<Set<string>>;
    now?: number;
  }): Promise<TablesTogetherPayload> {
    const rows = opts.otherId
      ? await this.listHandsForUsers(opts.viewerId, opts.otherId, HAND_SCAN_CAP)
      : await this.listHandsForUser(opts.viewerId, HAND_SCAN_CAP);
    const hands = rows.flatMap((row) => {
      const hand = toTogetherHand(row);
      return hand ? [hand] : [];
    });
    const metas = await this.tableMetaByIds(hands.map((hand) => hand.tableId));
    const headsUpTableIds = await opts.headsUpTableIds([...metas.keys(), ...hands.map((h) => h.tableId)], metas);
    const sessions = buildTableSessions({
      viewerId: opts.viewerId,
      otherId: opts.otherId,
      hands,
      tables: metas,
      headsUpTableIds,
    });
    return presentTablesTogether(
      sessions,
      opts.query,
      opts.now ?? Date.now(),
      rows.length >= HAND_SCAN_CAP,
    );
  }

  /**
   * Calendar-year poker Recap summary.
   * Serves the DB snapshot when present unless `refresh` is set; otherwise
   * scans hands, upserts, and returns the fresh payload.
   */
  async recapYear(
    userId: string,
    year: number,
    identity: RecapIdentity,
    opts?: { refresh?: boolean },
  ): Promise<RecapYearPayload> {
    if (!opts?.refresh) {
      const stored = await this.loadRecapYear(userId, year);
      if (stored) return withRecapIdentity(stored, identity);
    }
    const computed = await this.computeRecapYear(userId, year, identity);
    await this.saveRecapPayload(userId, year, computed);
    return computed;
  }

  /** Public reopen: DB snapshot only (no hand scan). */
  async loadPublicRecapYear(
    userId: string,
    year: number,
    identity: RecapIdentity,
  ): Promise<RecapYearPayload | null> {
    const stored = await this.loadRecapYear(userId, year);
    return stored ? withRecapIdentity(stored, identity) : null;
  }

  private async computeRecapYear(
    userId: string,
    year: number,
    identity: RecapIdentity,
  ): Promise<RecapYearPayload> {
    const { since, before: yearBefore } = recapYearBounds(year);
    const rows: HandHistoryRow[] = [];
    let before: number | undefined = yearBefore;
    let truncated = false;
    while (rows.length < HAND_SCAN_CAP) {
      const batch = await this.listHandsForUserPage({
        userId,
        since,
        before,
        limit: Math.min(200, HAND_SCAN_CAP - rows.length),
      });
      if (batch.length === 0) break;
      rows.push(...batch);
      if (batch.length < 200) break;
      const oldest = batch[batch.length - 1]!;
      before = new Date(oldest.startedAt).getTime();
      if (rows.length >= HAND_SCAN_CAP) {
        truncated = true;
        break;
      }
    }
    const hands = togetherHandsFromRows(rows);
    const metas = await this.tableMetaByIds(hands.map((hand) => hand.tableId));
    return buildRecapYear({
      year,
      viewerId: userId,
      identity,
      hands,
      tables: metas,
      truncated,
    });
  }

  private recapBanterKey(userId: string, year: number): string {
    return `${userId}:${year}`;
  }

  /** Cached roast from DB — used by the public share page (never generates). */
  async getCachedRecapBanter(
    userId: string,
    year: number,
  ): Promise<RecapBanterResponse | null> {
    const row = await this.loadRecapYearRow(userId, year);
    if (!row?.banter || (row.banterSource !== 'llm' && row.banterSource !== 'template')) {
      return null;
    }
    return { text: row.banter, source: row.banterSource, cached: true };
  }

  /**
   * Fun LLM roast of a player's year. Falls back to a template line when the
   * lobby chat LLM is offline. Persisted on `user_recap_years`.
   */
  async recapBanter(
    userId: string,
    year: number,
    identity: RecapIdentity,
    opts?: { force?: boolean },
  ): Promise<RecapBanterResponse> {
    const key = this.recapBanterKey(userId, year);
    if (!opts?.force) {
      const hit = await this.getCachedRecapBanter(userId, year);
      if (hit) return hit;
      const inflight = this.recapBanterInflight.get(key);
      if (inflight) return inflight;
    }

    const job = this.runRecapBanter(userId, year, identity);
    this.recapBanterInflight.set(key, job);
    try {
      return await job;
    } finally {
      this.recapBanterInflight.delete(key);
    }
  }

  private async runRecapBanter(
    userId: string,
    year: number,
    identity: RecapIdentity,
  ): Promise<RecapBanterResponse> {
    const data = await this.recapYear(userId, year, identity);
    if (data.hands < RECAP_MIN_HANDS) {
      const text = fallbackRecapBanter(data);
      await this.saveRecapBanter(userId, year, data, text, 'template');
      return { text, source: 'template', cached: false };
    }

    let text: string | null = null;
    let source: 'llm' | 'template' = 'template';
    if (this.chat?.isConfigured()) {
      const prompt = buildRecapBanterPrompt(data);
      try {
        const result = await this.chat.completeCustom({
          system: prompt.system,
          user: prompt.user,
          provider: 'cohere',
          temperature: 0.85,
          maxTokens: RECAP_BANTER_MAX_TOKENS,
          timeoutMs: RECAP_BANTER_TIMEOUT_MS,
        });
        text = clipRecapBanter(result.text);
        if (text) source = 'llm';
        else if (result.error) {
          console.warn('[recap] banter LLM failed:', result.error);
        }
      } catch (err) {
        console.warn('[recap] banter LLM error', err);
      }
    }
    if (!text) {
      text = fallbackRecapBanter(data);
      source = 'template';
    }
    await this.saveRecapBanter(userId, year, data, text, source);
    return { text, source, cached: false };
  }

  private async loadRecapYear(userId: string, year: number): Promise<RecapYearPayload | null> {
    const row = await this.loadRecapYearRow(userId, year);
    return row?.payload ?? null;
  }

  private async loadRecapYearRow(
    userId: string,
    year: number,
  ): Promise<{
    payload: RecapYearPayload | null;
    banter: string | null;
    banterSource: 'llm' | 'template' | null;
  } | null> {
    if (typeof this.dataSource?.query !== 'function') return null;
    try {
      const res = await this.dataSource.query(
        `SELECT payload, banter, banter_source as "banterSource"
         FROM user_recap_years WHERE user_id = $1 AND year = $2`,
        [userId, year],
      );
      const row = Array.isArray(res) ? (res[0] as Record<string, unknown> | undefined) : undefined;
      if (!row) return null;
      const payload = parseStoredRecapPayload(row.payload);
      const source = row.banterSource === 'llm' || row.banterSource === 'template' ? row.banterSource : null;
      return {
        payload,
        banter: typeof row.banter === 'string' && row.banter.trim() ? row.banter : null,
        banterSource: source,
      };
    } catch (err) {
      console.error('[recap] load failed', err);
      return null;
    }
  }

  private async saveRecapPayload(
    userId: string,
    year: number,
    payload: RecapYearPayload,
  ): Promise<void> {
    if (typeof this.dataSource?.query !== 'function') return;
    try {
      await this.dataSource.query(
        `INSERT INTO user_recap_years (user_id, year, payload, updated_at)
         VALUES ($1, $2, $3::jsonb, NOW())
         ON CONFLICT (user_id, year) DO UPDATE SET
           payload = EXCLUDED.payload,
           updated_at = NOW()`,
        [userId, year, JSON.stringify(payload)],
      );
    } catch (err) {
      console.error('[recap] save payload failed', err);
    }
  }

  private async saveRecapBanter(
    userId: string,
    year: number,
    payload: RecapYearPayload,
    banter: string,
    source: 'llm' | 'template',
  ): Promise<void> {
    if (typeof this.dataSource?.query !== 'function') return;
    try {
      await this.dataSource.query(
        `INSERT INTO user_recap_years (user_id, year, payload, banter, banter_source, updated_at)
         VALUES ($1, $2, $3::jsonb, $4, $5, NOW())
         ON CONFLICT (user_id, year) DO UPDATE SET
           payload = EXCLUDED.payload,
           banter = EXCLUDED.banter,
           banter_source = EXCLUDED.banter_source,
           updated_at = NOW()`,
        [userId, year, JSON.stringify(payload), banter, source],
      );
    } catch (err) {
      console.error('[recap] save banter failed', err);
    }
  }

  /** Private tables this user hosted. */
  async countPrivateTablesHosted(userId: string): Promise<number> {
    if (!userId || typeof this.dataSource?.query !== 'function') return 0;
    try {
      const res = await this.dataSource.query(
        `SELECT COUNT(*)::int AS n FROM tables WHERE host_user_id = $1 AND is_private = true`,
        [userId],
      );
      const rows = Array.isArray(res) ? (res as { n?: unknown }[]) : [];
      const n = Number(rows[0]?.n);
      return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
    } catch (err) {
      console.error('[history] hosted table count failed', err);
      return 0;
    }
  }

  /** Challenge tables in the same recent-hand window the tables list uses. */
  async countHeadsUpTables(
    userId: string,
    headsUpTableIds: (
      tableIds: string[],
      metas: Map<string, TogetherTableMeta>,
    ) => Promise<Set<string>>,
  ): Promise<number> {
    const rows = await this.listHandsForUser(userId, HAND_SCAN_CAP);
    const hands = rows.flatMap((row) => {
      const hand = toTogetherHand(row);
      return hand ? [hand] : [];
    });
    const metas = await this.tableMetaByIds(hands.map((hand) => hand.tableId));
    const headsUp = await headsUpTableIds(
      [...metas.keys(), ...hands.map((h) => h.tableId)],
      metas,
    );
    const sessions = buildTableSessions({
      viewerId: userId,
      otherId: null,
      hands,
      tables: metas,
      headsUpTableIds: headsUp,
    });
    return sessions.filter((session) => session.kind === 'challenge').length;
  }

  /** Names and stakes for tables that already have recorded hands. */
  async tableMetaByIds(ids: string[]): Promise<Map<string, TogetherTableMeta>> {
    const unique = [...new Set(ids.filter(Boolean))];
    const out = new Map<string, TogetherTableMeta>();
    if (unique.length === 0 || typeof this.dataSource?.query !== 'function') return out;
    try {
      const res = await this.dataSource.query(
        `SELECT id, name, small_blind as "smallBlind", big_blind as "bigBlind",
                max_seats as "maxSeats", is_private as "isPrivate"
         FROM tables WHERE id = ANY($1::text[])`,
        [unique],
      );
      const rows = Array.isArray(res) ? (res as Record<string, unknown>[]) : [];
      for (const row of rows) {
        if (typeof row.id !== 'string') continue;
        out.set(row.id, {
          name: typeof row.name === 'string' ? row.name : 'Table',
          smallBlind: Number(row.smallBlind) || 0,
          bigBlind: Number(row.bigBlind) || 0,
          maxSeats: Number(row.maxSeats) || 0,
          isPrivate: row.isPrivate !== false && row.isPrivate !== 'f',
        });
      }
    } catch (err) {
      console.error('[history] table meta lookup failed', err);
    }
    return out;
  }

  listHandsPage(query: ListHandsPageQuery): Promise<HandHistoryPage> {
    return this.store.listHandsPage(query);
  }

  getHandById(id: string): Promise<HandHistoryRow | null> {
    return this.store.getHandById(id);
  }

  listChat(query: ListChatQuery): Promise<ChatMessageRow[]> {
    return this.store.listChat(query);
  }

  countHandsForUser(userId: string): Promise<number> {
    return this.store.countHandsForUser(userId);
  }

  countHandsByUser(): Promise<Map<string, number>> {
    return this.store.countHandsByUser();
  }

  async listHandsPageSummaries(query: ListHandsPageQuery): Promise<{
    items: HandHistorySummary[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = await this.store.listHandsPage(query);
    return {
      ...page,
      items: page.items.map(summarizeHand),
    };
  }

  private async incrementFromResult(result: unknown): Promise<void> {
    const ids = playerUserIdsFromResult(result).filter((id) => !isBotUserId(id));
    for (const userId of ids) {
      await this.auth.incrementHandsPlayed(userId);
    }
  }

  private async ensureHandsPlayedColumn(): Promise<void> {
    await this.dataSource.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS hands_played integer NOT NULL DEFAULT 0`,
    );
  }

  async coachQuotaFor(
    userId: string,
    tableId?: string,
    now = new Date(),
  ): Promise<CoachQuota & { reviews: Record<string, string>; summary: string }> {
    const rows = await this.listCoachReviews(userId, utcCoachDay(now));
    const quota = coachQuota(rows, this.analysisDailyLimit());
    let stored = tableId ? (rows.find((r) => r.tableId === tableId)?.review ?? null) : null;
    if (tableId && !stored) stored = await this.latestCoachReviewText(userId, tableId);
    return { ...quota, reviews: reviewsFromStored(stored), summary: summaryFromStored(stored) };
  }

  private async latestCoachReviewText(userId: string, tableId: string): Promise<string | null> {
    if (typeof this.dataSource?.query !== 'function') return null;
    const res = await this.dataSource.query(
      `SELECT review FROM hand_coach_reviews
       WHERE user_id = $1 AND table_id = $2
       ORDER BY day DESC
       LIMIT 1`,
      [userId, tableId],
    );
    const rows = Array.isArray(res) ? (res as { review?: unknown }[]) : [];
    return typeof rows[0]?.review === 'string' ? rows[0].review : null;
  }

  /** Server setting only. Request bodies cannot raise this. */
  private analysisDailyLimit(): number {
    return clampAnalysisDailyLimit(this.siteConfig?.getRoomSettings().analysisDailyLimit);
  }

  private analysisCoachPrompt(): string {
    return this.siteConfig?.getRoomSettings().analysisCoachPrompt
      ?? DEFAULT_ANALYSIS_COACH_PROMPT;
  }

  private coachJobKey(userId: string, tableId: string): string {
    return `${userId}:${tableId}`;
  }

  private isCoachConfigured(): boolean {
    return !!this.chat && !this.chat.configurationError('cohere');
  }

  private async runCoachChunks(input: {
    userId: string;
    hands: HandHistoryRow[];
    truncated: boolean;
    systemPrompt: string;
  }): Promise<{ reviews: Record<string, string>; summary: string } | null> {
    if (!this.chat) return null;
    const handIds = coachPromptHandIds(input.hands);
    const chunks = splitCoachHands(input.hands, COACH_CHUNK_HANDS);
    const reviewParts: Array<Record<string, string>> = [];
    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i]!;
      const prompt = buildCoachPrompt(
        chunk,
        input.userId,
        input.truncated && i === 0,
        input.systemPrompt,
      );
      const result = await this.chat.completeCustom({
        system: prompt.system,
        user: prompt.user,
        provider: 'cohere',
        maxTokens: coachMaxTokens(chunk.length),
        timeoutMs: COACH_LLM_TIMEOUT_MS,
      });
      const text = result.text?.trim() ?? '';
      const parsed = text ? parseHandReviews(text, prompt.handIds) : null;
      if (!parsed) return null;
      reviewParts.push(parsed);
    }
    const reviews = mergeCoachReviews(reviewParts);
    const summaryPrompt = buildTableSummaryPrompt(handIds, reviews, input.truncated);
    const summaryResult = await this.chat.completeCustom({
      system: summaryPrompt.system,
      user: summaryPrompt.user,
      provider: 'cohere',
      maxTokens: 500,
      timeoutMs: COACH_LLM_TIMEOUT_MS,
    });
    const summary =
      summaryFromRaw(summaryResult.text?.trim() ?? '') ||
      `You played ${handIds.length} hands. Review the notes below for the main leaks and adjustments.`;
    return { reviews, summary };
  }

  private async notifyCoachFailed(
    userId: string,
    tableId: string,
    day: string,
    key: string,
    rerun = false,
  ): Promise<void> {
    if (!this.notifications) return;
    const suffix = rerun ? `:${Date.now()}` : '';
    await this.notifications.notify(userId, {
      type: 'analysis_failed',
      title: 'Analysis could not finish',
      body: 'The coach hit a snag on this table. Open it and try again.',
      href: `/analysis/${encodeURIComponent(tableId)}`,
      dedupeKey: `analysis_failed:${tableId}:${day}:${key}${suffix}`,
    });
  }

  private async processQueuedCoach(input: {
    userId: string;
    tableId: string;
    day: string;
    limit: number;
    key: string;
    hands: HandHistoryRow[];
    truncated: boolean;
    rerun?: boolean;
  }): Promise<void> {
    try {
      const chunked = await this.runCoachChunks({
        userId: input.userId,
        hands: input.hands,
        truncated: input.truncated,
        systemPrompt: this.analysisCoachPrompt(),
      });
      if (!chunked) {
        await this.notifyCoachFailed(input.userId, input.tableId, input.day, input.key, input.rerun);
        return;
      }
      const review = JSON.stringify({
        key: input.key,
        summary: chunked.summary,
        hands: chunked.reviews,
      });
      await this.saveCoachReviewGuarded(
        {
          userId: input.userId,
          tableId: input.tableId,
          day: input.day,
          handsKey: input.key,
          review,
        },
        input.limit,
      );
      if (this.notifications) {
        const suffix = input.rerun ? `:${Date.now()}` : '';
        await this.notifications.notify(input.userId, {
          type: 'analysis_ready',
          title: 'Analysis is ready',
          body: 'Your table coach review is done. Tap to open it.',
          href: `/analysis/${encodeURIComponent(input.tableId)}`,
          dedupeKey: `analysis_ready:${input.tableId}:${input.day}:${input.key}${suffix}`,
        });
      }
    } catch (err) {
      if (err instanceof CoachSlotDenied) throw err;
      console.error('[history] queued coach failed', err);
      await this.notifyCoachFailed(input.userId, input.tableId, input.day, input.key, input.rerun);
    }
  }

  async queueCoachTable(
    userId: string,
    tableId: string,
    now = new Date(),
    opts?: { rerun?: boolean },
  ): Promise<CoachQueueOutcome> {
    const day = utcCoachDay(now);
    const limit = this.analysisDailyLimit();
    const rows = await this.listCoachReviews(userId, day);
    const quota = () => coachQuota(rows, limit);
    const page = await this.listAnalysisHands(userId, { tableId, limit: COACH_HAND_CAP });
    if (page.hands.length === 0) {
      const q = quota();
      return { ok: false, code: 'empty', message: 'No hands at this table can be coached.', ...q };
    }
    const key = coachPromptKey(page.hands);
    const decision = decideCoach(rows, tableId, key, limit, { force: opts?.rerun });
    if (decision.kind === 'blocked') {
      const q = quota();
      return {
        ok: false,
        code: 'limit',
        message: `You can coach ${limit} tables a day. Try again tomorrow.`,
        ...q,
      };
    }
    if (decision.kind === 'cached') {
      const q = quota();
      return {
        ok: true,
        queued: false,
        cached: true,
        reviews: reviewsFromStored(decision.review),
        summary: summaryFromStored(decision.review),
        ...q,
      };
    }
    if (!this.isCoachConfigured()) {
      const q = quota();
      return { ok: false, code: 'unconfigured', message: 'Coaching is not configured.', ...q };
    }
    const jobKey = this.coachJobKey(userId, tableId);
    if (!this.coachJobs.has(jobKey)) {
      this.coachJobs.add(jobKey);
      void this.processQueuedCoach({
        userId,
        tableId,
        day,
        limit,
        key,
        hands: page.hands,
        truncated: page.nextBefore !== null,
        rerun: opts?.rerun,
      }).finally(() => {
        this.coachJobs.delete(jobKey);
      });
    }
    const q = quota();
    return { ok: true, queued: true, cached: false, ...q };
  }

  async coachTable(userId: string, tableId: string, now = new Date()): Promise<CoachOutcome> {
    const day = utcCoachDay(now);
    const limit = this.analysisDailyLimit();
    const rows = await this.listCoachReviews(userId, day);
    const page = await this.listAnalysisHands(userId, { tableId, limit: COACH_HAND_CAP });
    const handCount = page.hands.length;
    try {
      return await runTableCoach({
        userId,
        tableId,
        day,
        hands: page.hands,
        truncated: page.nextBefore !== null,
        rows,
        limit,
        systemPrompt: this.analysisCoachPrompt(),
        configured: !!this.chat && !this.chat.configurationError('cohere'),
        save: (row) => this.saveCoachReviewGuarded(row, limit),
        complete: (system, user) =>
          this.chat
            ? this.chat.completeCustom({
                system,
                user,
                provider: 'cohere',
                maxTokens: coachMaxTokens(handCount),
                timeoutMs: COACH_LLM_TIMEOUT_MS,
              })
            : Promise.resolve({ text: null, error: 'Coaching is not configured' }),
      });
    } catch (err) {
      if (!(err instanceof CoachSlotDenied)) throw err;
      const fresh = await this.listCoachReviews(userId, day);
      const quota = coachQuota(fresh, limit);
      return {
        ok: false,
        code: 'limit',
        message: `You can coach ${limit} tables a day. Try again tomorrow.`,
        ...quota,
      };
    }
  }

  private async listCoachReviews(userId: string, day: string): Promise<CoachReviewRow[]> {
    const res = await this.dataSource.query(
      `SELECT user_id as "userId", table_id as "tableId", day, hands_key as "handsKey", review
       FROM hand_coach_reviews WHERE user_id = $1 AND day = $2`,
      [userId, day],
    );
    return Array.isArray(res) ? (res as CoachReviewRow[]) : [];
  }

  private async saveCoachReview(row: CoachReviewRow): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO hand_coach_reviews (user_id, table_id, day, hands_key, review)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, table_id, day)
       DO UPDATE SET hands_key = EXCLUDED.hands_key, review = EXCLUDED.review, created_at = NOW()`,
      [row.userId, row.tableId, row.day, row.handsKey, row.review],
    );
  }

  /**
   * Counts this player's tables for the day under a lock, then inserts.
   * A second request cannot slip in between the count and the write.
   */
  private async saveCoachReviewGuarded(row: CoachReviewRow, limit: number): Promise<void> {
    const tx = this.dataSource?.transaction;
    if (typeof tx !== 'function') {
      await this.saveCoachReview(row);
      return;
    }
    const allowed = await this.dataSource.transaction(async (manager) => {
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
        `coach:${row.userId}:${row.day}`,
      ]);
      const res = await manager.query(
        `SELECT table_id as "tableId" FROM hand_coach_reviews WHERE user_id = $1 AND day = $2`,
        [row.userId, row.day],
      );
      const ids = (Array.isArray(res) ? res : []).map((r: { tableId?: string }) => r.tableId);
      if (!ids.includes(row.tableId) && ids.length >= limit) return false;
      await manager.query(
        `INSERT INTO hand_coach_reviews (user_id, table_id, day, hands_key, review)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, table_id, day)
         DO UPDATE SET hands_key = EXCLUDED.hands_key, review = EXCLUDED.review, created_at = NOW()`,
        [row.userId, row.tableId, row.day, row.handsKey, row.review],
      );
      return true;
    });
    if (!allowed) throw new CoachSlotDenied();
  }

  private async ensureHistorySchema(): Promise<void> {
    await this.dataSource.query(
      `ALTER TABLE hand_history ADD COLUMN IF NOT EXISTS contest_id text`,
    );
    await this.dataSource.query(
      `ALTER TABLE hand_history ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'online'`,
    );
    await this.dataSource.query(`
      DELETE FROM hand_history a
      USING hand_history b
      WHERE a.table_id = b.table_id
        AND a.hand_id = b.hand_id
        AND (
          a.started_at > b.started_at
          OR (a.started_at = b.started_at AND a.id > b.id)
        )
    `);
    await this.dataSource.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS hand_history_table_hand_uidx ON hand_history (table_id, hand_id)`,
    );
    await this.dataSource.query(
      `CREATE INDEX IF NOT EXISTS hand_history_contest_idx ON hand_history (contest_id)`,
    );
    // Side table for O(log n) "hands for user" lookups (analysis / together / counts).
    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS hand_history_players (
        hand_id text NOT NULL,
        user_id text NOT NULL,
        started_at timestamptz NOT NULL,
        PRIMARY KEY (hand_id, user_id)
      )
    `);
    await this.dataSource.query(
      `CREATE INDEX IF NOT EXISTS hand_history_players_user_started_idx
       ON hand_history_players (user_id, started_at DESC)`,
    );
    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS app_migrations (
        id text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT NOW()
      )
    `);
    const migrated = (await this.dataSource.query(
      `INSERT INTO app_migrations (id) VALUES ('hand_history_players_v1')
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
    )) as { id: string }[] | { rows?: { id: string }[] };
    const migratedRows = Array.isArray(migrated)
      ? migrated
      : Array.isArray(migrated?.rows)
        ? migrated.rows
        : [];
    if (migratedRows.length > 0) {
      await this.dataSource.query(`
        INSERT INTO hand_history_players (hand_id, user_id, started_at)
        SELECT h.id, p.user_id, h.started_at
        FROM hand_history h
        CROSS JOIN LATERAL (
          SELECT DISTINCT elem->>'userId' AS user_id
          FROM jsonb_array_elements(
            CASE
              WHEN h.result_json IS NULL THEN '[]'::jsonb
              WHEN jsonb_typeof(h.result_json::jsonb -> 'players') = 'array'
                THEN h.result_json::jsonb -> 'players'
              ELSE '[]'::jsonb
            END
          ) elem
          WHERE COALESCE(elem->>'userId', '') <> ''
        ) p
        ON CONFLICT DO NOTHING
      `);
    }
    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS hand_coach_reviews (
        user_id text NOT NULL,
        table_id text NOT NULL,
        day text NOT NULL,
        hands_key text NOT NULL,
        review text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, table_id, day)
      )
    `);
    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS user_recap_years (
        user_id text NOT NULL,
        year int NOT NULL,
        payload jsonb NOT NULL,
        banter text,
        banter_source text,
        updated_at timestamptz NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, year)
      )
    `);
    // Invite codes are unique only among live rooms; history must allow reuse.
    await this.dataSource.query(
      `ALTER TABLE tables DROP CONSTRAINT IF EXISTS tables_invite_code_key`,
    );
  }

  private async backfillHandsPlayed(): Promise<void> {
    const counts = await this.store.countHandsByUser();
    const humans = new Map<string, number>();
    for (const [userId, n] of counts) {
      if (isBotUserId(userId)) continue;
      humans.set(userId, n);
    }
    await this.auth.applyHandsPlayedCounts(humans);
  }
}

export { FileHistoryStore, type HandHistoryStore };

import { authedFetch } from './client';

export type UploadHandPayload = {
  tableId: string;
  handId: string;
  startedAt: number;
  endedAt: number;
  contestId?: string | null;
  source: 'offline';
  botGroupId?: string | null;
  gameComplete?: boolean;
  result: unknown;
  chat?: Array<{ at: number; userId: string; name: string; text: string; kind?: string }>;
};

export type UploadHandResponse = {
  ok: true;
  inserted: boolean;
  whuffiesAwarded?: number;
  whuffieBalance?: number;
};

export async function uploadOfflineHand(sessionToken: string, body: UploadHandPayload) {
  return authedFetch('/api/history/hands', {
    sessionToken,
    method: 'POST',
    body,
  }) as Promise<UploadHandResponse>;
}

export type MyHandRow = {
  id: string;
  tableId: string;
  handId: string;
  contestId: string | null;
  source: string;
  startedAt: string;
  endedAt: string | null;
  resultJson: string | Record<string, unknown>;
};

export type AnalysisHandsQuery = {
  tableId?: string;
  since?: number;
  before?: number;
  limit?: number;
  /** Only hands vs bots (incl. offline) or vs other players. */
  opponents?: 'bots' | 'players';
  /** Only hands/tables that include this opponent (user id or display-name match). */
  vs?: string;
};

function analysisSearch(query: AnalysisHandsQuery): string {
  const params = new URLSearchParams();
  if (query.tableId) params.set('tableId', query.tableId);
  if (query.opponents) params.set('opponents', query.opponents);
  if (query.vs?.trim()) params.set('vs', query.vs.trim());
  if (query.since !== undefined) params.set('since', String(Math.floor(query.since)));
  if (query.before !== undefined) params.set('before', String(Math.floor(query.before)));
  if (query.limit !== undefined) params.set('limit', String(Math.floor(query.limit)));
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export async function fetchAnalysisHands(
  sessionToken: string,
  query: AnalysisHandsQuery = {},
  opts?: { silent?: boolean },
) {
  return authedFetch(`/api/me/analysis/hands${analysisSearch(query)}`, {
    sessionToken,
    silent: opts?.silent,
  }) as Promise<{
    hands: MyHandRow[];
    nextBefore: number | null;
  }>;
}

export type AnalysisTableRow = {
  tableId: string;
  source: string;
  opponents: 'bots' | 'players';
  firstAt: number;
  lastAt: number;
  hands: number;
  handsWon: number;
  /** Other players dealt in at this table. */
  players: { userId: string; name: string; isBot: boolean }[];
  /** A coaching review has already been saved for this table. */
  coached?: boolean;
};

export type AnalysisOpponentSplit = {
  tables: number;
  hands: number;
  handsWon: number;
};

/** Totals over every analysable table matching the filters, not just the returned page. */
export type AnalysisTablesSummary = {
  tables: number;
  hands: number;
  handsWon: number;
  analyzedTables: number;
  vsBots: AnalysisOpponentSplit;
  vsPlayers: AnalysisOpponentSplit;
  /** Distinct opponents dealt in across those tables. */
  opponents: { players: number; bots: number };
  /** False when the server scan budget ran out before the oldest table. */
  complete: boolean;
};

export async function fetchAnalysisTables(
  sessionToken: string,
  query: Omit<AnalysisHandsQuery, 'tableId'> = {},
  opts?: { signal?: AbortSignal; silent?: boolean },
) {
  return authedFetch(`/api/me/analysis/tables${analysisSearch(query)}`, {
    sessionToken,
    signal: opts?.signal,
    silent: opts?.silent,
  }) as Promise<{
    tables: AnalysisTableRow[];
    nextBefore: number | null;
    summary?: AnalysisTablesSummary;
  }>;
}

export type CoachQuota = {
  limit: number;
  used: number;
  remaining: number;
  reviews: Record<string, string>;
  summary: string;
};

export type CoachStartResponse =
  | { ok: true; queued: true; cached: false; limit: number; used: number; remaining: number }
  | {
      ok: true;
      queued: false;
      cached: true;
      limit: number;
      used: number;
      remaining: number;
      reviews: Record<string, string>;
      summary: string;
    };

export async function fetchCoachQuota(sessionToken: string, tableId?: string) {
  const qs = tableId ? `?tableId=${encodeURIComponent(tableId)}` : '';
  return authedFetch(`/api/me/analysis/coach/quota${qs}`, {
    sessionToken,
    silent: true,
  }) as Promise<CoachQuota>;
}

export async function requestTableCoach(
  sessionToken: string,
  tableId: string,
  opts?: { rerun?: boolean },
) {
  return authedFetch('/api/me/analysis/coach', {
    sessionToken,
    method: 'POST',
    body: opts?.rerun ? { tableId, rerun: true } : { tableId },
    silent: true,
  }) as Promise<CoachStartResponse>;
}

export async function fetchMyHands(sessionToken: string, limit = 50) {
  const n = Math.max(1, Math.min(200, Math.floor(limit)));
  return authedFetch(`/api/me/hands?limit=${n}`, { sessionToken }) as Promise<{
    hands: MyHandRow[];
  }>;
}

export type MyHandStats = {
  handsPlayed: number;
  handsWon: number;
  showdownsPlayed: number;
  showdownsWon: number;
  /** `at` is the end time of the session the hand was made in (ms). */
  bestHand: { handName: string; at: number } | null;
  favouriteTable: { name: string; hands: number } | null;
  bestHands?: { handName: string; net: number; at: number; tableName: string | null }[];
  byPosition?: { position: string; hands: number; won: number; winRate: number }[];
};

export async function fetchMyHandStats(sessionToken: string) {
  return authedFetch('/api/me/hands/stats', { sessionToken, silent: true }) as Promise<MyHandStats>;
}

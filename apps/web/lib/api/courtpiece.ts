import type {
  CourtpieceAddBotBody,
  CourtpieceMatchListItem,
  CourtpieceMatchRecord,
  CourtpiecePublicTablesResponse,
  CourtpieceRulesPatch,
  CourtpieceRulesVariant,
  CourtpieceStats,
  CreateCourtpieceBody,
} from '@poker/protocol';
import { apiBase, apiFetch, parseError, sessionHeaders, type AuthOptions, authedFetch } from './client';

export interface CreateCourtpieceResult {
  courtpieceId: string;
  inviteCode: string;
  name: string;
  maxSeats: number;
  rulesVariant: CourtpieceRulesVariant;
  inviteCount?: number;
}

export interface CourtpieceInviteResult {
  courtpieceId: string;
  inviteCode: string;
  name: string;
  maxSeats: number;
  rulesVariant: CourtpieceRulesVariant;
}

export interface CourtpieceChatLine {
  userId: string;
  name: string;
  text: string;
  at: number;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function pickId(raw: Record<string, unknown>): string {
  const nested = asRecord(raw.courtpiece);
  const id = nested?.courtpieceId ?? nested?.id ?? raw.courtpieceId ?? raw.id;
  return typeof id === 'string' ? id : '';
}

function pickString(raw: Record<string, unknown>, key: string, fallback = ''): string {
  const nested = asRecord(raw.courtpiece);
  const value = nested?.[key] ?? raw[key];
  return typeof value === 'string' ? value : fallback;
}

function pickVariant(raw: Record<string, unknown>): CourtpieceRulesVariant {
  const nested = asRecord(raw.courtpiece);
  const value = nested?.rulesVariant ?? raw.rulesVariant;
  if (
    value === 'classic_full' ||
    value === 'hokm' ||
    value === 'single_sir' ||
    value === 'double_sir'
  ) {
    return value;
  }
  return 'classic';
}

/** `visibility` has a server default, so callers may leave it out. */
export async function createCourtpiece(
  input: Omit<CreateCourtpieceBody, 'visibility'> & Partial<Pick<CreateCourtpieceBody, 'visibility'>>,
  sessionToken: string,
) {
  const res = await apiFetch(`${apiBase()}/api/courtpiece`, {
    method: 'POST',
    headers: sessionHeaders(sessionToken),
    body: JSON.stringify(input),
    silent: true,
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Failed to create Court Piece board'));
  }
  const raw = asRecord(await res.json()) ?? {};
  const courtpieceId = pickId(raw);
  if (!courtpieceId) throw new Error('Failed to create Court Piece board');
  return {
    courtpieceId,
    inviteCode: pickString(raw, 'inviteCode'),
    name: pickString(raw, 'name', 'Court Piece'),
    maxSeats: 4,
    rulesVariant: pickVariant(raw),
    inviteCount: typeof raw.inviteCount === 'number' ? raw.inviteCount : undefined,
  } satisfies CreateCourtpieceResult;
}

export async function resolveCourtpieceInvite(code: string) {
  const res = await apiFetch(`${apiBase()}/api/courtpiece/invite/${encodeURIComponent(code)}`, { silent: true });
  if (!res.ok) throw new Error('Invite not found');
  const raw = asRecord(await res.json()) ?? {};
  const courtpieceId = pickId(raw);
  if (!courtpieceId) throw new Error('Invite not found');
  return {
    courtpieceId,
    inviteCode: pickString(raw, 'inviteCode', code),
    name: pickString(raw, 'name', 'Court Piece'),
    maxSeats: 4,
    rulesVariant: pickVariant(raw),
  } satisfies CourtpieceInviteResult;
}

export async function fetchCourtpieceChat(courtpieceId: string, options?: AuthOptions) {
  if (options?.sessionToken) {
    return authedFetch(`/api/courtpiece/${courtpieceId}/chat`, {
      ...options,
      silent: true,
    }) as Promise<{
      messages: CourtpieceChatLine[];
    }>;
  }
  const res = await apiFetch(
    `${apiBase()}/api/courtpiece/${encodeURIComponent(courtpieceId)}/chat`,
    { silent: true },
  );
  if (!res.ok) throw new Error(await parseError(res, 'Failed to load chat'));
  return res.json() as Promise<{ messages: CourtpieceChatLine[] }>;
}

/* —— Redesign: public tables, stats, history, host tools —— */

export async function fetchPublicCourtpieceTables(variant?: CourtpieceRulesVariant) {
  const q = variant ? `?variant=${encodeURIComponent(variant)}` : '';
  const res = await apiFetch(`${apiBase()}/api/courtpiece/public${q}`, { silent: true });
  if (!res.ok) throw new Error(await parseError(res, 'Failed to load public tables'));
  return (await res.json()) as CourtpiecePublicTablesResponse;
}

export function fetchCourtpieceStats(sessionToken: string) {
  return authedFetch('/api/courtpiece/stats/me', { sessionToken, silent: true }) as Promise<CourtpieceStats>;
}

export function fetchCourtpieceHistory(sessionToken: string, limit = 30) {
  return authedFetch(`/api/courtpiece/history?limit=${limit}`, { sessionToken, silent: true }) as Promise<{
    matches: CourtpieceMatchListItem[];
  }>;
}

export function fetchCourtpieceMatch(sessionToken: string, matchId: string) {
  return authedFetch(`/api/courtpiece/history/${encodeURIComponent(matchId)}`, {
    sessionToken,
    silent: true,
  }) as Promise<{ match: CourtpieceMatchRecord }>;
}

export function updateCourtpieceRules(sessionToken: string, courtpieceId: string, patch: CourtpieceRulesPatch) {
  return authedFetch(`/api/courtpiece/${encodeURIComponent(courtpieceId)}/rules`, {
    sessionToken,
    method: 'PATCH',
    body: patch,
  }) as Promise<{ ok: true }>;
}

export function swapCourtpiecePartners(sessionToken: string, courtpieceId: string) {
  return authedFetch(`/api/courtpiece/${encodeURIComponent(courtpieceId)}/swap-partners`, {
    sessionToken,
    method: 'POST',
    body: {},
  }) as Promise<{ ok: true }>;
}

export function addCourtpieceBot(sessionToken: string, courtpieceId: string, body: CourtpieceAddBotBody) {
  return authedFetch(`/api/courtpiece/${encodeURIComponent(courtpieceId)}/bots`, {
    sessionToken,
    method: 'POST',
    body,
  }) as Promise<{ ok: true; added: number }>;
}

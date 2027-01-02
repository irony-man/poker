import type { CreateTableBody } from '@poker/protocol';
import { apiBase, apiFetch, authedFetch, parseError, sessionHeaders, type AuthOptions } from './client';

export async function createTable(input: CreateTableBody, sessionToken: string) {
  const res = await apiFetch(`${apiBase()}/api/tables`, {
    method: 'POST',
    headers: sessionHeaders(sessionToken),
    body: JSON.stringify(input),
    silent: true,
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Failed to create table'));
  }
  return res.json() as Promise<{
    tableId: string;
    inviteCode: string;
    name: string;
    config: {
      maxSeats: number;
      smallBlind: number;
      bigBlind: number;
      buyIn: number;
      turnTimeMs: number;
    };
    inviteCount?: number;
  }>;
}

export async function inviteTableFriends(
  tableId: string,
  friendUserIds: string[],
  options: AuthOptions,
) {
  return authedFetch(`/api/tables/${tableId}/invite-friends`, {
    ...options,
    method: 'POST',
    body: { friendUserIds },
  }) as Promise<{ inviteCount: number; challengeIds: string[]; seatsAdded?: number }>;
}

export interface PublicTableSummary {
  tableId: string;
  inviteCode: string;
  name: string;
  stakeId: string;
  seatedCount: number;
  maxSeats: number;
  pot?: number;
  players?: { userId: string; name: string; avatarId: number; avatarUrl: string | null }[];
  config: {
    maxSeats: number;
    smallBlind: number;
    bigBlind: number;
    buyIn: number;
    turnTimeMs: number;
  };
}

export interface RecentTableSummary {
  tableId: string;
  name: string;
  inviteCode: string | null;
  isLive: boolean;
  smallBlind: number | null;
  bigBlind: number | null;
  seatedCount: number;
  maxSeats: number;
  handsPlayed: number;
  lastPlayedAt: number;
  /** True when the viewer currently has a seat at this live table. */
  seated?: boolean;
}

export async function listRecentTables(options: AuthOptions) {
  return authedFetch('/api/tables/recent', {
    ...options,
    method: 'GET',
  }) as Promise<{ tables: RecentTableSummary[] }>;
}

export async function listPublicTables(opts: { silent?: boolean } = {}) {
  const res = await apiFetch(`${apiBase()}/api/tables`, { silent: opts.silent });
  if (!res.ok) throw new Error('Failed to load tables');
  return res.json() as Promise<{ tables: PublicTableSummary[] }>;
}

export async function resolveInvite(code: string) {
  const res = await apiFetch(`${apiBase()}/api/tables/invite/${code}`, { silent: true });
  if (!res.ok) throw new Error('Invite not found');
  return res.json() as Promise<{
    tableId: string;
    inviteCode: string;
    name: string;
    config: {
      maxSeats: number;
      smallBlind: number;
      bigBlind: number;
      buyIn: number;
      turnTimeMs: number;
    };
  }>;
}

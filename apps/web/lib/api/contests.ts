import type { ContestHandSummary, ContestMode, ContestView } from '@poker/protocol';
import { apiBase, apiFetch, authedFetch, parseError, sessionHeaders, type AuthOptions } from './client';
import type { MyHandRow } from './history';

export async function createContest(
  input: {
    name?: string;
    mode: ContestMode;
    fieldSize: number;
    startingStack: number;
    smallBlind?: number;
    bigBlind?: number;
    turnTimeMs?: number;
    /** Wallet entry fee; must equal `startingStack`. */
    entryFee: number;
    botCount?: number;
    isPrivate?: boolean;
    inviteCode?: string;
    autoStart?: boolean;
    handLimit?: number;
    inviteFriendIds?: string[];
  },
  sessionToken: string,
) {
  const res = await apiFetch(`${apiBase()}/api/contests`, {
    method: 'POST',
    headers: sessionHeaders(sessionToken),
    body: JSON.stringify(input),
    silent: true,
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Failed to create contest'));
  }
  return res.json() as Promise<{ contest: ContestView; inviteCount?: number; chipBalance?: number }>;
}

export async function inviteContestFriends(
  contestId: string,
  friendUserIds: string[],
  options: AuthOptions,
) {
  return authedFetch(`/api/contests/${contestId}/invite-friends`, {
    ...options,
    method: 'POST',
    body: { friendUserIds },
  }) as Promise<{ inviteCount: number; challengeIds: string[]; contest?: ContestView }>;
}

export async function listPublicContests(opts: { silent?: boolean } = {}) {
  const res = await apiFetch(`${apiBase()}/api/contests`, { silent: opts.silent });
  if (!res.ok) throw new Error('Failed to load contests');
  return res.json() as Promise<{ contests: ContestView[] }>;
}

/** Public contests in every status. Open-registration home lists stay on `listPublicContests`. */
export async function listContestBrowse(opts: { silent?: boolean } = {}) {
  const res = await apiFetch(`${apiBase()}/api/contests/browse`, { silent: opts.silent });
  if (!res.ok) throw new Error('Failed to load contests');
  return res.json() as Promise<{ contests: ContestView[] }>;
}

export async function listMyContests(options: AuthOptions) {
  return authedFetch('/api/contests/mine', options) as Promise<{ contests: ContestView[] }>;
}

export async function listSocialContests(options: AuthOptions) {
  return authedFetch('/api/contests/social', options) as Promise<{
    invited: ContestView[];
    friends: ContestView[];
  }>;
}

export async function resolveContestInvite(code: string) {
  const res = await apiFetch(`${apiBase()}/api/contests/invite/${code}`, { silent: true });
  if (!res.ok) throw new Error('Contest not found');
  return res.json() as Promise<{ contest: ContestView }>;
}

export async function getContest(contestId: string) {
  const res = await apiFetch(`${apiBase()}/api/contests/${contestId}`, { silent: true });
  if (!res.ok) throw new Error('Contest not found');
  return res.json() as Promise<{ contest: ContestView }>;
}

export async function getContestHands(contestId: string, sessionToken?: string | null) {
  const res = await apiFetch(`${apiBase()}/api/contests/${contestId}/hands`, {
    headers: sessionHeaders(sessionToken),
  });
  if (!res.ok) throw new Error(await parseError(res, 'Could not load hands'));
  return res.json() as Promise<{ hands: ContestHandSummary[] }>;
}

/** Full redacted resultJson — used when /hands is an older summary-only payload. */
export async function getContestHistory(contestId: string, sessionToken?: string | null) {
  const res = await apiFetch(`${apiBase()}/api/contests/${contestId}/history`, {
    headers: sessionHeaders(sessionToken),
  });
  if (!res.ok) throw new Error(await parseError(res, 'Could not load history'));
  return res.json() as Promise<{ hands: MyHandRow[] }>;
}

export async function registerContest(contestId: string, options: AuthOptions) {
  return authedFetch(`/api/contests/${contestId}/register`, {
    ...options,
    method: 'POST',
    body: {},
  }) as Promise<{ contest: ContestView; chipBalance?: number }>;
}

export async function unregisterContest(contestId: string, options: AuthOptions) {
  return authedFetch(`/api/contests/${contestId}/unregister`, {
    ...options,
    method: 'POST',
    body: {},
  }) as Promise<{ contest: ContestView; chipBalance?: number }>;
}

export async function startContest(contestId: string, options: AuthOptions) {
  return authedFetch(`/api/contests/${contestId}/start`, {
    ...options,
    method: 'POST',
    body: {},
  }) as Promise<{ contest: ContestView }>;
}

export async function cancelContest(contestId: string, options: AuthOptions) {
  return authedFetch(`/api/contests/${contestId}/cancel`, {
    ...options,
    method: 'POST',
    body: {},
  }) as Promise<{ contest: ContestView }>;
}

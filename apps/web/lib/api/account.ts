import type {
  AuthSessionInfo,
  BlockedPlayer,
  DailyBonusStatus,
  PrivacySettings,
  RatingOverview,
  UpdatePrivacyBody,
} from '@poker/protocol';
import { apiBase, apiFetch, authedFetch, failFromResponse, sessionHeaders } from './client';

export type {
  AuthSessionInfo,
  BlockedPlayer,
  DailyBonusStatus,
  PrivacySettings,
  UpdatePrivacyBody,
};

export async function fetchPrivacy(sessionToken: string) {
  return authedFetch('/api/me/privacy', { sessionToken, silent: true }) as Promise<PrivacySettings>;
}

export async function updatePrivacy(sessionToken: string, body: UpdatePrivacyBody) {
  return authedFetch('/api/me/privacy', {
    sessionToken,
    method: 'PATCH',
    body,
    silent: true,
  }) as Promise<PrivacySettings>;
}

export async function listBlocks(sessionToken: string) {
  return authedFetch('/api/me/blocks', { sessionToken, silent: true }) as Promise<{
    players: BlockedPlayer[];
  }>;
}

export async function blockPlayer(sessionToken: string, userId: string, reason?: string) {
  return authedFetch('/api/me/blocks', {
    sessionToken,
    method: 'POST',
    body: { userId, reason },
  }) as Promise<BlockedPlayer>;
}

export async function unblockPlayer(sessionToken: string, userId: string) {
  return authedFetch(`/api/me/blocks/${encodeURIComponent(userId)}`, {
    sessionToken,
    method: 'DELETE',
    silent: true,
  }) as Promise<{ ok: true }>;
}

export async function listSessions(sessionToken: string) {
  return authedFetch('/api/me/sessions', { sessionToken, silent: true }) as Promise<{
    sessions: AuthSessionInfo[];
  }>;
}

export async function fetchDailyBonus(sessionToken: string) {
  return authedFetch('/api/me/daily-bonus', { sessionToken, silent: true }) as Promise<DailyBonusStatus>;
}

export async function claimDailyBonus(sessionToken: string, opts?: { silent?: boolean }) {
  return authedFetch('/api/me/daily-bonus', {
    sessionToken,
    method: 'POST',
    silent: opts?.silent,
  }) as Promise<{ amount: number; balance: number; claimedOn: string }>;
}

export async function resetChips(sessionToken: string) {
  return authedFetch('/api/me/reset-chips', {
    sessionToken,
    method: 'POST',
    silent: true,
  }) as Promise<{ balance: number; resetTo: number }>;
}

export async function fetchWeeklyRank(sessionToken: string) {
  return authedFetch('/api/me/weekly-rank', { sessionToken, silent: true }) as Promise<{
    rank: number | null;
    players: number;
  }>;
}

export type { TrophyShelfItem as TrophyRow } from '@poker/protocol';

export async function fetchTrophies(sessionToken: string) {
  return authedFetch('/api/me/trophies', { sessionToken, silent: true }) as Promise<{
    trophies: import('@poker/protocol').TrophyShelfItem[];
  }>;
}

export async function fetchMyRating(sessionToken: string) {
  return authedFetch('/api/me/rating', { sessionToken, silent: true }) as Promise<RatingOverview>;
}

export async function exportAccount(sessionToken: string) {
  const res = await apiFetch(`${apiBase()}/api/me/export`, {
    headers: sessionHeaders(sessionToken),
    silent: true,
  });
  if (!res.ok) await failFromResponse(res, 'Could not export account');
  return res.blob();
}

export async function deleteAccount(
  sessionToken: string,
  body: { confirm: 'DELETE'; password?: string },
) {
  return authedFetch('/api/me', {
    sessionToken,
    method: 'DELETE',
    body,
    silent: true,
  }) as Promise<{ ok: true }>;
}

export async function fetchLobbyStats() {
  const res = await apiFetch(`${apiBase()}/api/tables/lobby-stats`, { silent: true });
  if (!res.ok) return { playingNow: 0, openTables: 0, foreverFree: true };
  return res.json() as Promise<{ playingNow: number; openTables: number; foreverFree: boolean }>;
}

export async function listLastWeekContests() {
  const res = await apiFetch(`${apiBase()}/api/contests/last-week`, { silent: true });
  if (!res.ok) return { winners: [] as LastWeekWinner[] };
  const data = (await res.json()) as {
    contests?: Array<{
      id: string;
      name: string;
      placements?: Array<{
        userId: string;
        name: string;
        place: number;
        prizeChips?: number;
        prizeWhuffies?: number;
      }>;
    }>;
  };
  const winners: LastWeekWinner[] = [];
  for (const contest of data.contests ?? []) {
    const first = contest.placements?.find((p) => p.place === 1) ?? contest.placements?.[0];
    if (!first) continue;
    winners.push({
      contestId: contest.id,
      contestName: contest.name,
      userId: first.userId,
      name: first.name,
      place: first.place,
      prizeChips: first.prizeChips ?? 0,
      prizeWhuffies: first.prizeWhuffies ?? 0,
    });
  }
  return { winners };
}

export type LastWeekWinner = {
  contestId: string;
  contestName: string;
  userId: string;
  name: string;
  place: number;
  prizeChips: number;
  prizeWhuffies: number;
};

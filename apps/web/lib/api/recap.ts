import type { RecapBanterResponse, RecapYearPayload } from '@poker/protocol';
import { apiBase, apiFetch, authedFetch, parseError, sessionHeaders } from './client';

export type { RecapBanterResponse, RecapYearPayload };

export async function fetchMyRecap(
  sessionToken: string,
  year: number,
  opts?: { refresh?: boolean },
): Promise<RecapYearPayload> {
  const qs = opts?.refresh ? '?refresh=1' : '';
  return authedFetch(`/api/me/recap/${year}${qs}`, { sessionToken, silent: true }) as Promise<RecapYearPayload>;
}

export async function fetchPublicRecap(
  username: string,
  year: number,
  sessionToken?: string | null,
): Promise<RecapYearPayload> {
  const res = await apiFetch(
    `${apiBase()}/api/users/${encodeURIComponent(username)}/recap/${year}`,
    { headers: sessionHeaders(sessionToken), silent: true },
  );
  if (res.status === 404) throw new Error('User not found');
  if (!res.ok) throw new Error(await parseError(res, 'Could not load Recap'));
  return res.json() as Promise<RecapYearPayload>;
}

export async function fetchMyRecapBanter(
  sessionToken: string,
  year: number,
  opts?: { force?: boolean; silent?: boolean },
): Promise<RecapBanterResponse> {
  return authedFetch(`/api/me/recap/${year}/banter`, {
    sessionToken,
    method: 'POST',
    body: opts?.force ? { force: true } : {},
    silent: opts?.silent,
  }) as Promise<RecapBanterResponse>;
}

export async function fetchPublicRecapBanter(
  username: string,
  year: number,
): Promise<{ text: string | null; source: 'llm' | 'template' | null; cached: boolean }> {
  const res = await apiFetch(
    `${apiBase()}/api/users/${encodeURIComponent(username)}/recap/${year}/banter`,
    { silent: true },
  );
  if (!res.ok) return { text: null, source: null, cached: false };
  return res.json() as Promise<{
    text: string | null;
    source: 'llm' | 'template' | null;
    cached: boolean;
  }>;
}

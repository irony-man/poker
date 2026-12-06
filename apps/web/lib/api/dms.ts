import type { DmConversation, DmMessage } from '@poker/protocol';
import { authedFetch, type AuthOptions } from './client';

export type { DmConversation, DmMessage };

export async function listDmConversations(options: AuthOptions) {
  return authedFetch('/api/dms', options) as Promise<{ conversations: DmConversation[] }>;
}

export async function fetchDmThread(
  peerUserId: string,
  options: AuthOptions & { before?: string; limit?: number },
) {
  const params = new URLSearchParams();
  if (options.before) params.set('before', options.before);
  if (options.limit) params.set('limit', String(options.limit));
  const qs = params.toString();
  return authedFetch(`/api/dms/${encodeURIComponent(peerUserId)}${qs ? `?${qs}` : ''}`, {
    sessionToken: options.sessionToken,
    silent: options.silent,
  }) as Promise<{
    conversation: DmConversation;
    messages: DmMessage[];
    nextBefore: string | null;
  }>;
}

export async function sendDm(peerUserId: string, text: string, options: AuthOptions) {
  return authedFetch(`/api/dms/${encodeURIComponent(peerUserId)}`, {
    ...options,
    method: 'POST',
    body: { text },
  }) as Promise<{ message: DmMessage; conversation: DmConversation }>;
}

export async function markDmRead(peerUserId: string, options: AuthOptions) {
  return authedFetch(`/api/dms/${encodeURIComponent(peerUserId)}/read`, {
    ...options,
    method: 'POST',
  }) as Promise<{ ok: true; conversation: DmConversation }>;
}

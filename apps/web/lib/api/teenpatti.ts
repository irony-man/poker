import type { CreateTeenpattiBody } from '@poker/protocol';
import { apiBase, apiFetch, parseError, sessionHeaders, type AuthOptions, authedFetch } from './client';

export interface CreateTeenpattiResult {
  teenpattiId: string;
  inviteCode: string;
  name: string;
  boot: number;
  maxSeats: number;
}

export interface TeenpattiInviteResult {
  teenpattiId: string;
  inviteCode: string;
  name: string;
  boot: number;
  maxSeats: number;
}

export interface TeenpattiChatLine {
  userId: string;
  name: string;
  text: string;
  at: number;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function pickTeenpattiId(raw: Record<string, unknown>): string {
  const nested = asRecord(raw.teenpatti);
  const id = nested?.teenpattiId ?? nested?.id ?? raw.teenpattiId ?? raw.id;
  return typeof id === 'string' ? id : '';
}

function pickString(raw: Record<string, unknown>, key: string, fallback = ''): string {
  const nested = asRecord(raw.teenpatti);
  const value = nested?.[key] ?? raw[key];
  return typeof value === 'string' ? value : fallback;
}

function pickBoot(raw: Record<string, unknown>): number {
  const nested = asRecord(raw.teenpatti);
  const value = nested?.boot ?? raw.boot;
  return value === 10 || value === 20 || value === 50 || value === 100 ? value : 10;
}

function pickMaxSeats(raw: Record<string, unknown>): number {
  const nested = asRecord(raw.teenpatti);
  const value = nested?.maxSeats ?? raw.maxSeats;
  return typeof value === 'number' && value > 0 ? value : 6;
}

export async function createTeenpatti(input: CreateTeenpattiBody, sessionToken: string) {
  const res = await apiFetch(`${apiBase()}/api/teenpatti`, {
    method: 'POST',
    headers: sessionHeaders(sessionToken),
    body: JSON.stringify(input),
    silent: true,
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Failed to create Teen Patti table'));
  }
  const raw = asRecord(await res.json()) ?? {};
  const teenpattiId = pickTeenpattiId(raw);
  if (!teenpattiId) throw new Error('Failed to create Teen Patti table');
  return {
    teenpattiId,
    inviteCode: pickString(raw, 'inviteCode'),
    name: pickString(raw, 'name', 'Teen Patti'),
    boot: pickBoot(raw),
    maxSeats: pickMaxSeats(raw),
  } satisfies CreateTeenpattiResult;
}

export async function resolveTeenpattiInvite(code: string) {
  const res = await apiFetch(`${apiBase()}/api/teenpatti/invite/${encodeURIComponent(code)}`, { silent: true });
  if (!res.ok) throw new Error(await parseError(res, 'Invite not found'));
  const raw = asRecord(await res.json()) ?? {};
  const teenpattiId = pickTeenpattiId(raw);
  if (!teenpattiId) throw new Error('Invite not found');
  return {
    teenpattiId,
    inviteCode: pickString(raw, 'inviteCode', code),
    name: pickString(raw, 'name', 'Teen Patti'),
    boot: pickBoot(raw),
    maxSeats: pickMaxSeats(raw),
  } satisfies TeenpattiInviteResult;
}

export async function fetchTeenpattiChat(teenpattiId: string, options?: AuthOptions) {
  if (options?.sessionToken) {
    return authedFetch(`/api/teenpatti/${teenpattiId}/chat`, { ...options, silent: true }) as Promise<{
      messages: TeenpattiChatLine[];
    }>;
  }
  const res = await apiFetch(`${apiBase()}/api/teenpatti/${encodeURIComponent(teenpattiId)}/chat`, {
    silent: true,
  });
  if (!res.ok) throw new Error(await parseError(res, 'Failed to load chat'));
  return res.json() as Promise<{ messages: TeenpattiChatLine[] }>;
}

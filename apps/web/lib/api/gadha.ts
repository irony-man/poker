import type { CreateGadhaBody } from '@poker/protocol';
import { apiBase, apiFetch, authedFetch, parseError, sessionHeaders, type AuthOptions } from './client';

export interface CreateGadhaResult {
  gadhaId: string;
  inviteCode: string;
  name: string;
  maxSeats: number;
  botLevel?: string;
  botsAdded?: number;
}

export interface GadhaInviteResult {
  gadhaId: string;
  inviteCode: string;
  name: string;
  maxSeats: number;
}

export interface GadhaChatLine {
  userId: string;
  name: string;
  text: string;
  at: number;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function pickGadhaId(raw: Record<string, unknown>): string {
  const nested = asRecord(raw.gadha);
  const id = nested?.gadhaId ?? nested?.id ?? raw.gadhaId ?? raw.id;
  return typeof id === 'string' ? id : '';
}

function pickString(raw: Record<string, unknown>, key: string, fallback = ''): string {
  const nested = asRecord(raw.gadha);
  const value = nested?.[key] ?? raw[key];
  return typeof value === 'string' ? value : fallback;
}

function pickMaxSeats(raw: Record<string, unknown>): number {
  const nested = asRecord(raw.gadha);
  const value = nested?.maxSeats ?? raw.maxSeats;
  return typeof value === 'number' ? value : 4;
}

export async function createGadha(input: CreateGadhaBody, sessionToken: string) {
  const res = await apiFetch(`${apiBase()}/api/gadha`, {
    method: 'POST',
    headers: sessionHeaders(sessionToken),
    body: JSON.stringify(input),
    silent: true,
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Failed to open Gadha Ladan table'));
  }
  const raw = asRecord(await res.json()) ?? {};
  const gadhaId = pickGadhaId(raw);
  if (!gadhaId) throw new Error('Failed to open Gadha Ladan table');
  return {
    gadhaId,
    inviteCode: pickString(raw, 'inviteCode'),
    name: pickString(raw, 'name', 'Gadha Ladan'),
    maxSeats: pickMaxSeats(raw),
    botLevel: pickString(raw, 'botLevel') || undefined,
    botsAdded: typeof raw.botsAdded === 'number' ? raw.botsAdded : undefined,
  } satisfies CreateGadhaResult;
}

export async function resolveGadhaInvite(code: string) {
  const res = await apiFetch(`${apiBase()}/api/gadha/invite/${encodeURIComponent(code)}`, { silent: true });
  if (!res.ok) throw new Error('Invite not found');
  const raw = asRecord(await res.json()) ?? {};
  const gadhaId = pickGadhaId(raw);
  if (!gadhaId) throw new Error('Invite not found');
  return {
    gadhaId,
    inviteCode: pickString(raw, 'inviteCode', code),
    name: pickString(raw, 'name', 'Gadha Ladan'),
    maxSeats: pickMaxSeats(raw),
  } satisfies GadhaInviteResult;
}

export async function fetchGadhaChat(gadhaId: string, options?: AuthOptions) {
  if (options?.sessionToken) {
    return authedFetch(`/api/gadha/${encodeURIComponent(gadhaId)}/chat`, {
      ...options,
      silent: true,
    }) as Promise<{ messages: GadhaChatLine[] }>;
  }
  const res = await apiFetch(`${apiBase()}/api/gadha/${encodeURIComponent(gadhaId)}/chat`, {
    silent: true,
  });
  if (!res.ok) throw new Error(await parseError(res, 'Failed to load chat'));
  return res.json() as Promise<{ messages: GadhaChatLine[] }>;
}

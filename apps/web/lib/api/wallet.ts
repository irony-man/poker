import type { WalletCurrency, WalletTrailPage } from '@poker/protocol';
import { authedFetch } from './client';

export type GiftWhuffiesResult = {
  ok: true;
  amount: number;
  balance: number;
  recipientBalance: number;
  username: string;
};

export type WalletTrailQuery = {
  currency: WalletCurrency;
  before?: string | null;
  limit?: number;
};

export function walletTrailQueryString(q: WalletTrailQuery): string {
  const params = new URLSearchParams({ currency: q.currency });
  if (q.before) params.set('before', q.before);
  if (q.limit) params.set('limit', String(q.limit));
  return params.toString();
}

export async function fetchWalletTrail(
  sessionToken: string,
  q: WalletTrailQuery,
  opts: { silent?: boolean } = {},
): Promise<WalletTrailPage> {
  return authedFetch(`/api/me/wallet/trail?${walletTrailQueryString(q)}`, {
    sessionToken,
    silent: opts.silent,
  }) as Promise<WalletTrailPage>;
}

export async function giftWhuffies(
  username: string,
  amount: number,
  sessionToken: string,
  opts: { silent?: boolean } = {},
): Promise<GiftWhuffiesResult> {
  return authedFetch(`/api/users/${encodeURIComponent(username)}/gift-whuffies`, {
    sessionToken,
    method: 'POST',
    body: { amount },
    silent: opts.silent,
  }) as Promise<GiftWhuffiesResult>;
}

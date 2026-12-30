'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/components/ui';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { imageAssetUrl } from '@/lib/assets';

const ANALYSIS_PATH_RE = /(\/analysis\/([A-Za-z0-9_-]+)(?:\?[^\s]*)?)/i;

/** Detect a shared analysis hand URL inside a DM. */
export function parseSharedHandLink(text: string): {
  href: string;
  tableId: string;
  label: string;
} | null {
  const match = text.match(ANALYSIS_PATH_RE);
  if (!match?.[1] || !match[2]) return null;
  const href = match[1];
  const qs = href.includes('?') ? href.slice(href.indexOf('?') + 1) : '';
  const hand = new URLSearchParams(qs).get('hand');
  const label = hand ? `Hand #${hand.slice(-4)}` : 'Shared hand';
  return { href, tableId: match[2], label };
}

/** Cream shared-hand card matching the redesign Messages mock. */
export function SharedHandCard({
  href,
  label,
  mine = false,
}: {
  href: string;
  label: string;
  mine?: boolean;
}) {
  return (
    <div
      className={`flex w-full max-w-[22rem] items-center gap-3 overflow-hidden rounded-[18px] border-2 border-line bg-white p-3 shadow-soft ${
        mine ? 'rounded-br-md' : 'rounded-bl-md'
      }`}
    >
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-line bg-[rgb(var(--lobby-card))]">
        <Image
          src={imageAssetUrl('chips-stack.webp')}
          alt=""
          width={40}
          height={40}
          className="h-10 w-10 object-contain"
        />
      </span>
      <div className="min-w-0 flex-1">
        <span className="inline-flex rounded-md border border-line bg-brass/25 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brass-dim">
          Shared hand
        </span>
        <p className="mt-1 truncate font-display text-[15px] font-bold leading-snug text-primary">
          {label}
        </p>
        <p className="text-xs text-muted">Street-by-street replay</p>
        <Link
          href={href}
          className="mt-0.5 inline-flex text-[13px] font-semibold text-sidebar underline-offset-2 hover:underline"
        >
          Replay hand →
        </Link>
      </div>
    </div>
  );
}

/** Purple table-invite card with gold Join. */
export function TableInviteCard({
  title,
  meta,
  ageLabel,
  joining,
  onJoin,
  avatars,
}: {
  title: string;
  meta: string;
  ageLabel?: string;
  joining?: boolean;
  onJoin: () => void;
  avatars?: Array<{
    userId: string;
    avatarId?: number | null;
    avatarUrl?: string | null;
    name?: string;
  }>;
}) {
  return (
    <div className="w-full max-w-[22rem] overflow-hidden rounded-[22px] border-2 border-line shadow-soft">
      <div className="flex h-24 items-end justify-center bg-[rgb(var(--lobby-card))] px-4 pt-3">
        <Image
          src={imageAssetUrl('chips-stack.webp')}
          alt=""
          width={120}
          height={72}
          className="h-16 w-28 object-contain"
        />
      </div>
      <div className="flex items-center gap-3 border-t-2 border-line bg-chrome px-4 py-3.5 text-on-chrome">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-brass">
            Table invite{ageLabel ? ` · ${ageLabel}` : ''}
          </p>
          <p className="mt-0.5 font-display text-lg font-bold leading-snug text-white">{title}</p>
          <p className="mt-0.5 text-[13px] text-on-chrome/70">{meta}</p>
          {avatars && avatars.length > 0 ? (
            <span className="mt-2 flex -space-x-2">
              {avatars.slice(0, 3).map((a) => (
                <PlayerAvatar
                  key={a.userId}
                  userId={a.userId}
                  avatarId={a.avatarId ?? 0}
                  avatarUrl={a.avatarUrl}
                  size={24}
                  title={a.name ?? 'Player'}
                  className="ring-2 ring-chrome"
                />
              ))}
            </span>
          ) : null}
        </div>
        <Button
          type="button"
          variant="gold"
          disabled={joining}
          onClick={onJoin}
          className="h-11 shrink-0 px-4"
        >
          {joining ? '…' : 'Join'}
        </Button>
      </div>
    </div>
  );
}

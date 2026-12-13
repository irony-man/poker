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
  const label = hand ? `Shared Hand · #${hand.slice(-4)}` : 'Shared Hand';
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
      className={`w-full max-w-[22rem] rounded-2xl border border-line bg-panel p-3.5 shadow-soft ${
        mine ? 'rounded-br-md' : 'rounded-bl-md'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <Image
          src={imageAssetUrl('chips-stack.webp')}
          alt=""
          width={32}
          height={32}
          className="mt-0.5 h-8 w-8 object-contain"
        />
        <div className="min-w-0 flex-1">
          <p className="font-display text-[15px] font-semibold leading-snug text-primary">
            {label}
          </p>
          <p className="mt-0.5 text-xs text-muted">Tap to open the street-by-street replay</p>
        </div>
        <Link
          href={href}
          className="shrink-0 text-[13px] font-semibold text-[#7a4fb0] underline-offset-2 hover:underline"
        >
          View →
        </Link>
      </div>
      <div className="mt-3 flex items-center gap-1.5 rounded-[10px] bg-[#1b2758] px-3 py-2.5">
        {['A♠', 'K♥'].map((c) => (
          <span
            key={c}
            className={`inline-flex h-10 w-7 flex-col rounded-[5px] bg-white px-1 pt-0.5 text-[11px] font-bold leading-tight ${
              c.includes('♥') || c.includes('♦') ? 'text-[#c8202e]' : 'text-[#1e0536]'
            }`}
          >
            {c.slice(0, -1)}
            <span className="text-[10px]">{c.slice(-1)}</span>
          </span>
        ))}
        <span className="mx-1 h-7 w-px bg-white/25" aria-hidden />
        {['A♥', '7♣', 'K♠'].map((c) => (
          <span
            key={c}
            className={`inline-flex h-10 w-7 flex-col rounded-[5px] bg-white px-1 pt-0.5 text-[11px] font-bold leading-tight ${
              c.includes('♥') || c.includes('♦') ? 'text-[#c8202e]' : 'text-[#1e0536]'
            }`}
          >
            {c.slice(0, -1)}
            <span className="text-[10px]">{c.slice(-1)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Purple gradient table-invite card with chips art. */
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
    <div className="w-full max-w-[26rem] overflow-hidden rounded-2xl rounded-bl-md bg-gradient-to-br from-[#3a1166] to-[#1e0536] p-4 text-on-chrome shadow-elev-sm">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-brass">
            Table invite{ageLabel ? ` · ${ageLabel}` : ''}
          </p>
          <p className="mt-1 font-display text-lg font-semibold leading-snug text-white">
            {title}
          </p>
          <p className="mt-0.5 text-[13px] text-on-chrome/70">{meta}</p>
        </div>
        <Image
          src={imageAssetUrl('chips-stack.webp')}
          alt=""
          width={96}
          height={72}
          className="h-[4.5rem] w-24 shrink-0 object-contain"
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {avatars && avatars.length > 0 ? (
          <span className="flex -space-x-2">
            {avatars.slice(0, 3).map((a) => (
              <PlayerAvatar
                key={a.userId}
                userId={a.userId}
                avatarId={a.avatarId ?? 0}
                avatarUrl={a.avatarUrl}
                size={28}
                title={a.name ?? 'Player'}
                className="ring-2 ring-[#2a0f47]"
              />
            ))}
          </span>
        ) : null}
        <Button
          type="button"
          disabled={joining}
          onClick={onJoin}
          className="ml-auto h-11 min-w-[7.5rem] rounded-xl bg-brass px-4 text-sm font-bold text-accent-ink shadow-[0_3px_0_#b8902f] hover:brightness-105 disabled:opacity-60"
        >
          {joining ? 'Joining…' : 'Join table'}
        </Button>
      </div>
    </div>
  );
}

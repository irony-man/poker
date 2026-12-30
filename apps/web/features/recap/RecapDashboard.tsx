'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import type { RecapYearPayload } from '@poker/protocol';
import { exitMobileFullscreen, isMobilePlayViewport } from '@/lib/mobileFullscreen';
import { canNativeShareFiles, copyLink, shareFile, shareOrCopy } from '@/lib/share';
import { toast } from '@/lib/toast';
import { formatWinRate, recapShareUrl } from './recapFormat';
import { recapShareImageFile } from './recapShareImage';

function StatTile({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-4">
      <p className="font-heading text-2xl font-bold tracking-tight text-brass sm:text-[28px]">{value}</p>
      <p className="mt-1 text-sm text-[#E6D9D7]/70">{label}</p>
    </div>
  );
}

export function RecapDashboard({
  data,
  isOwner,
  backHref,
  onOpenStory,
  banter = null,
}: {
  data: RecapYearPayload;
  isOwner: boolean;
  backHref: string;
  onOpenStory?: () => void;
  banter?: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [mobileShare, setMobileShare] = useState(false);
  const shareUrl = recapShareUrl(data.username, data.year);
  const shareText = banter?.trim()
    ? `${data.name}'s ${data.year} on POKR — ${banter.trim()}`
    : `${data.name}'s ${data.year} on POKR`;

  useEffect(() => {
    setMobileShare(isMobilePlayViewport());
  }, []);

  const goBack = useCallback(() => {
    exitMobileFullscreen();
    router.push(backHref);
  }, [backHref, router]);

  async function share() {
    if (busy) return;
    setBusy(true);
    try {
      const payload = { title: 'POKR Recap', text: shareText, url: shareUrl };
      if (!isMobilePlayViewport()) {
        const result = await copyLink(payload);
        if (result === 'copied') toast.success('Link copied');
        else toast.error('Could not copy — select the URL from the address bar');
        return;
      }
      if (canNativeShareFiles()) {
        try {
          const file = await recapShareImageFile(data, { banter });
          if (canNativeShareFiles([file])) {
            const fileResult = await shareFile({
              file,
              title: payload.title,
              text: payload.text,
              url: payload.url,
            });
            if (fileResult === 'shared' || fileResult === 'cancelled') return;
          }
        } catch {
          /* image share unavailable — fall through to link share */
        }
      }
      const result = await shareOrCopy(payload);
      if (result === 'copied') toast.success('Link copied');
      if (result === 'failed') toast.error('Could not share — copy the URL from the address bar');
    } catch {
      toast.error('Could not share Recap');
    } finally {
      setBusy(false);
    }
  }

  const rivalLabel = data.rival ? `hands w/ ${data.rival.name}` : 'hands with a rival';
  const rivalValue = data.rival ? data.rival.hands.toLocaleString() : '—';
  const favourite = data.favouriteTable?.trim() ? data.favouriteTable : '—';
  const title = data.title?.trim() ? data.title : null;
  const potNote = data.biggestPotTableName ? `biggest pot · #${data.biggestPotTableName}` : 'biggest pot';

  return (
    <div className="relative flex min-h-full flex-1 flex-col overflow-hidden bg-gradient-to-br from-[#1E0536] via-[#2B0B4A] to-[#170329] text-[#E6D9D7]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 80% 50% at 50% 18%, rgba(232,193,90,0.16), transparent 55%), radial-gradient(ellipse 50% 40% at 90% 80%, rgba(123,79,214,0.28), transparent 50%)',
        }}
      />

      <header className="relative z-10 flex items-center justify-between px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))] md:hidden">
        <Button
          type="button"
          variant="iconOnChrome"
          aria-label="Back"
          onClick={goBack}
        >
          <ShellIcon name="chevron-left" size={22} />
        </Button>
        <Button type="button" variant="gold" disabled={busy} onClick={() => void share()} className="min-h-10 px-4">
          {busy ? (mobileShare ? 'Sharing…' : 'Copying…') : 'Share'}
        </Button>
      </header>

      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 md:px-8 md:pt-10">
        <div className="text-center">
          <span className="inline-flex rounded-full bg-brass/90 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#1E0536]">
            POKR Recap
          </span>
          <h1 className="mt-3 font-heading text-[56px] font-bold leading-none tracking-tight text-white md:text-[72px]">
            {data.year}
          </h1>
          <p className="mt-2 text-sm text-[#E6D9D7]/80 md:text-base">
            {data.name}&apos;s year at the table
          </p>
        </div>

        <div className="relative mx-auto mt-6 flex w-full max-w-xl items-end justify-center gap-3 md:mt-8">
          <div className="hidden w-28 shrink-0 md:block" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/art/art-history.webp" alt="" className="w-full object-contain opacity-90" />
          </div>
          <div className="flex flex-col items-center">
            <PlayerAvatar
              avatarId={data.avatarId}
              avatarUrl={data.avatarUrl}
              size={112}
              className="ring-4 ring-brass/70 shadow-[0_0_40px_rgba(232,193,90,0.45)]"
              title={data.name}
            />
            {title ? (
              <span className="mt-4 inline-flex rounded-full bg-brass px-3 py-1 text-sm font-bold text-[#1E0536]">
                {title}
              </span>
            ) : null}
          </div>
          <div className="hidden w-24 shrink-0 md:block" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/art/art-trophy.webp" alt="" className="w-full object-contain" />
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
          <StatTile value={data.hands.toLocaleString()} label="hands played" />
          <StatTile value={formatWinRate(data.winRate)} label="win rate" />
          <StatTile
            value={data.biggestPot > 0 ? data.biggestPot.toLocaleString() : '—'}
            label={data.biggestPot > 0 ? potNote : 'biggest pot'}
          />
          <StatTile value={rivalValue} label={rivalLabel} />
          <StatTile value={String(data.trophyCount ?? 0)} label="trophies" />
          <StatTile value={favourite} label="favourite table" />
        </div>

        <div className="mt-8 hidden items-center justify-center gap-3 md:flex">
          <Button type="button" variant="gold" disabled={busy} onClick={() => void share()} className="min-h-12 px-6">
            {busy ? 'Copying…' : 'Share my recap'}
          </Button>
          <Button
            type="button"
            variant="chrome"
            onClick={goBack}
            className="min-h-12"
          >
            Back to profile
          </Button>
        </div>

        <div className="mt-8 md:hidden">
          <Button
            type="button"
            variant="chrome"
            onClick={goBack}
            className="min-h-12 w-full"
          >
            Back to profile
          </Button>
        </div>

        {onOpenStory ? (
          <Button
            type="button"
            variant="textBrass"
            onClick={onOpenStory}
            className="mx-auto mt-5 text-xs"
          >
            Open year story
          </Button>
        ) : null}
      </div>
    </div>
  );
}

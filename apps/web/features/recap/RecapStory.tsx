'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import type { RecapYearPayload } from '@poker/protocol';
import { cn } from '@/lib/cn';
import { exitMobileFullscreen, isMobilePlayViewport } from '@/lib/mobileFullscreen';
import { canNativeShareFiles, copyLink, shareFile, shareOrCopy } from '@/lib/share';
import { toast } from '@/lib/toast';
import {
  RECAP_MIN_HANDS,
  buildRecapSlides,
  recapShareUrl,
  type RecapSlide,
  type RecapStatRow,
} from './recapFormat';
import {
  downloadBlob,
  recapShareImageFile,
  recapShareImageFilename,
} from './recapShareImage';

const SLIDE_BG: Record<RecapSlide['id'], string> = {
  intro: 'from-[#1E0536] via-[#3D1766] to-[#5C1A6E]',
  volume: 'from-[#170329] via-[#2B0B4A] to-[#1E0536]',
  results: 'from-[#1E0536] via-[#22063D] to-[#0F3D2A]',
  pot: 'from-[#2B0B4A] via-[#4A2A0A] to-[#1E0536]',
  hand: 'from-[#1E0536] via-[#3A0D5C] to-[#4A1A3A]',
  mix: 'from-[#170329] via-[#1E0536] to-[#2B0B4A]',
  rival: 'from-[#2B0B4A] via-[#1E0536] to-[#3D1766]',
  stats: 'from-[#170329] via-[#2B0B4A] to-[#1E0536]',
  banter: 'from-[#2B0B4A] via-[#3D1766] to-[#1E0536]',
  closer: 'from-[#1E0536] via-[#3D1766] to-[#5C1A6E]',
};

function StatsGrid({
  rows,
  reduceMotion,
}: {
  rows: RecapStatRow[];
  reduceMotion: boolean | null;
}) {
  const oddTail = rows.length % 2 === 1;
  return (
    <motion.ul
      initial={reduceMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.08, duration: 0.4 }}
      className="mt-6 grid w-full max-w-2xl grid-cols-2 gap-3 sm:gap-4"
    >
      {rows.map((row, i) => {
        const spanFull = oddTail && i === rows.length - 1;
        return (
          <motion.li
            key={row.label}
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 + i * 0.04, duration: 0.3 }}
            className={cn(
              'rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3 sm:px-4 sm:py-3.5',
              spanFull && 'col-span-2 sm:flex sm:items-baseline sm:justify-between sm:gap-4',
            )}
          >
            <p className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-[#E6D9D7]/55 sm:text-xs">
              {row.label}
            </p>
            <p
              className={cn(
                'mt-1.5 font-display text-base font-bold leading-snug text-[#E6D9D7] sm:text-lg',
                spanFull && 'sm:mt-0',
              )}
            >
              {row.value}
            </p>
          </motion.li>
        );
      })}
    </motion.ul>
  );
}

function CountUp({ value, className }: { value: string; className?: string }) {
  return (
    <motion.p
      key={value}
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {value}
    </motion.p>
  );
}

export function RecapEmpty({
  year,
  hands,
  isOwner,
}: {
  year: number;
  hands: number;
  isOwner: boolean;
}) {
  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-gradient-to-br from-[#1E0536] via-[#2B0B4A] to-[#170329] text-[#E6D9D7]">
      {/* Decorative art — keeps Recap aligned with v3 artwork-led pages when empty. */}
      <div className="pointer-events-none absolute inset-y-0 right-0 w-[55%] opacity-40 max-md:inset-x-0 max-md:top-0 max-md:h-[40%] max-md:w-full" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/art-trophy.webp" alt="" className="h-full w-full object-contain object-bottom-right p-6" />
      </div>
      <div className="relative z-[1] flex flex-1 flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-xs font-bold uppercase tracking-[0.28em] text-brass">
          POKR Recap
        </p>
        <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          Not enough hands in {year}
        </h1>
        <p className="mt-3 max-w-md text-sm text-[#E6D9D7]/opacity-80">
          {hands === 0
            ? `Play at least ${RECAP_MIN_HANDS} hands this year to unlock your story.`
            : `${hands} so far — need ${RECAP_MIN_HANDS} to unlock Recap.`}
        </p>
        {isOwner ? (
          <Button href="/play" className="mt-8" variant="gold">
            Host a table
          </Button>
        ) : (
          <Button href="/" className="mt-8" variant="ghost">
            Back to POKR
          </Button>
        )}
      </div>
    </div>
  );
}

export function RecapStory({
  data,
  isOwner,
  onCloseHref = '/analysis',
  banter = null,
  banterLoading = false,
  regenerating = false,
  onRegenerate,
}: {
  data: RecapYearPayload;
  isOwner: boolean;
  onCloseHref?: string;
  /** LLM / template roast of the year. */
  banter?: string | null;
  banterLoading?: boolean;
  regenerating?: boolean;
  /** Owner-only: refresh year stats and rewrite the summary roast. */
  onRegenerate?: () => void | Promise<void>;
}) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const slides = useMemo(() => buildRecapSlides(data, banter), [data, banter]);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState<'share' | 'save' | null>(null);
  const [mobileShare, setMobileShare] = useState(false);
  const slide = slides[Math.min(index, slides.length - 1)]!;
  const controlsBusy = busy !== null || regenerating || banterLoading;

  const closeRecap = useCallback(() => {
    exitMobileFullscreen();
    router.push(onCloseHref);
  }, [onCloseHref, router]);
  const shareUrl = recapShareUrl(data.username, data.year);
  const shareText = banter?.trim()
    ? `${data.name}'s ${data.year} on POKR — ${banter.trim()}`
    : `${data.name}'s ${data.year} on POKR`;

  useEffect(() => {
    setMobileShare(isMobilePlayViewport());
  }, []);

  useEffect(() => {
    setIndex((i) => Math.min(i, slides.length - 1));
  }, [slides.length]);

  const go = useCallback(
    (delta: number) => {
      setIndex((i) => Math.min(slides.length - 1, Math.max(0, i + delta)));
    },
    [slides.length],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight' || event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        go(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        go(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  async function buildImageFile(forSlide: RecapSlide = slide) {
    return recapShareImageFile(data, { banter, slide: forSlide });
  }

  async function saveImage() {
    if (busy) return;
    setBusy('save');
    try {
      const file = await buildImageFile(slide);
      downloadBlob(
        file,
        file.name || recapShareImageFilename(data.username, data.year, slide.id),
      );
      toast.success('Image saved');
    } catch {
      toast.error('Could not save image');
    } finally {
      setBusy(null);
    }
  }

  async function share() {
    if (busy) return;
    setBusy('share');
    try {
      const payload = { title: 'POKR Recap', text: shareText, url: shareUrl };

      // Desktop: copy the public Recap link only.
      if (!isMobilePlayViewport()) {
        const result = await copyLink(payload);
        if (result === 'copied') toast.success('Link copied');
        else toast.error('Could not copy — select the URL from the address bar');
        return;
      }

      // Mobile: open the native share sheet (image when supported, else link).
      if (canNativeShareFiles()) {
        try {
          const file = await buildImageFile(slide);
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
      setBusy(null);
    }
  }

  return (
    <div
      className={cn(
        'relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-gradient-to-br text-[#E6D9D7]',
        SLIDE_BG[slide.id],
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 80% 50% at 20% 10%, rgba(232,193,90,0.18), transparent 55%), radial-gradient(ellipse 60% 40% at 90% 80%, rgba(123,79,214,0.35), transparent 50%)',
        }}
      />

      <header className="relative z-10 flex items-center justify-between gap-3 px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
        <div className="flex flex-1 gap-1.5">
          {slides.map((s, i) => (
            <Button variant="unstyled"
              key={s.id}
              type="button"
              aria-label={`Slide ${i + 1}`}
              onClick={() => setIndex(i)}
              className="h-1 flex-1 overflow-hidden rounded-full bg-white/20"
            >
              <span
                className={cn(
                  'block h-full rounded-full bg-[#E8C15A] transition-all',
                  i < index ? 'w-full' : i === index ? 'w-full' : 'w-0',
                  i === index && !reduceMotion && 'animate-pulse',
                )}
              />
            </Button>
          ))}
        </div>
        <Button variant="unstyled"
          type="button"
          aria-label="Close Recap"
          title="Close"
          onClick={closeRecap}
          className="ml-3 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#E6D9D7]/80 hover:bg-white/10 hover:text-[#E6D9D7]"
        >
          <ShellIcon name="close" size={18} />
        </Button>
      </header>

      <Button variant="unstyled"
        type="button"
        className="relative z-10 flex min-h-0 flex-1 flex-col px-6 pb-28 pt-6 text-left sm:px-10"
        onClick={(event) => {
          const x = event.clientX;
          const mid = window.innerWidth / 2;
          go(x < mid ? -1 : 1);
        }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={slide.id}
            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -16 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-1 flex-col justify-center"
          >
            {slide.id === 'intro' || slide.id === 'closer' ? (
              <div className="mb-8 flex items-center gap-4">
                <PlayerAvatar
                  avatarId={data.avatarId}
                  avatarUrl={data.avatarUrl}
                  size={72}
                  className="ring-2 ring-[#E8C15A]/40"
                />
                <div>
                  <p className="font-display text-xs font-bold uppercase tracking-[0.24em] text-[#E8C15A]">
                    {slide.eyebrow}
                  </p>
                  <p className="mt-1 font-display text-lg font-semibold text-[#E6D9D7]/90">
                    @{data.username}
                  </p>
                </div>
              </div>
            ) : (
              <p className="font-display text-xs font-bold uppercase tracking-[0.24em] text-[#E8C15A]">
                {slide.eyebrow}
              </p>
            )}

            {slide.id === 'stats' && slide.stats ? (
              <>
                <CountUp
                  value={slide.headline}
                  className="mt-4 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl"
                />
                <p className="mt-2 text-sm text-[#E6D9D7]/70 sm:text-base">{slide.detail}</p>
                <StatsGrid rows={slide.stats} reduceMotion={reduceMotion} />
              </>
            ) : slide.id === 'banter' ? (
              <>
                <p className="mt-4 font-display text-sm font-bold uppercase tracking-[0.2em] text-[#E8C15A]">
                  {slide.headline}
                </p>
                <motion.p
                  initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1, duration: 0.45 }}
                  className="mt-5 max-w-xl font-display text-2xl font-semibold leading-snug tracking-tight text-[#E6D9D7] sm:text-3xl"
                >
                  {regenerating ? 'Rewriting your roast…' : slide.detail}
                </motion.p>
              </>
            ) : (
              <>
                <CountUp
                  value={slide.headline}
                  className="mt-4 font-display text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl md:text-7xl"
                />
                {slide.accent ? (
                  <p className="mt-2 font-display text-sm font-semibold uppercase tracking-[0.18em] text-[#E6D9D7]/55">
                    {slide.accent}
                  </p>
                ) : null}
                <motion.p
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.15, duration: 0.4 }}
                  className="mt-5 max-w-lg text-base text-[#E6D9D7]/80 sm:text-lg"
                >
                  {slide.id === 'closer' && (banterLoading || regenerating) && !banter
                    ? 'Writing your roast…'
                    : slide.id === 'closer' && regenerating
                      ? 'Rewriting your roast…'
                      : slide.detail}
                </motion.p>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </Button>

      <footer className="relative z-10 flex items-center justify-between gap-3 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 sm:px-6">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={index === 0 || controlsBusy}
          aria-label="Previous slide"
          title="Back"
          onClick={() => go(-1)}
          className="!border-white/20 !bg-transparent !text-[#E6D9D7] hover:!border-white/40 hover:!bg-white/15 hover:!text-[#E6D9D7]"
        >
          <ShellIcon name="chevron-left" size={20} />
        </Button>
        <div className="flex items-center gap-2">
          {isOwner && onRegenerate ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={controlsBusy}
              aria-label={regenerating ? 'Regenerating summary' : 'Regenerate summary'}
              title="Regenerate summary"
              onClick={() => void onRegenerate()}
              className="!border-white/20 !bg-transparent !text-[#E6D9D7] hover:!border-white/40 hover:!bg-white/15 hover:!text-[#E6D9D7]"
            >
              <ShellIcon
                name="refresh"
                size={18}
                className={regenerating && !reduceMotion ? 'animate-spin' : undefined}
              />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={controlsBusy}
            aria-label={busy === 'save' ? 'Saving image' : 'Save slide as image'}
            title="Save image"
            onClick={() => void saveImage()}
            className="!border-white/20 !bg-transparent !text-[#E6D9D7] hover:!border-white/40 hover:!bg-white/15 hover:!text-[#E6D9D7]"
          >
            <ShellIcon name="download" size={18} />
          </Button>
          {slide.id === 'closer' || index === slides.length - 1 ? (
            <Button
              type="button"
              variant="primary"
              size="icon"
              disabled={controlsBusy}
              aria-label={
                busy === 'share'
                  ? mobileShare
                    ? 'Sharing'
                    : 'Copying link'
                  : mobileShare
                    ? 'Share Recap'
                    : 'Copy Recap link'
              }
              title={mobileShare ? 'Share' : 'Copy link'}
              onClick={() => void share()}
            >
              <ShellIcon name={mobileShare ? 'share' : 'link'} size={18} />
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="icon"
              disabled={controlsBusy}
              aria-label="Next slide"
              title="Next"
              onClick={() => go(1)}
            >
              <ShellIcon name="chevron-right" size={20} />
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

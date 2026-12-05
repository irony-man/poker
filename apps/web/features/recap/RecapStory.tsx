'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import type { RecapYearPayload } from '@poker/protocol';
import { cn } from '@/lib/cn';
import { canNativeShare, shareOrCopy } from '@/lib/share';
import { toast } from '@/lib/toast';
import {
  RECAP_MIN_HANDS,
  buildRecapSlides,
  recapShareUrl,
  type RecapSlide,
  type RecapStatRow,
} from './recapFormat';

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
  return (
    <motion.ul
      initial={reduceMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.08, duration: 0.4 }}
      className="mt-6 grid w-full max-w-xl grid-cols-2 gap-3 sm:gap-4"
    >
      {rows.map((row, i) => (
        <motion.li
          key={row.label}
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 + i * 0.04, duration: 0.3 }}
          className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3 sm:px-4 sm:py-3.5"
        >
          <p className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-[#E6D9D7]/55 sm:text-xs">
            {row.label}
          </p>
          <p className="mt-1.5 font-display text-base font-bold leading-snug text-[#E6D9D7] sm:text-lg">
            {row.value}
          </p>
        </motion.li>
      ))}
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
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-gradient-to-br from-[#1E0536] via-[#2B0B4A] to-[#170329] px-6 text-center text-[#E6D9D7]">
      <p className="font-display text-xs font-bold uppercase tracking-[0.28em] opacity-80">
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
        <Button href="/play" className="mt-8" variant="primary">
          Host a table
        </Button>
      ) : (
        <Button href="/" className="mt-8" variant="ghost">
          Back to POKR
        </Button>
      )}
    </div>
  );
}

export function RecapStory({
  data,
  isOwner,
  onCloseHref = '/analysis',
  banter = null,
  banterLoading = false,
}: {
  data: RecapYearPayload;
  isOwner: boolean;
  onCloseHref?: string;
  /** LLM / template roast of the year. */
  banter?: string | null;
  banterLoading?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const slides = useMemo(() => buildRecapSlides(data, banter), [data, banter]);
  const [index, setIndex] = useState(0);
  const [nativeShare, setNativeShare] = useState(false);
  const slide = slides[Math.min(index, slides.length - 1)]!;
  const shareUrl = recapShareUrl(data.username, data.year);

  useEffect(() => {
    setNativeShare(canNativeShare());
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

  async function share() {
    const text = banter?.trim()
      ? `${data.name}'s ${data.year} on POKR — ${banter.trim()}`
      : `${data.name}'s ${data.year} on POKR`;
    const result = await shareOrCopy({ title: 'POKR Recap', text, url: shareUrl });
    if (result === 'copied') toast.success('Link copied');
    if (result === 'failed') toast.error('Could not share — copy the URL from the address bar');
  }

  return (
    <div
      className={cn(
        'relative flex min-h-[100dvh] flex-col overflow-hidden bg-gradient-to-br text-[#E6D9D7]',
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
            <button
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
            </button>
          ))}
        </div>
        <Link
          href={onCloseHref}
          className="ml-3 shrink-0 rounded-full px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider text-[#E6D9D7]/80 hover:bg-white/10"
        >
          Close
        </Link>
      </header>

      <button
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
                  {slide.detail}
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
                  {slide.id === 'closer' && banterLoading && !banter
                    ? 'Writing your roast…'
                    : slide.detail}
                </motion.p>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </button>

      <footer className="relative z-10 flex items-center justify-between gap-3 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 sm:px-6">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={index === 0}
          onClick={() => go(-1)}
          className="!border-white/20 !bg-transparent !text-[#E6D9D7] hover:!border-white/40 hover:!bg-white/15 hover:!text-[#E6D9D7]"
        >
          Back
        </Button>
        {slide.id === 'closer' || index === slides.length - 1 ? (
          <Button type="button" variant="primary" size="sm" onClick={() => void share()}>
            {nativeShare ? 'Share' : 'Copy link'}
          </Button>
        ) : (
          <Button type="button" variant="primary" size="sm" onClick={() => go(1)}>
            Next
          </Button>
        )}
      </footer>
    </div>
  );
}

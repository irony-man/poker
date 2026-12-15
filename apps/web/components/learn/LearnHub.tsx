'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { ArtHero, ArtHeroEyebrow } from '@/components/ArtHero';
import { PlayingCard } from '@/components/PlayingCard';
import { ShellIcon } from '@/components/ShellIcon';
import { LearnFrame } from '@/components/learn/LearnFrame';
import { useLearn } from '@/components/learn/LearnProgress';
import { buttonClass } from '@/components/ui/Button';
import { authHref } from '@/lib/authRedirect';
import { LEARN_MODULES, type ModuleId } from '@/lib/learn/catalog';
import { cn } from '@/lib/cn';
import { useLobbySession } from '@/lib/useLobbySession';

function doneCount(modules: Record<ModuleId, { status: string }>): number {
  return LEARN_MODULES.filter((mod) => modules[mod.id].status === 'done').length;
}

export function LearnHub() {
  const { signedIn } = useLobbySession();
  const { state } = useLearn();
  const finished = doneCount(state.modules);
  const minutesLeft = LEARN_MODULES.filter((mod) => state.modules[mod.id].status !== 'done').reduce(
    (sum, mod) => sum + mod.minutes,
    0,
  );
  const next = useMemo(() => {
    return (
      LEARN_MODULES.find((mod) => {
        if (mod.id === 'practice' && !state.quizFinished) return false;
        return state.modules[mod.id].status !== 'done';
      }) ?? LEARN_MODULES[0]
    );
  }, [state]);
  const started = finished > 0 || LEARN_MODULES.some((mod) => state.modules[mod.id].status === 'progress');
  const primaryLabel = started ? `Continue: ${next.title}` : 'Start with hand rankings';

  return (
    <LearnFrame
      title=""
      subtitle=""
      headerAction={
        <Link href="/learn/rankings" className={buttonClass('ghost', 'sm')}>
          <ShellIcon name="cards" size={16} />
          Hand rankings
        </Link>
      }
    >
      <ArtHero
        art="/art/art-learn.webp"
        tone="blush"
        height={320}
        className="lobby-art-bleed mb-4"
        artAlt="Meera teaching poker basics"
      >
        <ArtHeroEyebrow>Learn poker</ArtHeroEyebrow>
        <h2 className="mt-2 font-heading text-[32px] font-bold tracking-tight text-primary md:text-[40px]">
          Learn poker in about 10 minutes.
        </h2>
        <p className="mt-2 max-w-md text-sm text-caption sm:text-base">
          Six short modules, a quiz and one coached practice hand. Play money only.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Link href={next.href} className={buttonClass('gold', 'md', 'min-h-11 px-5')}>
            <ShellIcon name="play" size={16} />
            {primaryLabel}
          </Link>
          {signedIn ? (
            <Link href="/learn/quiz?q=1" className={buttonClass('ghost', 'md', 'min-h-11 px-5')}>
              <ShellIcon name="help" size={16} />
              Take the quiz
            </Link>
          ) : (
            <Link href={authHref('sign-in', '/learn')} className={buttonClass('ghost', 'md', 'min-h-11 px-5')}>
              <ShellIcon name="login" size={16} />
              Sign in
            </Link>
          )}
        </div>
        <div className="mt-4 max-w-sm rounded-xl border border-line bg-panel/90 p-3">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-brass-dim">
            <span>{signedIn ? 'Your progress' : 'Progress'}</span>
            <span>
              {finished} / {LEARN_MODULES.length}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
            <div
              className="h-full rounded-full bg-brass motion-safe:transition-[width] motion-safe:duration-500"
              style={{ width: `${Math.round((finished / LEARN_MODULES.length) * 100)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-caption">
            {finished === 0
              ? 'Start any module to track progress.'
              : `About ${minutesLeft} min left`}
          </p>
        </div>
      </ArtHero>

      <div className="flex flex-col gap-4">

        {!signedIn ? (
          <div className="flex flex-col gap-3 rounded-xl border border-brass/50 bg-brass/15 p-4 sm:flex-row sm:items-center">
            <ShellIcon name="sparkles" className="shrink-0 text-chrome" />
            <p className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">You can learn without an account.</span>{' '}
              <span className="text-muted">
                Signing in does not store this lesson yet, and it does not earn a profile badge.
              </span>
            </p>
            <div className="flex gap-2">
              <Link href={authHref('sign-up', '/learn')} className={buttonClass('primary', 'sm')}>
                Create free account
              </Link>
              <Link href={authHref('sign-in', '/learn')} className={buttonClass('ghost', 'sm')}>
                Sign in
              </Link>
            </div>
          </div>
        ) : null}

        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {LEARN_MODULES.map((mod) => {
            const row = state.modules[mod.id];
            const locked = mod.id === 'practice' && !state.quizFinished;
            const href = locked ? '/learn/quiz?q=1' : mod.href;
            return (
              <li key={mod.id}>
                <Link
                  href={href}
                  className={cn(
                    'flex h-full flex-col rounded-xl border bg-panel p-4 shadow-elev-sm transition hover:-translate-y-0.5 hover:shadow-elev-md',
                    row.status === 'progress' && !locked ? 'border-2 border-brass' : 'border-line',
                    locked && 'opacity-70',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-raised text-primary">
                      <ShellIcon name={row.status === 'done' ? 'check' : mod.icon} />
                    </span>
                    {locked ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2 py-1 text-xs font-semibold text-muted">
                        <ShellIcon name="lock" size={12} />
                        After quiz
                      </span>
                    ) : row.status === 'done' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-positive">
                        <ShellIcon name="check" size={14} />
                        Done
                      </span>
                    ) : row.status === 'progress' ? (
                      <span className="rounded-full bg-brass px-2 py-1 text-xs font-bold text-chrome">
                        {row.pct}%
                      </span>
                    ) : (
                      <span className="rounded-full bg-raised px-2 py-1 text-xs font-semibold text-muted">
                        Start
                      </span>
                    )}
                  </div>
                  <h3 className="mt-3 font-heading text-lg font-bold">{mod.title}</h3>
                  <p className="mt-1 text-sm text-muted">{mod.description}</p>
                  <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
                    <div
                      className={cn('h-full rounded-full', row.status === 'done' ? 'bg-positive' : 'bg-brass')}
                      style={{ width: `${locked ? 0 : row.pct}%` }}
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-sm">
                    <span className="inline-flex items-center gap-1 text-muted">
                      <ShellIcon name="help" size={14} />
                      {mod.minutes} min
                    </span>
                    <span className="font-semibold text-primary">
                      {locked ? 'Locked' : row.status === 'done' ? 'Review' : row.status === 'progress' ? 'Continue' : 'Start'}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>

        <section className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-4 shadow-elev-sm sm:flex-row sm:items-center">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brass/20 text-chrome">
            <ShellIcon name="trophy" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-heading text-base font-bold">Finish all six to practise the whole path</h2>
            <p className="text-sm text-muted">
              A Rookie badge is not saved on your profile. Then try the Offline arena or a Micro stakes table.
              Play money only.
            </p>
          </div>
          <Link href="/solo" className={buttonClass('ghost', 'sm')}>
            <ShellIcon name="offline" size={16} />
            Offline arena
          </Link>
        </section>
      </div>
    </LearnFrame>
  );
}

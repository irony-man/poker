'use client';

import Link from 'next/link';
import { useMemo } from 'react';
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
      title="Learn"
      subtitle="Poker basics for new players — No-Limit Hold'em."
      headerAction={
        <Link href="/learn/rankings" className={buttonClass('ghost', 'sm')}>
          <ShellIcon name="cards" size={16} />
          Hand rankings
        </Link>
      }
    >
      <div className="flex flex-col gap-4">
        <section className="learn-hero rounded-xl bg-chrome p-5 text-cream shadow-elev-md sm:p-6">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-cream/10 px-3 py-1 text-xs font-semibold text-brass">
            <ShellIcon name="cards" size={14} />
            No-Limit Hold&apos;em · for beginners
          </p>
          <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-center">
            <div>
              <h2 className="font-heading text-3xl font-bold leading-tight text-cream sm:text-4xl">
                Learn poker in about 10 minutes.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-cream-muted sm:text-base">
                Six short modules, a quiz and one coached practice hand. Play money only. Nothing to lose.
              </p>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <Link href={next.href} className={buttonClass('primary')}>
                  <ShellIcon name="play" size={16} />
                  {primaryLabel}
                </Link>
                {signedIn ? (
                  <Link href="/learn/quiz?q=1" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-cream/40 px-4 text-sm font-semibold text-cream hover:bg-cream/10">
                    <ShellIcon name="help" size={16} />
                    Take the quiz
                  </Link>
                ) : (
                  <Link
                    href={authHref('sign-in', '/learn')}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-cream/40 px-4 text-sm font-semibold text-cream hover:bg-cream/10"
                  >
                    <ShellIcon name="login" size={16} />
                    Sign in
                  </Link>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-cream/20 bg-cream/10 p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-brass">
                <span>{signedIn ? 'Your progress' : 'This tab'}</span>
                <span>
                  {finished} / {LEARN_MODULES.length}
                  {signedIn ? ' · saved' : ''}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cream/20" aria-hidden>
                <div
                  className="h-full rounded-full bg-brass motion-safe:transition-[width] motion-safe:duration-500"
                  style={{ width: `${Math.round((finished / LEARN_MODULES.length) * 100)}%` }}
                />
              </div>
              <p className="mt-2 text-sm text-cream-muted">
                {finished === 0
                  ? signedIn
                    ? 'Start any module to save your progress.'
                    : 'Nothing finished in this tab yet.'
                  : `${finished} ${finished === 1 ? 'module' : 'modules'} done · about ${minutesLeft} min left`}
              </p>
              <p className="mt-1 text-xs text-cream-muted">
                {signedIn
                  ? 'Saved to your account across devices.'
                  : 'Sign in to save your progress to your account.'}
              </p>
              <div className="mt-3 flex gap-1">
                <PlayingCard code="As" size="xs" />
                <PlayingCard code="Kh" size="xs" />
              </div>
            </div>
          </div>
        </section>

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

'use client';

import { useMemo } from 'react';
import { ShellIcon } from '@/components/ShellIcon';
import { LearnFrame } from '@/components/learn/LearnFrame';
import { useLearn } from '@/components/learn/LearnProgress';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { Button } from '@/components/ui/Button';
import { Typography } from '@/components/ui/Typography';
import { authHref } from '@/lib/authRedirect';
import { LEARN_MODULES, type ModuleId } from '@/lib/learn/catalog';
import { cn } from '@/lib/cn';
import { useLobbySession } from '@/lib/useLobbySession';
import { usePageHeading } from '@/lib/usePageHeading';

function doneCount(modules: Record<ModuleId, { status: string }>): number {
  return LEARN_MODULES.filter((mod) => modules[mod.id].status === 'done').length;
}

export function LearnHub() {
  const { signedIn } = useLobbySession();
  const pageHeading = usePageHeading('learn');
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
  const primaryLabel = started ? `Continue · ${next.title}` : 'Start with hand rankings';
  const quizHref = signedIn ? '/learn/quiz?q=1' : authHref('sign-in', '/learn');

  return (
    <LearnFrame title="" subtitle="">
      <LobbyFeatured
        heading={pageHeading.heading}
        subtitle={pageHeading.subtitle}
        artSrc="/art/art-learn.webp"
        artAlt="Meera teaching poker basics"
      >
        <div className="max-w-md">
          <Typography
            as="div"
            variant="caption"
            color="muted"
            className="flex items-center justify-between font-semibold"
          >
            <span>
              {finished} of {LEARN_MODULES.length} lessons
            </span>
            <span>{finished === LEARN_MODULES.length ? 'Done' : `~${minutesLeft} min left`}</span>
          </Typography>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white" aria-hidden>
            <div
              className="h-full rounded-full bg-[#E8C15A]"
              style={{ width: `${Math.round((finished / LEARN_MODULES.length) * 100)}%` }}
            />
          </div>
        </div>
        <div className="mt-5 hidden flex-col gap-2 sm:flex-row md:flex">
          <Button href={next.href} variant="gold" className="min-h-11 px-5">
            {primaryLabel}
          </Button>
          <Button href={quizHref} variant="ghost" className="min-h-11 px-5">
            Take the quiz
          </Button>
        </div>
      </LobbyFeatured>

      <div className="mt-6 flex flex-col gap-4">
        {!signedIn ? (
          <div className="flex flex-col gap-3 rounded-[18px] border border-[#E8C15A]/50 bg-[#E8C15A]/15 p-4 sm:flex-row sm:items-center">
            <ShellIcon name="sparkles" className="shrink-0 text-[#1E0536]" />
            <Typography as="p" variant="body" className="min-w-0 flex-1">
              <Typography as="span" variant="body" className="font-semibold">
                You can learn without an account.
              </Typography>{' '}
              <Typography as="span" variant="body" color="muted">
                Signing in does not store this lesson yet, and it does not earn a profile badge.
              </Typography>
            </Typography>
            <div className="flex gap-2">
              <Button href={authHref('sign-up', '/learn')} variant="gold" size="sm">
                Create free account
              </Button>
              <Button href={authHref('sign-in', '/learn')} variant="ghost" size="sm">
                Sign in
              </Button>
            </div>
          </div>
        ) : null}

        <div className="flex items-end justify-between gap-3">
          <Typography as="h2" variant="heading" color="primary">
            The path
          </Typography>
          <Typography as="p" variant="caption" color="muted" className="hidden sm:block">
            Finish all six to practice the whole path in the Bots arena
          </Typography>
        </div>

        <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          {LEARN_MODULES.map((mod, index) => {
            const row = state.modules[mod.id];
            const locked = mod.id === 'practice' && !state.quizFinished;
            const href = locked ? '/learn/quiz?q=1' : mod.href;
            const upNext = !locked && next.id === mod.id && row.status !== 'done';
            return (
              <li key={mod.id}>
                <Button
                  href={href}
                  variant={upNext ? 'choiceCardSelected' : 'choiceCard'}
                  className={cn(
                    'flex h-full min-h-[7.5rem] w-full flex-col items-stretch p-3 text-left rounded-[18px]',
                    locked && 'opacity-70',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold',
                        row.status === 'done'
                          ? 'bg-positive text-white'
                          : upNext
                            ? 'bg-brass text-[rgb(var(--accent-ink))]'
                            : 'bg-[#EFE6F6] text-[#1E0536]',
                      )}
                    >
                      {row.status === 'done' ? <ShellIcon name="check" size={14} /> : index + 1}
                    </span>
                    {locked ? (
                      <span className="rounded-full bg-raised px-2 py-0.5 text-[10px] font-semibold text-muted">After quiz</span>
                    ) : row.status === 'done' ? (
                      <span className="rounded-full bg-positive/15 px-2 py-0.5 text-[10px] font-bold text-positive">Done</span>
                    ) : upNext ? (
                      <span className="rounded-full bg-[#E8C15A]/25 px-2 py-0.5 text-[10px] font-bold text-[#1E0536]">Up next</span>
                    ) : (
                      <span className="rounded-full bg-[#EFE6F6] px-2 py-0.5 text-[10px] font-semibold text-muted">
                        ~{mod.minutes} min
                      </span>
                    )}
                  </div>
                  <Typography as="h3" variant="title" color="primary" className="mt-3 text-sm leading-snug">
                    {mod.title}
                  </Typography>
                  <Typography as="p" variant="caption" color="muted" className="mt-1 hidden md:block">
                    {mod.description}
                  </Typography>
                </Button>
              </li>
            );
          })}
        </ul>

        <Button href={next.href} variant="gold" className="min-h-12 w-full md:hidden">
          {primaryLabel}
        </Button>

        <section className="flex flex-col gap-3 rounded-[18px] border border-line bg-white p-4 shadow-elev-sm sm:flex-row sm:items-center">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8C15A]/20 text-[#1E0536]">
            <ShellIcon name="trophy" />
          </span>
          <div className="min-w-0 flex-1">
            <Typography as="h2" variant="title" color="primary">
              Finish all six to practice the whole path
            </Typography>
            <Typography as="p" variant="body" color="muted">
              Then try the You vs Bots or a Micro stakes table. Play money only.
            </Typography>
          </div>
          <Button href="/solo" variant="ghost" size="sm">
            <ShellIcon name="offline" size={16} />
            You vs Bots
          </Button>
        </section>
      </div>
    </LearnFrame>
  );
}

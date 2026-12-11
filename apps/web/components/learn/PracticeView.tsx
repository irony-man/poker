'use client';
import { Button } from '@/components/ui';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { PlayingCard } from '@/components/PlayingCard';
import { LearnFrame } from '@/components/learn/LearnFrame';
import { useLearn } from '@/components/learn/LearnProgress';
import { PRACTICE_STEPS, PRACTICE_STREETS } from '@/lib/learn/catalog';
import { cn } from '@/lib/cn';

export function PracticeView() {
  const router = useRouter();
  const params = useSearchParams();
  const coachId = useId();
  const raw = Math.round(Number(params.get('step') ?? '1')) || 1;
  const step = Math.min(3, Math.max(1, raw)) as 1 | 2 | 3;
  const script = PRACTICE_STEPS[step - 1]!;
  const { ready, openModule, completePractice } = useLearn();
  const [thinking, setThinking] = useState(false);

  useEffect(() => {
    if (!ready) return;
    openModule('practice', Math.round((step / 4) * 100));
  }, [openModule, ready, step]);

  function play() {
    if (thinking) return;
    setThinking(true);
    window.setTimeout(() => {
      if (step === 3) {
        completePractice();
        router.push('/learn/practice/done?played=1');
        return;
      }
      setThinking(false);
      router.push(`/learn/practice?step=${step + 1}`);
    }, 600);
  }

  return (
    <LearnFrame
      title="Guided practice"
      subtitle="A scripted hand. Only the coached button works. Practice chips are not your balance."
      crumb="Practice"
      back={{ href: '/learn', label: 'Exit practice' }}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="rounded-full bg-chrome px-3 py-1 text-xs font-semibold text-cream">
          Practice · play chips · 3 seats
        </p>
        <ol className="flex items-center gap-2" aria-label="Practice streets">
          {PRACTICE_STREETS.map((name, i) => {
            const n = i + 1;
            const current = n === step;
            const done = n < step;
            return (
              <li key={name} className="flex items-center gap-2" aria-current={current ? 'step' : undefined}>
                <span
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold',
                    done || current ? 'bg-brass text-chrome' : 'bg-raised text-muted',
                  )}
                >
                  {n}
                </span>
                <span className={cn('text-xs font-semibold', current ? 'text-primary' : 'text-muted')}>{name}</span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="rounded-xl bg-felt p-4 text-cream shadow-felt sm:p-6">
        <p className="text-center text-sm text-cream">{script.context}</p>
        <div className="relative mx-auto mt-4 aspect-[5/3] w-full max-w-3xl rounded-[999px] border-4 border-felt-edge">
          <span className="absolute left-[8%] top-1/2 -translate-y-1/2 text-center text-[11px] font-semibold">
            <span className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-chrome">L</span>
            1,000 practice
          </span>
          <span className="absolute left-1/2 top-3 -translate-x-1/2 text-center text-[11px] font-semibold">
            <span className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-chrome">A</span>
            1,000 practice
          </span>
          <span className="absolute right-[8%] top-1/2 -translate-y-1/2 text-center text-[11px] font-semibold">
            <span className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-chrome">R</span>
            1,000 practice
          </span>
          <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2">
            <div className="flex gap-1">
              {script.board.length > 0 ? (
                script.board.map((code) => <PlayingCard key={code} code={code} size="board" />)
              ) : (
                Array.from({ length: 5 }).map((_, i) => (
                  <span key={i} className="h-12 w-8 rounded-md border border-dashed border-cream/30" />
                ))
              )}
            </div>
            <span className="rounded-full bg-chrome px-2 py-0.5 text-xs font-bold">Pot {script.pot}</span>
          </div>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1">
            <div className="flex gap-1">
              {script.hero.map((code) => (
                <PlayingCard key={code} code={code} size="sm" />
              ))}
            </div>
            <span className="text-[11px] font-semibold">You · 1,000 practice</span>
          </div>
        </div>

        <div
          id={coachId}
          className="mx-auto mt-4 max-w-md rounded-xl border border-brass bg-chrome p-3 text-cream motion-safe:animate-none"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-brass">Coach</p>
          <p className="mt-1 text-sm leading-6">{script.coach}</p>
          <p className="mt-1 text-xs text-cream-muted">
            {thinking ? 'Dealing the next street…' : 'Tap the highlighted button.'}
          </p>
        </div>

        <div className="mx-auto mt-4 flex max-w-lg flex-col gap-2 sm:flex-row">
          {script.actions.map((action) => (
            <Button variant="unstyled"
              key={action.label}
              type="button"
              disabled={!action.highlighted || thinking}
              aria-describedby={action.highlighted ? coachId : undefined}
              onClick={play}
              className={cn(
                'min-h-12 flex-1 rounded-[10px] px-3 text-sm font-semibold',
                action.highlighted
                  ? 'bg-brass text-chrome ring-2 ring-cream motion-safe:animate-pulse'
                  : 'cursor-not-allowed bg-raised/80 text-chrome/70 opacity-75',
                action.danger && !action.highlighted && 'border border-danger text-danger',
              )}
            >
              {action.label}
            </Button>
          ))}
        </div>
        <p className="mt-3 text-center text-xs text-cream-muted">
          <Link href="/learn" className="underline">
            Leave without saving
          </Link>
          . This hand does not change your chip balance.
        </p>
      </div>
    </LearnFrame>
  );
}

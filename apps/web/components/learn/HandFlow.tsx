'use client';
import { Button } from '@/components/ui';

import { useRouter } from 'next/navigation';
import { useHydratedSearchParams } from '@/lib/useHydratedSearchParams';
import { useEffect, type ReactNode } from 'react';
import { HAND_CATEGORY_NAMES, categoryOf, evaluateBest, parseCards } from '@poker/engine';
import { MiniTable } from '@/components/learn/MiniTable';
import { LearnFrame } from '@/components/learn/LearnFrame';
import { useLearn } from '@/components/learn/LearnProgress';
import { HAND_STEPS } from '@/lib/learn/catalog';
import { cn } from '@/lib/cn';

function clampStep(raw: string | null): number {
  const n = Number(raw ?? '1');
  if (!Number.isFinite(n)) return 1;
  return Math.min(HAND_STEPS.length, Math.max(1, Math.round(n)));
}

function showdownLine(hero: readonly string[], villain: readonly string[], board: readonly string[]): string {
  const shared = parseCards(board.join(' '));
  const heroRank = evaluateBest([...parseCards(hero.join(' ')), ...shared]);
  const villainRank = evaluateBest([...parseCards(villain.join(' ')), ...shared]);
  const heroName = HAND_CATEGORY_NAMES[categoryOf(heroRank)];
  const villainName = HAND_CATEGORY_NAMES[categoryOf(villainRank)];
  if (heroRank === villainRank) return `Both hands are ${heroName}, so this example splits.`;
  if (heroRank > villainRank) {
    return `You make ${heroName}. The other hand is ${villainName}. ${heroName} wins.`;
  }
  return `The other hand makes ${villainName}, which beats your ${heroName}.`;
}

export function HandFlow({ steps }: { /** Full step list rendered on the server. */ steps?: ReactNode }) {
  const router = useRouter();
  const params = useHydratedSearchParams();
  const step = clampStep(params.get('step'));
  const current = HAND_STEPS[step - 1]!;
  const { ready, openModule, completeModule } = useLearn();

  useEffect(() => {
    if (!ready) return;
    openModule('flow', Math.round((step / HAND_STEPS.length) * 100));
  }, [openModule, ready, step]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      event.preventDefault();
      const next = event.key === 'ArrowRight' ? step + 1 : step - 1;
      if (next < 1 || next > HAND_STEPS.length) return;
      router.push(`/learn/hand?step=${next}`);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router, step]);

  const hero = 'hero' in current ? current.hero : undefined;
  const villain = 'villain' in current ? current.villain : undefined;
  const holeDown = 'holeDown' in current && current.holeDown;
  const aside =
    hero && villain ? showdownLine(hero, villain, current.board) : current.note;

  return (
    <LearnFrame
      title="How a hand plays out"
      subtitle="One hand of No-Limit Hold'em, from blinds to showdown. Pots on the table are an example."
      crumb="How a hand plays out"
      back={
        step === 1
          ? { href: '/learn', label: 'Learn hub' }
          : { href: `/learn/hand?step=${step - 1}`, label: 'Back' }
      }
      next={
        step === HAND_STEPS.length
          ? {
              href: '/learn/actions',
              label: 'Finish and next module',
              onClick: () => completeModule('flow'),
            }
          : { href: `/learn/hand?step=${step + 1}`, label: `Next: ${HAND_STEPS[step]!.name}` }
      }
    >
      <ol className="mb-4 flex gap-1" aria-label="Streets">
        {HAND_STEPS.map((item) => {
          const currentStep = item.n === step;
          return (
            <li key={item.n} className="min-w-0 flex-1">
              <Button
                variant="unstyled"
                type="button"
                aria-current={currentStep ? 'step' : undefined}
                onClick={() => router.push(`/learn/hand?step=${item.n}`)}
                className="w-full text-left"
              >
                <span
                  className={cn(
                    'block h-1.5 rounded-full',
                    item.n <= step ? 'bg-brass' : 'bg-line',
                  )}
                />
                <span
                  className={cn(
                    'mt-1 hidden truncate text-xs md:block',
                    currentStep ? 'font-bold text-primary' : 'text-muted',
                  )}
                >
                  {item.n} · {item.name}
                </span>
              </Button>
            </li>
          );
        })}
      </ol>

      <div className="grid items-center gap-6 rounded-xl border border-line bg-panel p-4 shadow-elev-sm lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:p-6">
        <MiniTable
          board={current.board}
          pot={current.pot}
          showBlinds={'blinds' in current && current.blinds}
          hero={
            hero
              ? { cards: hero }
              : holeDown
                ? { cards: ['As', 'Kd'], faceDown: true }
                : undefined
          }
          villain={villain ? { cards: villain } : undefined}
          tag={'tag' in current ? current.tag : undefined}
        />
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Step {step} of {HAND_STEPS.length}
          </p>
          <h2 className="mt-1 font-heading text-3xl font-bold">{current.title}</h2>
          <p className="mt-3 text-sm leading-6 text-muted sm:text-base">{current.body}</p>
          {aside ? (
            <p className="mt-4 rounded-xl bg-raised p-3 text-sm leading-6 text-muted">{aside}</p>
          ) : null}
        </div>
      </div>
      {steps}
    </LearnFrame>
  );
}

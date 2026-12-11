'use client';
import { Button } from '@/components/ui';

import { useEffect } from 'react';
import { MiniTable } from '@/components/learn/MiniTable';
import { LearnFrame } from '@/components/learn/LearnFrame';
import { useLearn } from '@/components/learn/LearnProgress';
import { BETTING_ACTIONS, MICRO_BLINDS } from '@/lib/learn/catalog';
import { cn } from '@/lib/cn';

export function ActionsView() {
  const { ready, state, openModule, completeModule, viewAction } = useLearn();

  useEffect(() => {
    if (!ready) return;
    openModule('bet', 10);
  }, [openModule, ready]);

  const viewed = state.actionsViewed.length;

  return (
    <LearnFrame
      title="Betting actions"
      subtitle="Five moves you can make when it is your turn. Chip amounts are examples."
      crumb="Betting actions"
      back={{ href: '/learn/hand?step=7', label: 'Back' }}
      next={{
        href: '/learn/tips',
        label: 'Next: Beginner tips',
        onClick: () => completeModule('bet'),
      }}
    >
      <p className="mb-3 text-right text-xs font-semibold text-brass-dim">
        {viewed} of {BETTING_ACTIONS.length} opened
      </p>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {BETTING_ACTIONS.map((action) => {
          const open = state.actionsViewed.includes(action.key);
          return (
            <li key={action.key}>
              <Button variant="unstyled"
                type="button"
                onClick={() => viewAction(action.key)}
                className={cn(
                  'flex h-full w-full flex-col rounded-xl border bg-panel p-3 text-left shadow-elev-sm transition hover:-translate-y-0.5 hover:shadow-elev-md',
                  open ? 'border-brass' : 'border-line',
                )}
              >
                <MiniTable board={action.board} pot={60} tag={action.tag} tagTone={action.tone} compact />
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <h2 className="font-heading text-lg font-bold">{action.title}</h2>
                  <span className="text-xs text-muted">{action.example}</span>
                </div>
                <p className="mt-1 text-sm leading-6 text-muted">{action.body}</p>
              </Button>
            </li>
          );
        })}
        <li className="flex flex-col justify-between rounded-xl bg-chrome p-4 text-cream shadow-elev-md">
          <div>
            <h2 className="font-heading text-lg font-bold text-cream">No-Limit means…</h2>
            <p className="mt-2 text-sm leading-6 text-cream-muted">
              You can bet any amount up to everything in front of you, any time it is your turn.
              {MICRO_BLINDS
                ? ` Micro stakes tables use blinds of ${MICRO_BLINDS}.`
                : ' Blinds are posted before the cards are dealt.'}
            </p>
          </div>
          <Button variant="unstyled"
            type="button"
            onClick={() => completeModule('bet')}
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-[10px] bg-brass px-4 text-sm font-semibold text-chrome"
          >
            Mark as read
          </Button>
        </li>
      </ul>
    </LearnFrame>
  );
}

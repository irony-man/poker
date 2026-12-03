'use client';

import { useEffect } from 'react';
import { ShellIcon } from '@/components/ShellIcon';
import { LearnFrame } from '@/components/learn/LearnFrame';
import { useLearn } from '@/components/learn/LearnProgress';
import { TIPS } from '@/lib/learn/catalog';

export function TipsView() {
  const { ready, openModule, completeModule } = useLearn();

  useEffect(() => {
    if (!ready) return;
    openModule('tips', 30);
  }, [openModule, ready]);

  return (
    <LearnFrame
      title="Beginner tips"
      subtitle="Eight habits that save chips at every table. Play money only."
      crumb="Beginner tips"
      back={{ href: '/learn/actions', label: 'Back' }}
      next={{
        href: '/learn/quiz?q=1',
        label: 'Next: Which hand wins?',
        onClick: () => completeModule('tips'),
      }}
    >
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {TIPS.map((tip) => (
          <li key={tip.n} className="rounded-xl border border-line bg-panel p-4 shadow-elev-sm">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-raised text-primary">
                <ShellIcon name={tip.icon} size={16} />
              </span>
              Tip {tip.n}
            </div>
            <h2 className="mt-3 font-heading text-base font-bold">{tip.title}</h2>
            <p className="mt-1 text-sm leading-6 text-muted">{tip.body}</p>
          </li>
        ))}
      </ul>
    </LearnFrame>
  );
}

'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { ArtHero, ArtHeroEyebrow } from '@/components/ArtHero';
import { PlayingCard } from '@/components/PlayingCard';
import { ShellIcon } from '@/components/ShellIcon';
import { LearnFrame } from '@/components/learn/LearnFrame';
import { useLearn } from '@/components/learn/LearnProgress';
import { buttonClass } from '@/components/ui/Button';
import { categoryReminders, handRankings, kickerLesson } from '@/lib/learn/rankings';
import { cn } from '@/lib/cn';

export function RankingsView() {
  const { ready, openModule, completeModule } = useLearn();
  const rows = handRankings();
  const kicker = kickerLesson();
  const reminders = categoryReminders();

  useEffect(() => {
    if (!ready) return;
    openModule('rank', 20);
  }, [openModule, ready]);

  return (
    <LearnFrame
      title=""
      subtitle=""
      crumb="Hand rankings"
      back={{ href: '/learn', label: 'Learn hub' }}
      next={{ href: '/learn/hand?step=1', label: 'Next: How a hand plays out', onClick: () => completeModule('rank') }}
    >
      <ArtHero
        art="/art/art-trophy.webp"
        tone="blush"
        height={260}
        className="lobby-art-bleed mb-4"
        artAlt="Gold trophy"
      >
        <ArtHeroEyebrow>Learn</ArtHeroEyebrow>
        <h1 className="mt-2 font-heading text-[32px] font-bold tracking-tight text-primary">Hand rankings</h1>
        <p className="mt-2 max-w-lg text-sm text-caption">
          Best to worst, in the order the hand evaluator uses.
        </p>
      </ArtHero>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <ol className="flex flex-col gap-2">
          {rows.map((row) => (
            <li
              key={row.category}
              className={cn(
                'flex flex-col gap-3 rounded-xl border bg-panel p-3 shadow-elev-sm sm:flex-row sm:items-center',
                row.place === 1 ? 'border-brass bg-brass/10' : 'border-line',
              )}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-chrome text-sm font-bold text-cream">
                {row.place}
              </span>
              <div className="flex flex-wrap gap-1">
                {row.cards.map((code) => (
                  <PlayingCard key={code} code={code} size="xs" />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-heading text-base font-bold">{row.name}</h2>
                <p className="text-sm text-muted">{row.blurb}</p>
              </div>
              <p className="text-sm font-semibold tabular-nums text-muted">{row.approx}</p>
            </li>
          ))}
        </ol>

        <aside className="flex flex-col gap-3">
          <section className="rounded-xl border border-line bg-panel p-4 shadow-elev-sm">
            <h2 className="font-heading text-lg font-bold">How to read it</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              You always make the best five-card hand from your 2 hole cards and the 5 on the board.
              Suits never rank. A tie is split.
            </p>
            <div className="mt-3 rounded-xl bg-raised p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Kicker example</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <div className="flex gap-0.5">
                  {kicker.king.map((code) => (
                    <PlayingCard key={code} code={code} size="xs" />
                  ))}
                </div>
                <span className="text-xs font-semibold text-muted">beats</span>
                <div className="flex gap-0.5">
                  {kicker.queen.map((code) => (
                    <PlayingCard key={`q-${code}`} code={code} size="xs" />
                  ))}
                </div>
              </div>
              <p className="mt-2 text-sm text-muted">
                {kicker.kingWins
                  ? `Both hands are ${kicker.kingName.toLowerCase()} on A-7-2-9-4. The king kicker wins.`
                  : 'The evaluator did not rank the king kicker ahead. Trust the order in the list.'}
              </p>
            </div>
          </section>
          <section className="rounded-xl border border-line bg-panel p-4 shadow-elev-sm">
            <h2 className="font-heading text-lg font-bold">Remember</h2>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              {reminders.flushBeatsStraight ? <li>Flush beats straight.</li> : null}
              {reminders.fullBeatsFlush ? <li>Full house beats flush.</li> : null}
              <li>A-2-3-4-5 is the lowest straight.</li>
              <li>
                A royal flush is the ace-high straight flush. The evaluator does not give it a separate
                category.
              </li>
            </ul>
          </section>
          <Link href="/learn/quiz?q=1" className={buttonClass('ink')}>
            <ShellIcon name="help" size={16} />
            Test yourself
          </Link>
        </aside>
      </div>
    </LearnFrame>
  );
}

'use client';

import { useEffect } from 'react';
import { PlayingCard } from '@/components/PlayingCard';
import { sortCards } from '@/lib/sortCards';
import { ShellIcon } from '@/components/ShellIcon';
import { LearnFrame } from '@/components/learn/LearnFrame';
import { useLearn } from '@/components/learn/LearnProgress';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { Button } from '@/components/ui/Button';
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
      back={{ href: '/learn', label: 'Learn hub' }}
      next={{ href: '/learn/hand?step=1', label: 'Next: How a hand plays out', onClick: () => completeModule('rank') }}
    >
      <LobbyFeatured
        heading="Hand rankings"
        subtitle="Strongest at the top. The best five cards from your two plus the board win."
        artSrc="/art/art-trophy.webp"
        artAlt="Trophy"
      >
        <div className="flex -space-x-3">
          {['As', 'Ks', 'Qs', 'Js', 'Ts'].map((code) => (
            <span key={code} className="inline-block rotate-[-8deg] first:rotate-[-18deg] last:rotate-[10deg]">
              <PlayingCard code={code} size="handSm" dealDelay={0} />
            </span>
          ))}
        </div>
      </LobbyFeatured>

      <ol className="mt-6 grid gap-3 md:grid-cols-2">
        {rows.map((row) => (
          <li
            key={row.category}
            className={cn(
              'flex min-w-0 items-center gap-3 overflow-hidden rounded-[18px] border bg-white px-3 py-3 shadow-elev-sm',
              row.place === 1 ? 'border-[#E8C15A]' : 'border-line',
            )}
          >
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                row.place <= 3 ? 'bg-[#E8C15A] text-[#1E0536]' : 'bg-[#EFE6F6] text-[#1E0536]',
              )}
            >
              {row.place}
            </span>
            <h2 className="w-[8.5rem] shrink-0 font-heading text-sm font-bold text-[#1E0536] sm:text-base">
              {row.name}
            </h2>
            <div className="ml-auto flex min-w-0 shrink gap-0.5">
              {sortCards(row.cards).map((code) => (
                <PlayingCard key={code} code={code} size="peek" dealDelay={0} />
              ))}
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <section className="rounded-[18px] border border-line bg-white p-4 shadow-elev-sm">
          <h2 className="font-heading text-lg font-bold text-[#1E0536]">How to read it</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            You always make the best five-card hand from your 2 hole cards and the 5 on the board.
            Suits never rank. A tie is split.
          </p>
          <div className="mt-3 rounded-xl bg-[#F6EBE9] p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Kicker example</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="flex gap-0.5">
                {sortCards(kicker.king).map((code) => (
                  <PlayingCard key={code} code={code} size="peek" dealDelay={0} />
                ))}
              </div>
              <span className="text-xs font-semibold text-muted">beats</span>
              <div className="flex gap-0.5">
                {sortCards(kicker.queen).map((code) => (
                  <PlayingCard key={`q-${code}`} code={code} size="peek" dealDelay={0} />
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
        <section className="rounded-[18px] border border-line bg-white p-4 shadow-elev-sm">
          <h2 className="font-heading text-lg font-bold text-[#1E0536]">Remember</h2>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {reminders.flushBeatsStraight ? <li>Flush beats straight.</li> : null}
            {reminders.fullBeatsFlush ? <li>Full house beats flush.</li> : null}
            <li>A-2-3-4-5 is the lowest straight.</li>
            <li>A royal flush is the ace-high straight flush. The evaluator does not give it a separate category.</li>
          </ul>
          <Button href="/learn/quiz?q=1" variant="gold" className="mt-4">
            <ShellIcon name="help" size={16} />
            Test yourself
          </Button>
        </section>
      </div>
    </LearnFrame>
  );
}

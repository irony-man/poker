'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { PlayingCard } from '@/components/PlayingCard';
import { ShellIcon } from '@/components/ShellIcon';
import { LearnFrame } from '@/components/learn/LearnFrame';
import { useLearn } from '@/components/learn/LearnProgress';
import { buttonClass } from '@/components/ui/Button';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import { useLobbySession } from '@/lib/useLobbySession';

const SKILLS = ['Raised a strong hand', 'Bet for value', "Didn't over-fold"];

export function PracticeDone() {
  const params = useSearchParams();
  const played = params.get('played') === '1';
  const { signedIn } = useLobbySession();
  const { ready, state, completePractice } = useLearn();

  useEffect(() => {
    if (!ready || !played) return;
    completePractice();
  }, [completePractice, played, ready]);

  const walked = played || state.practiceDone;

  return (
    <LearnFrame
      title="Practice"
      subtitle="The coached line is finished in this tab."
      crumb="Practice"
      back={{ href: '/learn', label: 'Learn hub' }}
    >
      {!walked ? (
        <section className="rounded-xl border border-line bg-panel p-6 shadow-elev-sm">
          <h2 className="font-heading text-2xl font-bold">Play the coached hand first</h2>
          <p className="mt-2 text-sm text-muted">There is no result to show until you tap through the three streets.</p>
          <Link href="/learn/practice?step=1" className={cn(buttonClass('primary'), 'mt-4')}>
            Start practice
          </Link>
        </section>
      ) : (
        <section className="mx-auto max-w-xl rounded-xl border border-line bg-panel px-4 py-8 text-center shadow-elev-sm sm:px-8">
          <div className="mx-auto flex w-fit items-center gap-2 rounded-[999px] bg-felt px-6 py-4">
            <PlayingCard code="Ah" size="sm" />
            <PlayingCard code="Jh" size="sm" />
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">Practice hand complete</p>
          <h2 className="mt-2 font-heading text-2xl font-bold sm:text-3xl">You followed the coached line</h2>
          <p className="mt-3 text-sm leading-6 text-muted">
            Raise with A-J suited, bet top pair for value, then call the scare card. The river is not dealt.
            No chips were added to your balance, and this result was not saved.
          </p>
          <ul className="mt-4 flex flex-wrap justify-center gap-2">
            {SKILLS.map((skill) => (
              <li
                key={skill}
                className="inline-flex items-center gap-1 rounded-full bg-positive/10 px-3 py-1 text-xs font-semibold text-positive"
              >
                <ShellIcon name="check" size={14} />
                {skill}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">
            A Rookie badge is not awarded. Your profile does not change.
          </p>
          {!signedIn ? (
            <div className="mt-4 flex flex-col items-stretch gap-3 rounded-xl bg-raised p-3 text-left sm:flex-row sm:items-center">
              <p className="flex-1 text-sm">
                <ShellIcon name="lock" size={14} className="mr-1 inline" />
                An account does not store this lesson yet. You can still create one to play at tables.
              </p>
              <Link href={authHref('sign-up', '/learn/practice/done')} className={buttonClass('primary', 'sm')}>
                Create free account
              </Link>
            </div>
          ) : null}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href="/learn" className={buttonClass('ghost')}>
              Back to Learn
            </Link>
            <Link href="/solo" className={buttonClass('ghost')}>
              <ShellIcon name="offline" size={16} />
              Offline arena
            </Link>
            <Link href="/public?stake=micro" className={buttonClass('ink')}>
              <ShellIcon name="public" size={16} />
              Find a Micro stakes table
            </Link>
          </div>
        </section>
      )}
    </LearnFrame>
  );
}

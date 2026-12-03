'use client';

import Link from 'next/link';
import { ShellIcon } from '@/components/ShellIcon';
import { LearnFrame } from '@/components/learn/LearnFrame';
import { useLearn } from '@/components/learn/LearnProgress';
import { buttonClass } from '@/components/ui/Button';
import { QUIZ } from '@/lib/learn/quiz';
import { cn } from '@/lib/cn';

export function QuizResults() {
  const { state, resetQuiz } = useLearn();
  const finished = state.quizFinished && state.quizAnswers.length > 0;
  const score = state.quizAnswers.filter((row) => row.correct).length;
  const total = QUIZ.length;
  const pct = Math.round((score / total) * 360);

  return (
    <LearnFrame
      title="Quiz results"
      subtitle="Which hand wins? 10 questions. This score stays in this browser tab."
      crumb="Quiz"
      back={{ href: '/learn', label: 'Learn hub' }}
    >
      {!finished ? (
        <section className="rounded-xl border border-line bg-panel p-6 shadow-elev-sm">
          <h2 className="font-heading text-2xl font-bold">No finished quiz in this tab</h2>
          <p className="mt-2 max-w-lg text-sm leading-6 text-muted">
            Answer the 10 questions to see a score. Nothing here is a saved result.
          </p>
          <Link href="/learn/quiz?q=1" className={cn(buttonClass('primary'), 'mt-4')}>
            Start the quiz
          </Link>
        </section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="flex flex-col items-center rounded-xl border border-line bg-panel px-4 py-8 text-center shadow-elev-sm">
            <div
              className="flex h-36 w-36 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(rgb(var(--brass)) ${pct}deg, rgb(var(--line)) 0)`,
              }}
              role="img"
              aria-label={`${score} of ${total} correct`}
            >
              <div className="flex h-28 w-28 items-center justify-center rounded-full bg-panel">
                <span className="font-heading text-3xl font-bold">
                  {score}/{total}
                </span>
              </div>
            </div>
            <h2 className="mt-4 font-heading text-2xl font-bold">
              {score >= 8 ? 'Strong reads' : score >= 5 ? 'Solid start' : 'Worth another pass'}
            </h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              You picked {score} of {total} winners in this tab. Review any row marked Review, then try the
              coached hand. This score is not saved to your account.
            </p>
            {state.quizFinished ? (
              <p className="mt-3 rounded-full bg-brass/20 px-3 py-1 text-xs font-semibold text-chrome">
                Practice hand unlocked in this tab
              </p>
            ) : null}
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link href="/learn/quiz?q=1" onClick={() => resetQuiz()} className={buttonClass('ghost')}>
                Retry quiz
              </Link>
              <Link href="/learn/practice?step=1" className={buttonClass('primary')}>
                <ShellIcon name="play" size={16} />
                Start practice hand
              </Link>
            </div>
          </section>
          <section className="rounded-xl border border-line bg-panel p-4 shadow-elev-sm">
            <h2 className="font-heading text-lg font-bold">Your answers</h2>
            <ul className="mt-3 divide-y divide-line">
              {QUIZ.map((question, i) => {
                const row = state.quizAnswers.find((answer) => answer.qid === question.id);
                const ok = row?.correct === true;
                return (
                  <li key={question.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <ShellIcon
                        name={ok ? 'check' : 'close'}
                        size={16}
                        className={ok ? 'text-positive' : 'text-danger'}
                      />
                      <span className="truncate">
                        Q{i + 1} · {question.topic}
                      </span>
                    </span>
                    <span className={cn('shrink-0 font-semibold', ok ? 'text-positive' : 'text-danger')}>
                      {row ? (ok ? 'Correct' : 'Review') : 'Skipped'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </LearnFrame>
  );
}

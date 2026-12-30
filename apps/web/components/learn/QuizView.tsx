'use client';
import { Button } from '@/components/ui';

import { useRouter } from 'next/navigation';
import { useHydratedSearchParams } from '@/lib/useHydratedSearchParams';
import { useEffect, useState } from 'react';
import { PlayingCard } from '@/components/PlayingCard';
import { sortCards } from '@/lib/sortCards';
import { ShellIcon } from '@/components/ShellIcon';
import { LearnFrame } from '@/components/learn/LearnFrame';
import { useLearn } from '@/components/learn/LearnProgress';
import { QUIZ, quizByIndex, type QuizChoice } from '@/lib/learn/quiz';
import { cn } from '@/lib/cn';

const OPTIONS: { key: QuizChoice; label: string }[] = [
  { key: 'you', label: 'You' },
  { key: 'opponent', label: 'Opponent' },
  { key: 'split', label: 'Split pot' },
];

export function QuizView() {
  const router = useRouter();
  const params = useHydratedSearchParams();
  const index = Math.min(QUIZ.length, Math.max(1, Math.round(Number(params.get('q') ?? '1')) || 1));
  const question = quizByIndex(index);
  const { ready, state, openModule, answerQuiz, finishQuiz } = useLearn();
  const saved = state.quizAnswers.find((row) => row.qid === question.id);
  const [picked, setPicked] = useState<string | null>(saved?.choice ?? null);

  useEffect(() => {
    if (!ready) return;
    openModule('quiz', Math.round(((index - 1) / QUIZ.length) * 100));
  }, [index, openModule, ready]);

  useEffect(() => {
    setPicked(saved?.choice ?? null);
  }, [question.id, saved?.choice]);

  const locked = picked != null;
  const correctCount = state.quizAnswers.filter((row) => row.correct).length;
  const answeredCount = state.quizAnswers.length;

  function choose(choice: QuizChoice) {
    if (locked) return;
    setPicked(choice);
    answerQuiz({ qid: question.id, choice, correct: choice === question.answer });
  }

  function goNext() {
    if (index >= QUIZ.length) {
      finishQuiz();
      router.push('/learn/quiz/results');
      return;
    }
    router.push(`/learn/quiz?q=${index + 1}`);
  }

  return (
    <LearnFrame
      title="Which hand wins?"
      subtitle="10 questions. Pick the winner at showdown. The answer comes from the hand evaluator."
      crumb="Quiz"
      back={
        index === 1
          ? { href: '/learn', label: 'Learn hub' }
          : { href: `/learn/quiz?q=${index - 1}`, label: 'Back' }
      }
    >
      <section className="min-w-0 rounded-xl border border-line bg-panel p-4 shadow-elev-sm sm:p-6">
        <div className="flex items-center justify-between gap-3 text-xs font-semibold uppercase tracking-wide text-muted">
          <span>
            Question {index} of {QUIZ.length}
          </span>
          <span>{answeredCount === 0 ? 'Not scored yet' : `Score ${correctCount} / ${answeredCount}`}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
          <div className="h-full rounded-full bg-brass" style={{ width: `${(index / QUIZ.length) * 100}%` }} />
        </div>

        <h2 className="mt-4 font-heading text-2xl font-bold">Which hand wins?</h2>
        <p className="mt-1 text-sm text-muted">{question.topic}</p>

        <div className="mt-4 flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">You</p>
              <div className="flex gap-1">
                {sortCards(question.you).map((code) => (
                  <PlayingCard key={code} code={code} size="xs" />
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Opponent</p>
              <div className="flex gap-1">
                {sortCards(question.opponent).map((code) => (
                  <PlayingCard key={code} code={code} size="xs" />
                ))}
              </div>
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl bg-felt px-3 py-3">
            <div className="flex flex-wrap justify-center gap-1">
              {question.board.map((code) => (
                <PlayingCard key={code} code={code} size="xs" />
              ))}
            </div>
          </div>
        </div>

        <div role="radiogroup" aria-label="Who wins this showdown?" className="mt-4 flex flex-col gap-2">
          {OPTIONS.map((option) => {
            const isPick = picked === option.key;
            const isAnswer = locked && option.key === question.answer;
            const isWrongPick = locked && isPick && option.key !== question.answer;
            const cards =
              option.key === 'you' ? question.you : option.key === 'opponent' ? question.opponent : [];
            return (
              <Button
                variant={
                  isAnswer
                    ? 'choiceCardCorrect'
                    : isWrongPick
                      ? 'choiceCardWrong'
                      : isPick
                        ? 'choiceCardSelected'
                        : 'choiceCard'
                }
                key={option.key}
                type="button"
                role="radio"
                aria-checked={isPick}
                disabled={locked}
                onClick={() => choose(option.key)}
                className={cn(
                  'min-h-14 w-full justify-between gap-3 px-4 text-left',
                  locked && !isAnswer && !isWrongPick && 'opacity-55',
                )}
              >
                <span className="flex items-center gap-2">
                  {option.label}
                  {isAnswer ? <span className="text-xs font-semibold text-positive">Correct</span> : null}
                  {isWrongPick ? <span className="text-xs font-semibold text-danger">Your pick</span> : null}
                </span>
                <span className="hidden gap-0.5 sm:flex">
                  {sortCards(cards).map((code) => (
                    <PlayingCard key={code} code={code} size="xs" />
                  ))}
                </span>
              </Button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-col gap-3" aria-live="polite">
          {locked ? (
            <div
              className={cn(
                'rounded-xl p-3 text-sm leading-6',
                picked === question.answer ? 'bg-positive/10 text-primary' : 'bg-danger/10 text-primary',
              )}
            >
              <p className="font-semibold">
                {picked === question.answer ? question.correctTitle : question.wrongTitle}
              </p>
              <p className="mt-1 text-muted">{question.detail}</p>
            </div>
          ) : (
            <p className="text-sm text-muted">Pick one answer. It locks in right away.</p>
          )}
          {locked ? (
            <Button variant="ink" type="button" onClick={goNext} className="self-end">
              {index === QUIZ.length ? 'See results' : 'Next question'}
              <ShellIcon name="chevron-right" size={16} />
            </Button>
          ) : (
            <Button variant="ghost" type="button" disabled className="self-end">
              Pick an answer
            </Button>
          )}
        </div>
      </section>
    </LearnFrame>
  );
}

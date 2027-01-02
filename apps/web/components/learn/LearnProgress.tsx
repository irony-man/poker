'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { markFeatureSeen } from '@/lib/newFeatures';
import type { ActionKey, ModuleId } from '@/lib/learn/catalog';
import { fetchLearnProgress, saveLearnProgress } from '@/lib/api';
import { readStoredSession } from '@/lib/session';
import {
  emptyLearn,
  loadLearn,
  parseLearnSnapshot,
  saveLearn,
  type LearnSnapshot,
  type QuizAnswer,
} from '@/lib/learn/storage';

interface LearnApi {
  /** False until sessionStorage has been read, so the first paint is an empty lesson. */
  ready: boolean;
  state: LearnSnapshot;
  openModule: (id: ModuleId, pct?: number) => void;
  completeModule: (id: ModuleId) => void;
  viewAction: (key: ActionKey) => void;
  answerQuiz: (answer: QuizAnswer) => void;
  finishQuiz: () => void;
  resetQuiz: () => void;
  completePractice: () => void;
}

const LearnContext = createContext<LearnApi | null>(null);

export function LearnProgressProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LearnSnapshot>(emptyLearn);
  const [ready, setReady] = useState(false);
  const ref = useRef(state);
  const readyRef = useRef(false);
  ref.current = state;

  const write = useCallback((next: LearnSnapshot) => {
    if (!readyRef.current) return;
    ref.current = next;
    saveLearn(next);
    setState(next);
    const stored = readStoredSession();
    if (stored?.sessionToken) {
      void saveLearnProgress(stored.sessionToken, next as unknown as Record<string, unknown>).catch(
        () => {
          /* non-critical */
        },
      );
    }
  }, []);

  useEffect(() => {
    const loaded = loadLearn();
    ref.current = loaded;
    readyRef.current = true;
    setState(loaded);
    setReady(true);
    markFeatureSeen('learn');

    const stored = readStoredSession();
    if (!stored?.sessionToken) return;
    let cancelled = false;
    void fetchLearnProgress(stored.sessionToken)
      .then((res) => {
        if (cancelled || !res.progress || Object.keys(res.progress).length === 0) return;
        const remote = parseLearnSnapshot(res.progress);
        ref.current = remote;
        saveLearn(remote);
        setState(remote);
      })
      .catch(() => {
        /* non-critical */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const openModule = useCallback(
    (id: ModuleId, pct = 15) => {
      const current = ref.current;
      const row = current.modules[id];
      if (row.status === 'done') return;
      write({
        ...current,
        modules: {
          ...current.modules,
          [id]: { status: 'progress', pct: Math.max(row.pct, pct) },
        },
      });
    },
    [write],
  );

  const completeModule = useCallback(
    (id: ModuleId) => {
      const current = ref.current;
      write({
        ...current,
        modules: { ...current.modules, [id]: { status: 'done', pct: 100 } },
      });
    },
    [write],
  );

  const viewAction = useCallback(
    (key: ActionKey) => {
      const current = ref.current;
      const actionsViewed = current.actionsViewed.includes(key)
        ? current.actionsViewed
        : [...current.actionsViewed, key];
      const pct = Math.round((actionsViewed.length / 5) * 100);
      const row = current.modules.bet;
      write({
        ...current,
        actionsViewed,
        modules: {
          ...current.modules,
          bet: row.status === 'done' ? row : { status: 'progress', pct: Math.max(row.pct, pct) },
        },
      });
    },
    [write],
  );

  const answerQuiz = useCallback(
    (answer: QuizAnswer) => {
      const current = ref.current;
      const quizAnswers = [...current.quizAnswers.filter((row) => row.qid !== answer.qid), answer];
      const pct = Math.round((quizAnswers.length / 10) * 100);
      write({
        ...current,
        quizAnswers,
        modules: {
          ...current.modules,
          quiz:
            current.modules.quiz.status === 'done'
              ? current.modules.quiz
              : { status: 'progress', pct },
        },
      });
    },
    [write],
  );

  const finishQuiz = useCallback(() => {
    const current = ref.current;
    write({
      ...current,
      quizFinished: true,
      modules: { ...current.modules, quiz: { status: 'done', pct: 100 } },
    });
  }, [write]);

  const resetQuiz = useCallback(() => {
    const current = ref.current;
    write({
      ...current,
      quizAnswers: [],
      quizFinished: false,
      modules: { ...current.modules, quiz: { status: 'todo', pct: 0 } },
    });
  }, [write]);

  const completePractice = useCallback(() => {
    const current = ref.current;
    write({
      ...current,
      practiceDone: true,
      modules: { ...current.modules, practice: { status: 'done', pct: 100 } },
    });
  }, [write]);

  const api = useMemo<LearnApi>(
    () => ({
      ready,
      state,
      openModule,
      completeModule,
      viewAction,
      answerQuiz,
      finishQuiz,
      resetQuiz,
      completePractice,
    }),
    [
      ready,
      state,
      openModule,
      completeModule,
      viewAction,
      answerQuiz,
      finishQuiz,
      resetQuiz,
      completePractice,
    ],
  );

  return <LearnContext.Provider value={api}>{children}</LearnContext.Provider>;
}

export function useLearn(): LearnApi {
  const value = useContext(LearnContext);
  if (!value) throw new Error('useLearn must be used under LearnProgressProvider');
  return value;
}

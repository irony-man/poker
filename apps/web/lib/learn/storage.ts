import type { ActionKey, ModuleId } from '@/lib/learn/catalog';

export type ModuleStatus = 'todo' | 'progress' | 'done';

export interface QuizAnswer {
  qid: string;
  choice: string;
  correct: boolean;
}

export interface LearnSnapshot {
  modules: Record<ModuleId, { status: ModuleStatus; pct: number }>;
  actionsViewed: ActionKey[];
  quizAnswers: QuizAnswer[];
  quizFinished: boolean;
  practiceDone: boolean;
}

const KEY = 'pokr.learn.tab';

const MODULE_IDS: ModuleId[] = ['rank', 'flow', 'bet', 'tips', 'quiz', 'practice'];

export function emptyLearn(): LearnSnapshot {
  const modules = {} as LearnSnapshot['modules'];
  for (const id of MODULE_IDS) modules[id] = { status: 'todo', pct: 0 };
  return {
    modules,
    actionsViewed: [],
    quizAnswers: [],
    quizFinished: false,
    practiceDone: false,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function parseLearnSnapshot(parsed: unknown): LearnSnapshot {
  const base = emptyLearn();
  if (!isRecord(parsed) || !isRecord(parsed.modules)) return base;
  for (const id of MODULE_IDS) {
    const row = parsed.modules[id];
    if (!isRecord(row)) continue;
    const status = row.status;
    const pct = row.pct;
    if (status === 'todo' || status === 'progress' || status === 'done') {
      base.modules[id] = {
        status,
        pct: typeof pct === 'number' && pct >= 0 && pct <= 100 ? pct : 0,
      };
    }
  }
  if (Array.isArray(parsed.actionsViewed)) {
    base.actionsViewed = parsed.actionsViewed.filter(
      (key): key is ActionKey =>
        key === 'check' || key === 'call' || key === 'raise' || key === 'fold' || key === 'allin',
    );
  }
  if (Array.isArray(parsed.quizAnswers)) {
    base.quizAnswers = parsed.quizAnswers.flatMap((row) => {
      if (!isRecord(row) || typeof row.qid !== 'string' || typeof row.choice !== 'string') return [];
      return [{ qid: row.qid, choice: row.choice, correct: row.correct === true }];
    });
  }
  base.quizFinished = parsed.quizFinished === true;
  base.practiceDone = parsed.practiceDone === true;
  return base;
}

export function loadLearn(): LearnSnapshot {
  if (typeof window === 'undefined') return emptyLearn();
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return emptyLearn();
    return parseLearnSnapshot(JSON.parse(raw) as unknown);
  } catch {
    return emptyLearn();
  }
}

export function saveLearn(snapshot: LearnSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch {
    /* private mode or a full quota */
  }
}

import {
  HAND_CATEGORY_NAMES,
  categoryOf,
  evaluateBest,
  parseCards,
} from '@poker/engine';

export type QuizChoice = 'you' | 'opponent' | 'split';

export interface QuizQuestion {
  id: string;
  topic: string;
  board: string[];
  you: string[];
  opponent: string[];
  /** Set by `evaluateBest`, not by hand. */
  answer: QuizChoice;
  youCategory: string;
  opponentCategory: string;
  correctTitle: string;
  wrongTitle: string;
  detail: string;
}

interface QuizSpec {
  id: string;
  topic: string;
  board: string;
  you: string;
  opponent: string;
  detail: string;
}

const SPECS: QuizSpec[] = [
  {
    id: 'q1',
    topic: 'Flush vs straight',
    board: '9h 8d 7c 2h 4h',
    you: 'Ah Kh',
    opponent: 'Td 6s',
    detail: 'A flush beats a straight.',
  },
  {
    id: 'q2',
    topic: 'Pair of aces, kicker',
    board: 'Ah 9c 4d 2s 7h',
    you: 'Ad Qc',
    opponent: 'As Kd',
    detail: 'Both hands are a pair of aces. The king kicker beats the queen.',
  },
  {
    id: 'q3',
    topic: 'Two pair on a paired board',
    board: 'Ks 9d 9c 4h 2s',
    you: 'As Kd',
    opponent: 'Qh Qc',
    detail:
      'The board pairs nines for everyone. Kings and nines beat queens and nines.',
  },
  {
    id: 'q4',
    topic: 'Wheel straight A-2-3-4-5',
    board: 'Ah 2d 3c 4s 9h',
    you: '5c Kd',
    opponent: 'Kh Qh',
    detail: 'A-2-3-4-5 is a straight. The ace plays low. The other hand has no straight.',
  },
  {
    id: 'q5',
    topic: 'Full house vs flush',
    board: 'Kd 9d 4d 2s 2c',
    you: 'Ks Kh',
    opponent: 'Ad Qd',
    detail: 'A full house beats a flush.',
  },
  {
    id: 'q6',
    topic: 'Board plays, split pot',
    board: 'As Kd Qh Jc Tc',
    you: '2c 3d',
    opponent: '4h 5s',
    detail: 'The board is a straight, ace through ten. Neither pair of hole cards plays.',
  },
  {
    id: 'q7',
    topic: 'Set vs two pair',
    board: 'Ks 9d 4c 2h 7s',
    you: '9h 9c',
    opponent: 'Kh 4d',
    detail: 'Three of a kind beats two pair.',
  },
  {
    id: 'q8',
    topic: 'Higher flush',
    board: 'Ah 9h 4h 2c 7d',
    you: 'Kh Qh',
    opponent: 'Jh Th',
    detail: 'Both hands are flushes. King-queen outranks jack-ten.',
  },
  {
    id: 'q9',
    topic: 'Straight on the board',
    board: '9s 8d 7c 6h 5s',
    you: 'Ah Ad',
    opponent: '2c 3d',
    detail: 'The board is a straight, nine through five. A pair of aces does not play.',
  },
  {
    id: 'q10',
    topic: 'Quads kicker',
    board: 'Qh Qd Qc Qs 7c',
    you: 'Ah 2d',
    opponent: 'Kh 3s',
    detail: 'Both hands are four queens. The ace kicker beats the king.',
  },
];

function codes(spec: string): string[] {
  return spec.trim().split(/\s+/);
}

function resolve(spec: QuizSpec): QuizQuestion {
  const board = parseCards(spec.board);
  const youRank = evaluateBest([...parseCards(spec.you), ...board]);
  const oppRank = evaluateBest([...parseCards(spec.opponent), ...board]);
  const answer: QuizChoice = youRank === oppRank ? 'split' : youRank > oppRank ? 'you' : 'opponent';
  const youCategory = HAND_CATEGORY_NAMES[categoryOf(youRank)];
  const opponentCategory = HAND_CATEGORY_NAMES[categoryOf(oppRank)];
  const winner =
    answer === 'split'
      ? `the pot is split. Both play ${youCategory}`
      : answer === 'you'
        ? `you win with ${youCategory}`
        : `the opponent wins with ${opponentCategory}`;
  return {
    id: spec.id,
    topic: spec.topic,
    board: codes(spec.board),
    you: codes(spec.you),
    opponent: codes(spec.opponent),
    answer,
    youCategory,
    opponentCategory,
    correctTitle: `Nice. ${winner.charAt(0).toUpperCase()}${winner.slice(1)}.`,
    wrongTitle: `Not quite. ${winner.charAt(0).toUpperCase()}${winner.slice(1)}.`,
    detail: spec.detail,
  };
}

/** Ten showdown questions. The winner is whatever `evaluateBest` returns. */
export const QUIZ: QuizQuestion[] = SPECS.map(resolve);

export function quizByIndex(index: number): QuizQuestion {
  const clamped = Math.min(QUIZ.length, Math.max(1, index));
  return QUIZ[clamped - 1]!;
}

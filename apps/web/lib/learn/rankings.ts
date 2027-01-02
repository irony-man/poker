import {
  HAND_CATEGORY_NAMES,
  HandCategory,
  categoryOf,
  evaluate5,
  evaluateBest,
  parseCards,
} from '@poker/engine';

/**
 * Teaching copy and example cards, keyed by the engine category.
 * Order is not stored here. `handRankings()` sorts by `HandCategory` value.
 * A royal flush is an ace-high straight flush. The rankings page still lists it
 * first so beginners see the best hand before the other straight flushes.
 * Percents are published seven-card approximations, not player stats.
 */
const TEACHING: Record<
  HandCategory,
  { example: string; blurb: string; approx: string }
> = {
  [HandCategory.StraightFlush]: {
    example: 'As Ks Qs Js Ts',
    blurb:
      'Five in a row, all one suit. Ace-high is a royal flush, the best straight flush.',
    approx: '0.03%',
  },
  [HandCategory.FourOfAKind]: {
    example: 'Qc Qd Qh Qs 7d',
    blurb: 'Four cards of the same rank.',
    approx: '0.17%',
  },
  [HandCategory.FullHouse]: {
    example: 'Ks Kh Kd 4c 4s',
    blurb: 'Three of a kind plus a pair.',
    approx: '2.6%',
  },
  [HandCategory.Flush]: {
    example: 'Ad Jd 8d 6d 2d',
    blurb: 'Any five of one suit, not in a row.',
    approx: '3.0%',
  },
  [HandCategory.Straight]: {
    example: 'Tc 9d 8s 7h 6c',
    blurb: 'Five in a row, mixed suits. An ace can be high or low.',
    approx: '4.6%',
  },
  [HandCategory.ThreeOfAKind]: {
    example: 'Ks Kh Kd 7c 2s',
    blurb: 'Three cards of the same rank.',
    approx: '4.8%',
  },
  [HandCategory.TwoPair]: {
    example: 'Jh Jc 5s 5d 3c',
    blurb: 'Two different pairs.',
    approx: '23.5%',
  },
  [HandCategory.OnePair]: {
    example: 'As Ad 9c 6h 3s',
    blurb: 'Two cards of the same rank.',
    approx: '43.8%',
  },
  [HandCategory.HighCard]: {
    example: 'Ac Qd 8s 5h 3c',
    blurb: 'Nothing else. Your highest card plays.',
    approx: '17.4%',
  },
};

export interface HandRankingRow {
  place: number;
  category: HandCategory;
  name: string;
  cards: string[];
  blurb: string;
  /** Published chance of making the category by the river with 7 cards. */
  approx: string;
}

/** Best category first, using the engine's numeric order. */
export function handRankings(): HandRankingRow[] {
  const categories = (Object.values(HandCategory) as Array<HandCategory | string>).filter(
    (value): value is HandCategory => typeof value === 'number',
  );
  categories.sort((a, b) => b - a);

  const rows = categories.map((category) => {
    const teaching = TEACHING[category];
    const cards = teaching.example.split(/\s+/);
    const scored = categoryOf(evaluate5(parseCards(teaching.example)));
    if (scored !== category) {
      throw new Error(
        `Learn example for ${HAND_CATEGORY_NAMES[category]} scored as ${HAND_CATEGORY_NAMES[scored]}`,
      );
    }
    return {
      place: 0,
      category,
      name: HAND_CATEGORY_NAMES[category],
      cards,
      blurb: teaching.blurb,
      approx: teaching.approx,
    };
  });
  const royal: HandRankingRow = {
    place: 1,
    category: HandCategory.StraightFlush,
    name: 'Royal flush',
    cards: ['As', 'Ks', 'Qs', 'Js', 'Ts'],
    blurb: 'Ace-high straight flush. The best possible hand.',
    approx: '0.003%',
  };
  return [royal, ...rows].map((row, index) => ({ ...row, place: index + 1 }));
}

/** Pair of aces on A-7-2-9-4. The engine decides which kicker wins. */
export function kickerLesson(): {
  board: string[];
  king: string[];
  queen: string[];
  kingWins: boolean;
  kingName: string;
  queenName: string;
} {
  const board = parseCards('As 7d 2c 9h 4s');
  const kingRank = evaluateBest([...parseCards('Ad Kc'), ...board]);
  const queenRank = evaluateBest([...parseCards('Ah Qd'), ...board]);
  return {
    board: ['As', '7d', '2c', '9h', '4s'],
    king: ['Ad', 'Kc'],
    queen: ['Ah', 'Qd'],
    kingWins: kingRank > queenRank,
    kingName: HAND_CATEGORY_NAMES[categoryOf(kingRank)],
    queenName: HAND_CATEGORY_NAMES[categoryOf(queenRank)],
  };
}

/** True when the evaluator ranks full house above flush above straight. */
export function categoryReminders(): { fullBeatsFlush: boolean; flushBeatsStraight: boolean } {
  const full = evaluate5(parseCards(TEACHING[HandCategory.FullHouse].example));
  const flush = evaluate5(parseCards(TEACHING[HandCategory.Flush].example));
  const straight = evaluate5(parseCards(TEACHING[HandCategory.Straight].example));
  return {
    fullBeatsFlush: full > flush,
    flushBeatsStraight: flush > straight,
  };
}

import { stakeById } from '@poker/protocol';
import type { ShellIconName } from '@/components/ShellIcon';

export type ModuleId = 'rank' | 'flow' | 'bet' | 'tips' | 'quiz' | 'practice';

export interface LearnModule {
  id: ModuleId;
  title: string;
  description: string;
  minutes: number;
  href: string;
  icon: ShellIconName;
}

/** Minutes are the course estimate (2+2+2+1+1+2). They are not a measured user stat. */
export const LEARN_MODULES: LearnModule[] = [
  {
    id: 'rank',
    title: 'Hand rankings',
    description: 'Best hand to worst',
    minutes: 2,
    href: '/learn/rankings',
    icon: 'cards',
  },
  {
    id: 'flow',
    title: 'How a hand plays out',
    description: 'Blinds to showdown in 7 steps',
    minutes: 2,
    href: '/learn/hand?step=1',
    icon: 'play',
  },
  {
    id: 'bet',
    title: 'Betting actions',
    description: 'Check, call, raise, fold, all-in',
    minutes: 2,
    href: '/learn/actions',
    icon: 'zap',
  },
  {
    id: 'tips',
    title: 'Beginner tips',
    description: '8 habits that save chips',
    minutes: 1,
    href: '/learn/tips',
    icon: 'sparkles',
  },
  {
    id: 'quiz',
    title: 'Which hand wins?',
    description: '10 quick questions',
    minutes: 1,
    href: '/learn/quiz?q=1',
    icon: 'help',
  },
  {
    id: 'practice',
    title: 'Guided practice hand',
    description: 'One coached hand vs bots',
    minutes: 2,
    href: '/learn/practice?step=1',
    icon: 'offline',
  },
];

export const HAND_STEPS = [
  {
    n: 1,
    name: 'Blinds',
    title: 'Blinds',
    body: 'Before any cards, the two players left of the dealer post forced bets: the small blind (5) and the big blind (10). This seeds the pot.',
    note: 'The dealer button moves one seat left every hand, so everyone takes a turn posting blinds.',
    board: [] as string[],
    pot: 15,
    blinds: true,
  },
  {
    n: 2,
    name: 'Dealing',
    title: 'Dealing',
    body: 'Everyone gets two private cards, face down. Those are your hole cards. Only you can see them.',
    note: 'In this lesson the hole cards stay face down until showdown.',
    board: [] as string[],
    pot: 15,
    holeDown: true,
  },
  {
    n: 3,
    name: 'Preflop',
    title: 'Preflop',
    body: 'First betting round. Action starts left of the big blind. You can fold, call 10, or raise.',
    note: 'The example pot is 45 after a raise and a call. It is a picture, not a live pot.',
    board: [] as string[],
    pot: 45,
    tag: 'Call 10',
  },
  {
    n: 4,
    name: 'Flop',
    title: 'Flop',
    body: 'Three shared cards are dealt face up. Everyone can use them. Another betting round starts left of the dealer.',
    note: 'You may use either, both, or neither of your hole cards with the board.',
    board: ['Ac', '7d', '2s'],
    pot: 60,
  },
  {
    n: 5,
    name: 'Turn',
    title: 'Turn',
    body: 'A fourth shared card. Another betting round. Bets often get bigger here.',
    note: 'The king is a new high card. It can change who is ahead.',
    board: ['Ac', '7d', '2s', 'Ks'],
    pot: 120,
  },
  {
    n: 6,
    name: 'River',
    title: 'River',
    body: 'The fifth and last shared card. This is the final betting round.',
    note: 'After this round, anyone still in the hand shows their cards.',
    board: ['Ac', '7d', '2s', 'Ks', '9h'],
    pot: 200,
  },
  {
    n: 7,
    name: 'Showdown',
    title: 'Showdown',
    body: 'Players left in the hand show their cards. The best five-card hand, from your two cards plus the five on the board, wins the pot.',
    note: '',
    board: ['Ac', '7d', '2s', 'Ks', '9h'],
    pot: 200,
    hero: ['Ah', 'Kd'],
    villain: ['9c', '2c'],
  },
] as const;

export type ActionKey = 'check' | 'call' | 'raise' | 'fold' | 'allin';

export const BETTING_ACTIONS: {
  key: ActionKey;
  title: string;
  body: string;
  example: string;
  tag: string;
  tone: 'gold' | 'dark' | 'danger';
  board: string[];
}[] = [
  {
    key: 'check',
    title: 'Check',
    body: 'Pass the action without betting. Only when nobody has bet yet this round.',
    example: 'No bet to you',
    tag: 'You: Check',
    tone: 'gold',
    board: ['Ac', '7d', '2s'],
  },
  {
    key: 'call',
    title: 'Call',
    body: 'Match the current bet to stay in the hand.',
    example: 'Bet is 20, so you put in 20',
    tag: 'You: Call 20',
    tone: 'gold',
    board: ['Ac', '7d', '2s'],
  },
  {
    key: 'raise',
    title: 'Raise',
    body: 'Increase the bet. In No-Limit, the minimum raise is the size of the last bet or raise. There is no maximum.',
    example: 'Bet 20, so you make it 60',
    tag: 'You: Raise to 60',
    tone: 'gold',
    board: ['Ac', '7d', '2s'],
  },
  {
    key: 'fold',
    title: 'Fold',
    body: 'Give up your cards and anything you have put in the pot. You are out until the next hand.',
    example: 'Cards go face down',
    tag: 'You: Fold',
    tone: 'dark',
    board: ['Ac', '7d', '2s'],
  },
  {
    key: 'allin',
    title: 'All-in',
    body: 'Bet every chip you have in front of you. You can still win the part of the pot you matched.',
    example: 'You push what is in front of you',
    tag: 'You: All-in',
    tone: 'danger',
    board: ['Ac', '7d', '2s'],
  },
];

const micro = stakeById('micro');

/** Real Micro preset from the shared stake list. Omitted if that preset is missing. */
export const MICRO_BLINDS =
  micro != null ? `${micro.smallBlind}/${micro.bigBlind}` : null;

export const TIPS: { n: number; title: string; body: string; icon: ShellIconName }[] = [
  {
    n: 1,
    title: 'Play fewer hands',
    icon: 'cards',
    body: 'Strong starting hands, big pairs, A-K, and A-Q, win more often. Folding most hands preflop is normal.',
  },
  {
    n: 2,
    title: 'Position matters',
    icon: 'user',
    body: 'Acting last, on the button, lets you see what others do first. Play more hands late and fewer early.',
  },
  {
    n: 3,
    title: 'Watch the board',
    icon: 'eye',
    body: 'Always ask what the best hand possible is. Flush and straight draws change everything.',
  },
  {
    n: 4,
    title: 'Bet with a reason',
    icon: 'zap',
    body: 'Bet to get called by worse hands, or to make better hands fold. Not just because it is your turn.',
  },
  {
    n: 5,
    title: 'Mind the pot size',
    icon: 'sparkles',
    body: 'Size bets relative to the pot. Half to three-quarters of the pot is a good default.',
  },
  {
    n: 6,
    title: 'Fold when beaten',
    icon: 'close',
    body: 'A good fold saves more chips than a lucky call wins. It is fine to let a hand go.',
  },
  {
    n: 7,
    title: 'Take your time',
    icon: 'help',
    body: 'Use your timer. Rushed decisions are the most common beginner leak.',
  },
  {
    n: 8,
    title: 'Play-money first',
    icon: 'offline',
    body: 'Practise with play chips and bots before bigger tables. Chips and Whuffies have no cash value.',
  },
];

export interface PracticeAction {
  label: string;
  highlighted: boolean;
  danger?: boolean;
}

export const PRACTICE_STEPS: {
  n: 1 | 2 | 3;
  street: string;
  context: string;
  coach: string;
  board: string[];
  pot: number;
  hero: string[];
  actions: PracticeAction[];
}[] = [
  {
    n: 1,
    street: 'Preflop',
    context: 'You have A♥ J♥ on the button. Two players called the big blind of 10.',
    coach: 'A-J suited is a strong hand in late position. Raise to 30.',
    board: [],
    pot: 35,
    hero: ['Ah', 'Jh'],
    actions: [
      { label: 'Fold', highlighted: false, danger: true },
      { label: 'Call 10', highlighted: false },
      { label: 'Raise to 30', highlighted: true },
    ],
  },
  {
    n: 2,
    street: 'Flop',
    context: 'Flop A♣ 7♦ 2♠. One player called your raise and checks to you.',
    coach: 'You hit top pair with a good kicker. Bet 40, about half the pot.',
    board: ['Ac', '7d', '2s'],
    pot: 70,
    hero: ['Ah', 'Jh'],
    actions: [
      { label: 'Check', highlighted: false },
      { label: 'Bet 40', highlighted: true },
      { label: 'All-in', highlighted: false },
    ],
  },
  {
    n: 3,
    street: 'Turn',
    context: 'Turn K♠. Your opponent bets 60 into a pot of 150.',
    coach: 'A king is a scare card, but you likely still have the best hand. Call 60.',
    board: ['Ac', '7d', '2s', 'Ks'],
    pot: 150,
    hero: ['Ah', 'Jh'],
    actions: [
      { label: 'Fold', highlighted: false, danger: true },
      { label: 'Call 60', highlighted: true },
      { label: 'Raise', highlighted: false },
    ],
  },
];

export const PRACTICE_STREETS = ['Preflop', 'Flop', 'Turn', 'Done'] as const;

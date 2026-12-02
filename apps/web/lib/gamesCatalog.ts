import { isGameVisible, type GameCatalogConfig, type GameCatalogId } from '@poker/protocol';
import { gadhaLadanGame } from './gadhaLadan/descriptor';
import { teenPattiGame } from './teenpatti/descriptor';

/** The Games section (formerly "Arcade"): casual, play-money-only games next to Hold'em. */

export type GameCategory = 'board' | 'cards-memory';
export type GameFilter = 'all' | GameCategory;

export type GameEntry = {
  id: GameCatalogId;
  title: string;
  href: string;
  badge: 'Board' | 'Memory' | 'Cards';
  category: GameCategory;
  description: string;
  meta: readonly [string, string];
  rules: readonly string[];
};

export const GAMES: readonly GameEntry[] = [
  {
    id: 'ludo',
    title: 'Ludo',
    href: '/ludo',
    badge: 'Board',
    category: 'board',
    description: 'Roll sixes, race all four tokens home, and knock rivals back to base.',
    meta: ['2–4 players', 'vs Bots & Friends'],
    rules: [
      'Roll a 6 to bring a token out of base.',
      'Move tokens clockwise by the number you roll; a 6 earns another roll.',
      'Land on a rival token to send it back to base (safe squares excepted).',
      'First player to bring all four tokens home wins.',
    ],
  },
  {
    id: 'snakes-ladders',
    title: 'Snakes & Ladders',
    href: '/snakes',
    badge: 'Board',
    category: 'board',
    description: 'Climb ladders, dodge snakes, and sprint to square 100 in fast rounds.',
    meta: ['2–4 players', 'Quick Board'],
    rules: [
      'Take turns rolling the die and moving your token forward.',
      'Land at the foot of a ladder to climb up it.',
      'Land on a snake’s head to slide down to its tail.',
      'First to reach square 100 wins.',
    ],
  },
  {
    id: 'memory-match',
    title: 'Memory Match',
    href: '/memory',
    badge: 'Memory',
    category: 'cards-memory',
    description: 'Flip cards to spot matching pairs in the fewest turns and beat your streak.',
    meta: ['1–2 players', 'Solo & Pass & Play'],
    rules: [
      'Flip two cards on your turn.',
      'A matching pair stays face up and scores — and you go again.',
      'No match? Both cards flip back and the turn passes.',
      'Most pairs when the grid is cleared wins.',
    ],
  },
  {
    id: 'court-piece',
    title: 'Court Piece',
    href: '/court-piece',
    badge: 'Cards',
    category: 'cards-memory',
    description: 'Partner up opposite your teammate, call trump, and win 7 of 13 tricks.',
    meta: ['4 players · 2v2', 'Classic & Hokm'],
    rules: [
      'Four players in two teams; partners sit opposite.',
      'One player calls trump (rang) after seeing their cards.',
      'Follow the suit led if you can; otherwise cut with trump.',
      'Take 7 of 13 tricks to win the deal — all 13 is a Court!',
    ],
  },
  gadhaLadanGame,
  teenPattiGame,
] as const;

export const GAME_FILTERS: { id: GameFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'board', label: 'Board' },
  { id: 'cards-memory', label: 'Cards' },
];

export function visibleGames(
  config: GameCatalogConfig,
  games: readonly GameEntry[] = GAMES,
): GameEntry[] {
  return games.filter((g) => isGameVisible(config, g.id));
}

export function filterGames(filter: GameFilter, games: readonly GameEntry[] = GAMES): GameEntry[] {
  return filter === 'all' ? [...games] : games.filter((g) => g.category === filter);
}

export function filterCount(filter: GameFilter, games: readonly GameEntry[] = GAMES): number {
  return filterGames(filter, games).length;
}

/** Routes that belong to the Games section (the landing page plus each game and its tables). */
export function isGamesPath(pathname: string): boolean {
  return ['/games', '/ludo', '/snakes', '/memory', '/court-piece', '/gadha-ladan', '/teen-patti'].some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

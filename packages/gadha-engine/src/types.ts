export const SEAT_COUNT = 4;
export const CARDS_PER_HAND = 13;
/** Human turn clock. Bots act on a short delay of their own. */
export const DEFAULT_TURN_TIME_MS = 20_000;

export const SUITS = ['s', 'h', 'd', 'c'] as const;
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] as const;

export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];
/** Two-character code, same shape as the other card games: `As`, `Td`, `2h`. */
export type Card = `${Rank}${Suit}`;

export const ACE_OF_SPADES: Card = 'As';

export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type BotLevel = BotDifficulty | 'mixed';

export type Phase = 'playing' | 'finished';

export interface SeatState {
  seat: number;
  name: string;
  isBot: boolean;
  difficulty: BotDifficulty | null;
  hand: Card[];
  safe: boolean;
  /** 1-based finish among players who emptied. Null for the Gadha and for anyone still in. */
  safePlace: number | null;
  cardsPickedUp: number;
  /** Suits this seat has already failed to follow. */
  voids: Suit[];
}

export interface TrickPlay {
  seat: number;
  card: Card;
  thulla: boolean;
}

export interface RoundOutcome {
  round: number;
  leadSuit: Suit;
  plays: TrickPlay[];
  kind: 'discard' | 'thulla';
  winnerSeat: number;
  pile: Card[];
  thullaSeat: number | null;
  newlySafe: number[];
  nextLeader: number | null;
  summary: string;
}

export interface LogLine {
  tone: 'info' | 'play' | 'discard' | 'thulla' | 'safe' | 'gadha';
  text: string;
}

export interface GadhaState {
  seats: [SeatState, SeatState, SeatState, SeatState];
  turn: number | null;
  leadSuit: Suit | null;
  plays: TrickPlay[];
  /** Seats that held cards when this round started, in clockwise play order. */
  roundSeats: number[];
  round: number;
  /** True until the opening ace of spades has been played. */
  mustLeadAce: boolean;
  phase: Phase;
  gadhaSeat: number | null;
  noGadha: boolean;
  lastRound: RoundOutcome | null;
  log: LogLine[];
  thullaCount: number;
  discarded: Card[];
}

export type PlayResult =
  | { ok: true; state: GadhaState }
  | { ok: false; error: string; state: GadhaState };

export interface BeginDealOpts {
  hands: readonly [readonly Card[], readonly Card[], readonly Card[], readonly Card[]];
  names: readonly [string, string, string, string];
  humanSeat?: number;
  difficulties?: readonly [
    BotDifficulty | null,
    BotDifficulty | null,
    BotDifficulty | null,
    BotDifficulty | null,
  ];
  /**
   * Per seat. When set, this overrides the single `humanSeat` split so a table
   * can seat any mix of humans and bots.
   */
  isBot?: readonly [boolean, boolean, boolean, boolean];
  /** When true, the seat holding A♠ must open with it. Tests can turn this off. */
  openingAce?: boolean;
  /** First leader when `openingAce` is false. Ignored while the ace must open. */
  leader?: number;
}

export interface CreateDealOpts {
  names?: readonly [string, string, string, string];
  humanSeat?: number;
  botLevel?: BotLevel;
  rng?: () => number;
}

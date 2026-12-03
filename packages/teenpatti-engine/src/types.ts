import type { Card } from './cards.js';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
export const SEAT_COUNT = 6;
/** Host picks one of these boots. Play stays inside table stacks. */
export const BOOTS = [10, 20, 50, 100] as const;
export const DEFAULT_TURN_MS = 20_000;
/** Stack a player sits down with, in boots. */
export const BUY_IN_BOOTS = 100;

export type BootAmount = (typeof BOOTS)[number];
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type Phase = 'lobby' | 'betting' | 'sideshow' | 'result';
export type SeatStatus = 'empty' | 'seated';

export function isBootAmount(value: number): value is BootAmount {
  return (BOOTS as readonly number[]).includes(value);
}

export interface SeatState {
  seat: number;
  userId: string | null;
  name: string | null;
  isBot: boolean;
  ready: boolean;
  status: SeatStatus;
  /** Chips on the table. A new seat starts at boot × BUY_IN_BOOTS. */
  stack: number;
  cards: Card[];
  /** Looking is optional and permanent for the hand. */
  seen: boolean;
  inHand: boolean;
  packed: boolean;
  putIn: number;
  /** Blind bets this hand, used so bots look after a couple of them. */
  blindBets: number;
  lastAction: string | null;
  botDifficulty?: BotDifficulty;
}

export interface SideshowOffer {
  asker: number;
  target: number;
  paid: number;
}

export interface RevealedHand {
  seat: number;
  name: string;
  cards: Card[];
  label: string;
  winner: boolean;
}

export interface HandResult {
  winnerSeat: number;
  winnerName: string;
  pot: number;
  kind: 'show' | 'unshown';
  /** Exact tie. The player who did not ask for the show takes the pot. */
  tie: boolean;
  hands: RevealedHand[];
}

export interface TeenpattiConfig {
  boot: BootAmount;
  /** 0 disables the room timer. The default hand uses 20 seconds. */
  turnTimeMs: number;
  botDifficulty: BotDifficulty;
}

export interface TeenpattiState {
  matchId: string;
  phase: Phase;
  config: TeenpattiConfig;
  seats: SeatState[];
  /** -1 until the first deal. */
  dealer: number;
  toAct: number | null;
  pot: number;
  /** Current stake S. A blind bet pays S. A seen bet pays 2S. */
  stake: number;
  handNumber: number;
  sideshow: SideshowOffer | null;
  result: HandResult | null;
  actionSeq: number;
  seed: number;
}

export interface LegalActions {
  look: boolean;
  blind: boolean;
  chaal: boolean;
  pack: boolean;
  sideshow: boolean;
  show: boolean;
  answerSideshow: boolean;
  blindCost: number;
  chaalCost: number;
  showCost: number;
  sideshowCost: number;
  sideshowTarget: number | null;
}

export type SeatAction =
  | { type: 'look' }
  | { type: 'blind' }
  | { type: 'chaal' }
  | { type: 'pack' }
  | { type: 'sideshow' }
  | { type: 'sideshow_answer'; accept: boolean }
  | { type: 'show' };

export interface ApplyResult {
  ok: boolean;
  state: TeenpattiState;
  error?: string;
}

export interface SitOpts {
  userId: string;
  name: string;
  isBot?: boolean;
  botDifficulty?: BotDifficulty;
}

export interface CreateMatchOpts {
  matchId: string;
  boot?: BootAmount;
  turnTimeMs?: number;
  botDifficulty?: BotDifficulty;
  seed?: number;
}

export interface DealOpts {
  /** Dealt in seat order, left of the dealer, one card at a time. */
  deck?: Card[];
}

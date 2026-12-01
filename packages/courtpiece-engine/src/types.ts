import type { Card, Suit } from './cards.js';

export const SEAT_COUNT = 4;
export const DEFAULT_TURN_TIME_MS = 20_000;
export const HANDS_TO_WIN = 7;
export const CARDS_PER_HAND = 13;
export const HOKM_PREVIEW = 5;

/**
 * - classic / classic_full / hokm: all 13 tricks are played, most tricks wins the deal.
 * - single_sir: tricks count as soon as they're won; first team to 7 takes the deal.
 *   Court = the first 7 tricks in a row (7–0).
 * - double_sir: tricks pile up in the middle until one player wins 2 in a row, then
 *   that player's team collects the whole pile. First to 7 collected takes the deal,
 *   unless the other team has none yet — then play continues for a Court (all 13).
 */
export type RulesVariant = 'classic' | 'classic_full' | 'hokm' | 'single_sir' | 'double_sir';
export const RULES_VARIANTS: readonly RulesVariant[] = [
  'classic',
  'classic_full',
  'hokm',
  'single_sir',
  'double_sir',
];
export type MatchLength = 'best_of_5' | 'best_of_7' | 'best_of_9' | 'first_to_court';
export const MATCH_LENGTHS: readonly MatchLength[] = [
  'best_of_5',
  'best_of_7',
  'best_of_9',
  'first_to_court',
];
/** Mirrors the shared protocol BotDifficulty ('easy' | 'medium' | 'hard'). */
export type BotDifficulty = 'easy' | 'medium' | 'hard';
/** Tricks a team needs to take a Sir deal. */
export const SIR_TRICKS_TO_WIN = 7;
/** Chip multiplier for a court (design: "4× stake"). */
export const COURT_STAKE_MULTIPLIER = 4;
export type MatchPhase =
  | 'lobby'
  | 'choosing_trump'
  | 'playing'
  | 'between_hands'
  | 'finished';
export type SeatStatus = 'empty' | 'seated';
/** Team 0 = seats 0+2, Team 1 = seats 1+3 */
export type TeamId = 0 | 1;

export interface SeatState {
  seat: number;
  userId: string | null;
  name: string | null;
  isBot: boolean;
  ready: boolean;
  status: SeatStatus;
  hand: Card[];
  tricksThisHand: number;
  /** Bots only: how strongly this seat plays (defaults to config.botDifficulty). */
  botDifficulty?: BotDifficulty;
}

export interface TrickPlay {
  seat: number;
  card: Card;
}

export interface CourtpieceConfig {
  rulesVariant: RulesVariant;
  /** 0 = no turn timer. */
  turnTimeMs: number;
  handsToWin: number;
  /** Set for Sir tables; legacy variants use handsToWin directly. */
  matchLength: MatchLength | null;
  /** Chips per deal (each winner +stake, each loser −stake; court × COURT_STAKE_MULTIPLIER). 0 = no chips. */
  stakePerDeal: number;
  botDifficulty: BotDifficulty;
}

export interface TrickRecord {
  /** 1-based trick number within the deal. */
  trick: number;
  plays: TrickPlay[];
  winner: number;
  /** Tricks credited to the winner's team by this trick (Double Sir pile; 0 while it waits). */
  collected: number;
  /** Seats that trumped in (void in the led suit). */
  cuts: number[];
}

export interface DealRecord {
  handNumber: number;
  variant: RulesVariant;
  dealer: number;
  callerSeat: number | null;
  trump: Suit | null;
  tricks: [number, number];
  winningTeam: TeamId;
  court: boolean;
  handsAwarded: number;
  /** Stake multiplier applied (1, or COURT_STAKE_MULTIPLIER for a court; 0 when no stake). */
  stakeMultiplier: number;
  trickLog: TrickRecord[];
}

export interface SeatMatchStats {
  tricks: number;
  /** Double Sir: times this seat collected the pile with 2 in a row. */
  pickups: number;
  cuts: number;
  trumpCalls: number;
  trumpCallsWon: number;
  /** Net chips this match (stake ledger; settlement is the host's job). */
  chips: number;
}

export interface LastTrickView {
  plays: TrickPlay[];
  winner: number;
  collected: number;
}

/** Result of the hand just scored (shown during between_hands). */
export interface LastHandResult {
  winningTeam: TeamId;
  handsAwarded: number;
  tricks: [number, number];
  court?: boolean;
  stakeMultiplier?: number;
}

export interface CourtpieceState {
  matchId: string;
  phase: MatchPhase;
  config: CourtpieceConfig;
  seats: SeatState[];
  /** Seat that dealt this hand (classic) / reference for lead. */
  dealer: number;
  /** Hokm only: current hakem seat. */
  hakem: number | null;
  trumpSetter: number | null;
  trump: Suit | null;
  currentTrick: TrickPlay[];
  trickLeader: number | null;
  toAct: number | null;
  /** Hands won by team 0 and team 1. */
  teamHands: [number, number];
  handNumber: number;
  /** Winning team when finished. */
  winnerTeam: TeamId | null;
  /** Set after a hand scores until the next hand begins. */
  lastHand: LastHandResult | null;
  /** Remaining undealt cards (hokm after 5-card preview). */
  undealt: Card[];
  /** Double Sir: tricks waiting in the middle. */
  pile: number;
  /** Double Sir: seat on a winning streak and its length (since the last pickup). */
  streakSeat: number | null;
  streakCount: number;
  /** Most recently completed trick (stays visible until the next one completes). */
  lastTrick: LastTrickView | null;
  /** Tricks of the deal in progress. */
  trickLog: TrickRecord[];
  /** Every scored deal this match. */
  deals: DealRecord[];
  courts: [number, number];
  stats: SeatMatchStats[];
  /** Fixed at match start: stake > 0 and no bots seated. */
  stakesLive: boolean;
  actionSeq: number;
  version: number;
}

export type CourtpieceEvent =
  | { type: 'seated'; seat: number; userId: string; name: string; isBot: boolean }
  | { type: 'stood'; seat: number }
  | { type: 'ready'; seat: number; ready: boolean }
  | { type: 'match_started'; handNumber: number }
  | { type: 'hand_started'; handNumber: number; dealer: number; hakem: number | null }
  | { type: 'trump_set'; suit: Suit; bySeat: number }
  | { type: 'turn'; seat: number }
  | { type: 'card_played'; seat: number; card: Card }
  | { type: 'trick_won'; seat: number; team: TeamId }
  | { type: 'pile_collected'; seat: number; team: TeamId; count: number }
  | {
      type: 'hand_scored';
      winningTeam: TeamId;
      handsAwarded: number;
      tricks: [number, number];
      court: boolean;
      stakeMultiplier: number;
    }
  | { type: 'won'; team: TeamId };

export interface ApplyResult {
  state: CourtpieceState;
  events: CourtpieceEvent[];
  ok: boolean;
  error?: string;
}

export interface CreateMatchOpts {
  matchId?: string;
  rulesVariant: RulesVariant;
  turnTimeMs?: number;
  handsToWin?: number;
  matchLength?: MatchLength;
  stakePerDeal?: number;
  botDifficulty?: BotDifficulty;
  shuffle?: <T>(arr: T[]) => T[];
}

export interface SitOpts {
  bot?: boolean;
  botDifficulty?: BotDifficulty;
}

/** first_to_court: the match also ends if a team somehow wins this many deals first. */
export const FIRST_TO_COURT_DEAL_CAP = 99;

export function isSirVariant(v: RulesVariant): v is 'single_sir' | 'double_sir' {
  return v === 'single_sir' || v === 'double_sir';
}

/** Deals a team must win for the match. first_to_court has no deal target. */
export function dealsToWin(length: MatchLength): number {
  switch (length) {
    case 'best_of_5':
      return 3;
    case 'best_of_7':
      return 4;
    case 'best_of_9':
      return 5;
    case 'first_to_court':
      return FIRST_TO_COURT_DEAL_CAP;
  }
}

export function emptySeatStats(): SeatMatchStats {
  return { tricks: 0, pickups: 0, cuts: 0, trumpCalls: 0, trumpCallsWon: 0, chips: 0 };
}

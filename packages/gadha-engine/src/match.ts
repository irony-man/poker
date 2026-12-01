import { defaultShuffle, fullDeck, isCard } from './cards.js';
import { beginDeal, cloneState, playCard as playDeal } from './rules.js';
import {
  CARDS_PER_HAND,
  DEFAULT_TURN_TIME_MS,
  SEAT_COUNT,
  type BotDifficulty,
  type BotLevel,
  type Card,
  type GadhaState,
} from './types.js';

const BOT_PREFIX = 'bot:';
const BOT_CYCLE: readonly BotDifficulty[] = ['easy', 'medium', 'hard'];

export type SeatStatus = 'empty' | 'seated';

export interface RosterSeat {
  seat: number;
  userId: string | null;
  name: string | null;
  isBot: boolean;
  ready: boolean;
  status: SeatStatus;
  botDifficulty: BotDifficulty | null;
  /** Human who may still take this seat back after a disconnect. */
  coveredUserId: string | null;
  coveredName: string | null;
}

export interface GadhaMatchConfig {
  turnTimeMs: number;
  botLevel: BotLevel;
}

export interface GadhaMatchState {
  matchId: string;
  phase: 'lobby' | 'playing' | 'finished';
  paused: boolean;
  config: GadhaMatchConfig;
  roster: [RosterSeat, RosterSeat, RosterSeat, RosterSeat];
  /** Null in the lobby. Kept after the deal ends so the result can be shown. */
  deal: GadhaState | null;
  actionSeq: number;
  version: number;
}

export interface GadhaApplyResult {
  state: GadhaMatchState;
  ok: boolean;
  error?: string;
}

export interface SitOpts {
  bot?: boolean;
  botDifficulty?: BotDifficulty;
}

export interface StartMatchOpts {
  shuffle?: <T>(arr: T[]) => T[];
  hands?: readonly [readonly Card[], readonly Card[], readonly Card[], readonly Card[]];
  /** Production deals always open with the ace of spades. Tests can turn that off. */
  openingAce?: boolean;
  leader?: number;
}

function fail(state: GadhaMatchState, error: string): GadhaApplyResult {
  return { state, ok: false, error };
}

function emptyRosterSeat(seat: number): RosterSeat {
  return {
    seat,
    userId: null,
    name: null,
    isBot: false,
    ready: false,
    status: 'empty',
    botDifficulty: null,
    coveredUserId: null,
    coveredName: null,
  };
}

function cloneMatch(state: GadhaMatchState): GadhaMatchState {
  return {
    ...state,
    config: { ...state.config },
    roster: state.roster.map((seat) => ({ ...seat })) as GadhaMatchState['roster'],
    deal: state.deal ? cloneState(state.deal) : null,
  };
}

function bump(state: GadhaMatchState): void {
  state.version += 1;
  state.actionSeq += 1;
}

function inLobbyOrFinished(state: GadhaMatchState): boolean {
  return state.phase === 'lobby' || state.phase === 'finished';
}

function isBotUser(userId: string, opts?: SitOpts): boolean {
  return !!opts?.bot || userId.startsWith(BOT_PREFIX);
}

function humansReady(state: GadhaMatchState): boolean {
  const seated = state.roster.filter((seat) => seat.status === 'seated');
  if (seated.length < SEAT_COUNT) return false;
  return seated.every((seat) => seat.isBot || seat.ready);
}

function clearHumanReady(state: GadhaMatchState): void {
  for (const seat of state.roster) {
    if (seat.status !== 'seated') continue;
    seat.ready = seat.isBot;
  }
}

/** Easy, medium, or hard for every bot. Mixed gives one of each, then a random style. */
export function difficultyForBot(
  level: BotLevel,
  index: number,
  rng: () => number = Math.random,
): BotDifficulty {
  if (level === 'easy' || level === 'medium' || level === 'hard') return level;
  if (index >= 0 && index < BOT_CYCLE.length) return BOT_CYCLE[index]!;
  const pick = Math.min(BOT_CYCLE.length - 1, Math.floor(rng() * BOT_CYCLE.length));
  return BOT_CYCLE[pick]!;
}

export function createMatch(opts: {
  matchId?: string;
  turnTimeMs?: number;
  botLevel?: BotLevel;
} = {}): GadhaMatchState {
  const turnTimeMs = opts.turnTimeMs ?? DEFAULT_TURN_TIME_MS;
  if (!Number.isFinite(turnTimeMs) || turnTimeMs < 0) {
    throw new Error('turnTimeMs must be 0 (off) or a positive number');
  }
  const botLevel = opts.botLevel ?? 'mixed';
  if (botLevel !== 'easy' && botLevel !== 'medium' && botLevel !== 'hard' && botLevel !== 'mixed') {
    throw new Error('Invalid botLevel');
  }
  const roster = [0, 1, 2, 3].map(emptyRosterSeat) as GadhaMatchState['roster'];
  return {
    matchId: opts.matchId ?? '',
    phase: 'lobby',
    paused: false,
    config: { turnTimeMs, botLevel },
    roster,
    deal: null,
    actionSeq: 0,
    version: 0,
  };
}

export function sit(
  state: GadhaMatchState,
  seat: number,
  userId: string,
  name: string,
  opts?: SitOpts,
): GadhaApplyResult {
  if (!inLobbyOrFinished(state)) return fail(state, 'Cannot sit during a match');
  if (seat < 0 || seat >= SEAT_COUNT) return fail(state, 'Invalid seat');
  const next = cloneMatch(state);
  const player = next.roster[seat]!;
  if (player.status !== 'empty') return fail(state, 'Seat taken');
  if (next.roster.some((other) => other.userId === userId || other.coveredUserId === userId)) {
    return fail(state, 'Already seated');
  }
  const bot = isBotUser(userId, opts);
  player.userId = userId;
  player.name = name;
  player.isBot = bot;
  player.ready = bot;
  player.status = 'seated';
  player.botDifficulty = bot ? (opts?.botDifficulty ?? difficultyForBot(next.config.botLevel, seat)) : null;
  player.coveredUserId = null;
  player.coveredName = null;
  bump(next);
  return { state: next, ok: true };
}

export function stand(state: GadhaMatchState, seat: number): GadhaApplyResult {
  if (!inLobbyOrFinished(state)) return fail(state, 'Cannot stand during a match');
  if (seat < 0 || seat >= SEAT_COUNT) return fail(state, 'Invalid seat');
  const next = cloneMatch(state);
  const player = next.roster[seat];
  if (!player || player.status === 'empty') return fail(state, 'Empty seat');
  next.roster[seat] = emptyRosterSeat(seat);
  bump(next);
  return { state: next, ok: true };
}

export function setReady(state: GadhaMatchState, seat: number, ready: boolean): GadhaApplyResult {
  if (!inLobbyOrFinished(state)) return fail(state, 'Ready only in the lobby');
  const next = cloneMatch(state);
  const player = next.roster[seat];
  if (!player || player.status !== 'seated') return fail(state, 'Empty seat');
  if (player.isBot) return fail(state, 'Bots are always ready');
  player.ready = ready;
  bump(next);
  return { state: next, ok: true };
}

function syncDealControl(deal: GadhaState, roster: readonly RosterSeat[]): GadhaState {
  const next = cloneState(deal);
  for (const seat of roster) {
    const played = next.seats[seat.seat];
    if (!played) continue;
    played.isBot = seat.isBot;
    played.difficulty = seat.isBot ? seat.botDifficulty : null;
    if (seat.name) played.name = seat.name;
  }
  return next;
}

export function startMatch(state: GadhaMatchState, opts?: StartMatchOpts): GadhaApplyResult {
  if (state.phase === 'playing') return fail(state, 'Match already in progress');
  if (!humansReady(state)) return fail(state, 'Need 4 players, and every human must be ready');
  const names = state.roster.map((seat) => seat.name ?? `Seat ${seat.seat + 1}`) as [
    string,
    string,
    string,
    string,
  ];
  const isBot = state.roster.map((seat) => seat.isBot) as [boolean, boolean, boolean, boolean];
  const difficulties = state.roster.map((seat) => seat.botDifficulty) as [
    BotDifficulty | null,
    BotDifficulty | null,
    BotDifficulty | null,
    BotDifficulty | null,
  ];
  let hands = opts?.hands;
  if (!hands) {
    const deck = (opts?.shuffle ?? defaultShuffle)(fullDeck());
    hands = [0, 1, 2, 3].map((seat) =>
      deck.slice(seat * CARDS_PER_HAND, (seat + 1) * CARDS_PER_HAND),
    ) as [Card[], Card[], Card[], Card[]];
  }
  let deal: GadhaState;
  try {
    deal = beginDeal({
      hands,
      names,
      isBot,
      difficulties,
      openingAce: opts?.openingAce !== false,
      leader: opts?.leader,
    });
  } catch (err) {
    return fail(state, err instanceof Error ? err.message : 'Could not deal');
  }
  const next = cloneMatch(state);
  clearHumanReady(next);
  next.phase = deal.phase === 'finished' ? 'finished' : 'playing';
  next.paused = false;
  next.deal = syncDealControl(deal, next.roster);
  bump(next);
  return { state: next, ok: true };
}

export function setPaused(state: GadhaMatchState, paused: boolean): GadhaApplyResult {
  if (state.phase !== 'playing') return fail(state, 'Pause only during a deal');
  const next = cloneMatch(state);
  next.paused = paused;
  bump(next);
  return { state: next, ok: true };
}

export function playMatchCard(
  state: GadhaMatchState,
  seat: number,
  card: Card,
  seq?: number,
): GadhaApplyResult {
  if (seq !== undefined && seq !== state.actionSeq) return fail(state, 'Stale action');
  if (state.paused) return fail(state, 'The table is paused');
  if (state.phase !== 'playing' || !state.deal) return fail(state, 'Not accepting plays');
  if (!isCard(card)) return fail(state, 'Invalid card');
  const played = playDeal(state.deal, seat, card);
  if (!played.ok) return fail(state, played.error);
  const next = cloneMatch(state);
  next.deal = played.state;
  if (played.state.phase === 'finished') {
    next.phase = 'finished';
    next.paused = false;
    clearHumanReady(next);
  }
  bump(next);
  return { state: next, ok: true };
}

/** Swap a disconnected human for a bot and remember who can reclaim the seat. */
export function coverSeat(
  state: GadhaMatchState,
  seat: number,
  botUserId: string,
  botName: string,
  difficulty: BotDifficulty,
): GadhaApplyResult {
  if (state.phase !== 'playing') return fail(state, 'No deal in progress');
  if (seat < 0 || seat >= SEAT_COUNT) return fail(state, 'Invalid seat');
  const next = cloneMatch(state);
  const player = next.roster[seat];
  if (!player || player.status !== 'seated' || player.isBot) return fail(state, 'No human in that seat');
  player.coveredUserId = player.userId;
  player.coveredName = player.name;
  player.userId = botUserId;
  player.name = botName;
  player.isBot = true;
  player.ready = true;
  player.botDifficulty = difficulty;
  if (next.deal) next.deal = syncDealControl(next.deal, next.roster);
  bump(next);
  return { state: next, ok: true };
}

export function reclaimSeat(
  state: GadhaMatchState,
  seat: number,
  userId: string,
  name: string,
): GadhaApplyResult {
  if (seat < 0 || seat >= SEAT_COUNT) return fail(state, 'Invalid seat');
  const next = cloneMatch(state);
  const player = next.roster[seat];
  if (!player || player.coveredUserId !== userId) return fail(state, 'That seat is not held for you');
  if (next.roster.some((other) => other.seat !== seat && other.userId === userId)) {
    return fail(state, 'Already seated');
  }
  player.userId = userId;
  player.name = player.coveredName || name;
  player.isBot = false;
  player.botDifficulty = null;
  player.coveredUserId = null;
  player.coveredName = null;
  if (next.deal) next.deal = syncDealControl(next.deal, next.roster);
  bump(next);
  return { state: next, ok: true };
}

/** The reclaim window closed. The bot keeps the seat. */
export function releaseCover(state: GadhaMatchState, seat: number): GadhaApplyResult {
  if (seat < 0 || seat >= SEAT_COUNT) return fail(state, 'Invalid seat');
  const next = cloneMatch(state);
  const player = next.roster[seat];
  if (!player || !player.coveredUserId) return fail(state, 'No one is waiting on that seat');
  player.coveredUserId = null;
  player.coveredName = null;
  bump(next);
  return { state: next, ok: true };
}

/** Humans who emptied their hand. The Gadha is not included. Bots are not included. */
export function safeHumanIds(state: GadhaMatchState): string[] {
  if (state.phase !== 'finished' || !state.deal) return [];
  const ids: string[] = [];
  for (const seat of state.roster) {
    if (seat.status !== 'seated' || seat.isBot || !seat.userId) continue;
    if (seat.userId.startsWith(BOT_PREFIX)) continue;
    if (state.deal.seats[seat.seat]?.safe) ids.push(seat.userId);
  }
  return ids;
}

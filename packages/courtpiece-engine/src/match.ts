import type { Card, Suit } from './cards.js';
import { cardEquals } from './cards.js';
import {
  clearHands,
  cloneState,
  completeDealAfterTrump,
  cutSeats,
  sirDealDecided,
  dealFull,
  dealHokmPreview,
  defaultShuffle,
  emptySeat,
  isLegalPlay,
  legalCards,
  nextSeat,
  scoreHand,
  seatedSeats,
  teamOf,
  trickWinner,
} from './rules.js';
import {
  DEFAULT_TURN_TIME_MS,
  HANDS_TO_WIN,
  MATCH_LENGTHS,
  RULES_VARIANTS,
  SEAT_COUNT,
  dealsToWin,
  emptySeatStats,
  isSirVariant,
  type ApplyResult,
  type BotDifficulty,
  type CourtpieceConfig,
  type DealRecord,
  type MatchLength,
  type RulesVariant,
  type CourtpieceEvent,
  type CourtpieceState,
  type CreateMatchOpts,
  type SitOpts,
} from './types.js';

const BOT_PREFIX = 'bot:';

function fail(state: CourtpieceState, error: string): ApplyResult {
  return { state, events: [], ok: false, error };
}

function bump(state: CourtpieceState): void {
  state.version += 1;
  state.actionSeq += 1;
}

function checkSeq(state: CourtpieceState, seq?: number): string | null {
  if (seq !== undefined && seq !== state.actionSeq) return 'Stale action';
  return null;
}

function inLobbyOrFinished(state: CourtpieceState): boolean {
  return state.phase === 'lobby' || state.phase === 'finished';
}

function canSetReady(state: CourtpieceState): boolean {
  return inLobbyOrFinished(state) || state.phase === 'between_hands';
}

function isBotUserId(userId: string, opts?: SitOpts): boolean {
  return !!opts?.bot || userId.startsWith(BOT_PREFIX);
}

function humansAllReady(state: CourtpieceState): boolean {
  const seated = seatedSeats(state);
  if (seated.length < SEAT_COUNT) return false;
  return seated.every((s) => s.isBot || s.ready);
}

function clearHumanReady(s: CourtpieceState): void {
  for (const seat of s.seats) {
    if (seat.status === 'seated' && !seat.isBot) seat.ready = false;
    if (seat.status === 'seated' && seat.isBot) seat.ready = true;
  }
}

const BOT_DIFFICULTIES: readonly BotDifficulty[] = ['easy', 'medium', 'hard'];

/** Validate and normalise table rules (shared by createMatch and configure). */
export function buildConfig(opts: {
  rulesVariant: RulesVariant;
  turnTimeMs?: number;
  handsToWin?: number;
  matchLength?: MatchLength | null;
  stakePerDeal?: number;
  botDifficulty?: BotDifficulty;
}): CourtpieceConfig {
  const { rulesVariant } = opts;
  if (!RULES_VARIANTS.includes(rulesVariant)) throw new Error('Invalid rulesVariant');
  const turnTimeMs = opts.turnTimeMs ?? DEFAULT_TURN_TIME_MS;
  if (!Number.isFinite(turnTimeMs) || turnTimeMs < 0) {
    throw new Error('turnTimeMs must be 0 (off) or a positive number');
  }
  let matchLength: MatchLength | null = opts.matchLength ?? null;
  if (matchLength == null && isSirVariant(rulesVariant) && opts.handsToWin == null) {
    matchLength = 'best_of_7';
  }
  if (matchLength != null && !MATCH_LENGTHS.includes(matchLength)) {
    throw new Error('Invalid matchLength');
  }
  const handsToWin =
    matchLength != null ? dealsToWin(matchLength) : (opts.handsToWin ?? HANDS_TO_WIN);
  if (!Number.isInteger(handsToWin) || handsToWin <= 0) throw new Error('Invalid handsToWin');
  const stakePerDeal = opts.stakePerDeal ?? 0;
  if (!Number.isInteger(stakePerDeal) || stakePerDeal < 0) {
    throw new Error('stakePerDeal must be a non-negative integer');
  }
  const botDifficulty = opts.botDifficulty ?? 'medium';
  if (!BOT_DIFFICULTIES.includes(botDifficulty)) throw new Error('Invalid botDifficulty');
  return { rulesVariant, turnTimeMs, handsToWin, matchLength, stakePerDeal, botDifficulty };
}

export function createMatch(opts: CreateMatchOpts): CourtpieceState {
  const config = buildConfig(opts);
  const seats = [];
  for (let i = 0; i < SEAT_COUNT; i++) seats.push(emptySeat(i));
  return {
    matchId: opts.matchId ?? '',
    phase: 'lobby',
    config,
    seats,
    dealer: 0,
    hakem: null,
    trumpSetter: null,
    trump: null,
    currentTrick: [],
    trickLeader: null,
    toAct: null,
    teamHands: [0, 0],
    handNumber: 0,
    winnerTeam: null,
    lastHand: null,
    undealt: [],
    pile: 0,
    streakSeat: null,
    streakCount: 0,
    lastTrick: null,
    trickLog: [],
    deals: [],
    courts: [0, 0],
    stats: seats.map(() => emptySeatStats()),
    stakesLive: false,
    actionSeq: 0,
    version: 0,
  };
}

/** Host changes table rules between matches (lobby / finished only). */
export function configure(
  state: CourtpieceState,
  patch: Partial<
    Pick<CourtpieceConfig, 'rulesVariant' | 'turnTimeMs' | 'matchLength' | 'stakePerDeal' | 'botDifficulty'>
  >,
): ApplyResult {
  if (!inLobbyOrFinished(state)) return fail(state, 'Rules can only change between matches');
  let config: CourtpieceConfig;
  try {
    const rulesVariant = patch.rulesVariant ?? state.config.rulesVariant;
    const matchLength =
      patch.matchLength !== undefined
        ? patch.matchLength
        : isSirVariant(rulesVariant)
          ? (state.config.matchLength ?? 'best_of_7')
          : state.config.matchLength;
    config = buildConfig({
      rulesVariant,
      turnTimeMs: patch.turnTimeMs ?? state.config.turnTimeMs,
      matchLength,
      handsToWin: matchLength == null ? state.config.handsToWin : undefined,
      stakePerDeal: patch.stakePerDeal ?? state.config.stakePerDeal,
      botDifficulty: patch.botDifficulty ?? state.config.botDifficulty,
    });
  } catch (err) {
    return fail(state, err instanceof Error ? err.message : 'Invalid rules');
  }
  const s = cloneState(state);
  s.config = config;
  clearHumanReady(s);
  bump(s);
  return { state: s, events: [], ok: true };
}

/**
 * Rematch with new partners: rotate seats 1→2→3 so everyone gets a different partner
 * (seat 0 stays put). Lobby / finished only.
 */
export function swapPartners(state: CourtpieceState): ApplyResult {
  if (!inLobbyOrFinished(state)) return fail(state, 'Cannot swap partners during a match');
  const s = cloneState(state);
  const [, a, b, c] = s.seats;
  const moved = [s.seats[0]!, c!, a!, b!];
  s.seats = moved.map((seat, i) => ({ ...seat, seat: i }));
  clearHumanReady(s);
  bump(s);
  return { state: s, events: [], ok: true };
}

export function sit(
  state: CourtpieceState,
  seat: number,
  userId: string,
  name: string,
  opts?: SitOpts,
): ApplyResult {
  if (!inLobbyOrFinished(state)) return fail(state, 'Cannot sit during a match');
  const s = cloneState(state);
  const p = s.seats[seat];
  if (!p) return fail(state, 'Invalid seat');
  if (p.status !== 'empty') return fail(state, 'Seat taken');
  if (s.seats.some((x) => x.userId === userId)) return fail(state, 'Already seated');
  if (seatedSeats(s).length >= SEAT_COUNT) return fail(state, 'Table full');
  const bot = isBotUserId(userId, opts);
  p.userId = userId;
  p.name = name;
  p.isBot = bot;
  p.ready = bot;
  p.status = 'seated';
  p.hand = [];
  p.tricksThisHand = 0;
  if (bot && opts?.botDifficulty) p.botDifficulty = opts.botDifficulty;
  else delete p.botDifficulty;
  bump(s);
  return {
    state: s,
    events: [{ type: 'seated', seat, userId, name, isBot: bot }],
    ok: true,
  };
}

export function stand(state: CourtpieceState, seat: number): ApplyResult {
  if (!inLobbyOrFinished(state)) return fail(state, 'Cannot stand during a match');
  const s = cloneState(state);
  const p = s.seats[seat];
  if (!p || p.status === 'empty') return fail(state, 'Empty seat');
  s.seats[seat] = emptySeat(seat);
  bump(s);
  return { state: s, events: [{ type: 'stood', seat }], ok: true };
}

export function setReady(state: CourtpieceState, seat: number, ready: boolean): ApplyResult {
  if (!canSetReady(state)) return fail(state, 'Ready only in lobby');
  const s = cloneState(state);
  const p = s.seats[seat];
  if (!p || p.status !== 'seated') return fail(state, 'Empty seat');
  if (p.isBot) return fail(state, 'Bots are always ready');
  p.ready = ready;
  bump(s);
  return { state: s, events: [{ type: 'ready', seat, ready }], ok: true };
}

function beginHand(
  s: CourtpieceState,
  events: CourtpieceEvent[],
  shuffle: <T>(arr: T[]) => T[] = defaultShuffle,
): void {
  s.handNumber += 1;
  s.lastHand = null;
  clearHands(s);
  s.trump = null;
  s.currentTrick = [];
  s.trickLeader = null;

  s.lastTrick = null;
  const variant = s.config.rulesVariant;
  if (variant === 'hokm') {
    if (s.hakem == null) s.hakem = s.dealer;
    s.trumpSetter = s.hakem;
    dealHokmPreview(s, s.hakem, shuffle);
  } else if (isSirVariant(variant)) {
    // Rang: the player after the dealer sees 5 cards, calls trump, then leads.
    s.hakem = null;
    s.trumpSetter = nextSeat(s.dealer);
    dealHokmPreview(s, s.trumpSetter, shuffle);
  } else {
    s.hakem = null;
    s.trumpSetter = nextSeat(s.dealer);
    dealFull(s, shuffle);
  }

  s.phase = 'choosing_trump';
  s.toAct = s.trumpSetter;
  events.push({
    type: 'hand_started',
    handNumber: s.handNumber,
    dealer: s.dealer,
    hakem: s.hakem,
  });
  events.push({ type: 'turn', seat: s.toAct! });
}

export function startMatch(
  state: CourtpieceState,
  opts?: { shuffle?: CreateMatchOpts['shuffle'] },
): ApplyResult {
  if (state.phase !== 'lobby' && state.phase !== 'finished') {
    return fail(state, 'Match already in progress');
  }
  if (seatedSeats(state).length < SEAT_COUNT) return fail(state, 'Need 4 players');
  if (!humansAllReady(state)) return fail(state, 'All humans must be ready');

  const s = cloneState(state);
  const events: CourtpieceEvent[] = [];
  clearHumanReady(s);
  s.teamHands = [0, 0];
  s.handNumber = 0;
  s.winnerTeam = null;
  s.lastHand = null;
  s.dealer = 0;
  s.hakem = s.config.rulesVariant === 'hokm' ? 0 : null;
  s.deals = [];
  s.courts = [0, 0];
  // Chips only move between four humans — bot tables are always practice.
  s.stakesLive = s.config.stakePerDeal > 0 && s.seats.every((x) => !x.isBot);
  s.stats = s.seats.map(() => emptySeatStats());
  s.lastTrick = null;
  bump(s);
  events.push({ type: 'match_started', handNumber: 1 });
  beginHand(s, events, opts?.shuffle ?? defaultShuffle);
  return { state: s, events, ok: true };
}

/** After between_hands, start the next hand when all humans are ready. */
export function advanceAfterHand(
  state: CourtpieceState,
  opts?: { shuffle?: CreateMatchOpts['shuffle'] },
): ApplyResult {
  if (state.phase !== 'between_hands') return fail(state, 'Not between hands');
  if (seatedSeats(state).length < SEAT_COUNT) return fail(state, 'Need 4 players');
  if (!humansAllReady(state)) return fail(state, 'All humans must be ready');

  const s = cloneState(state);
  const events: CourtpieceEvent[] = [];
  clearHumanReady(s);
  bump(s);
  beginHand(s, events, opts?.shuffle ?? defaultShuffle);
  return { state: s, events, ok: true };
}

export function setTrump(
  state: CourtpieceState,
  seat: number,
  suit: Suit,
  seq?: number,
): ApplyResult {
  const stale = checkSeq(state, seq);
  if (stale) return fail(state, stale);
  if (state.phase !== 'choosing_trump') return fail(state, 'Not choosing trump');
  if (state.toAct !== seat || state.trumpSetter !== seat) return fail(state, 'Not your turn');
  if (suit !== 'c' && suit !== 'd' && suit !== 'h' && suit !== 's') {
    return fail(state, 'Invalid suit');
  }

  const s = cloneState(state);
  const events: CourtpieceEvent[] = [];
  s.trump = suit;
  events.push({ type: 'trump_set', suit, bySeat: seat });

  const variant = s.config.rulesVariant;
  if (variant === 'hokm' || isSirVariant(variant)) {
    completeDealAfterTrump(s);
  }
  s.stats[seat]!.trumpCalls += 1;

  const leader =
    variant === 'hokm' ? s.hakem! : isSirVariant(variant) ? seat : nextSeat(s.dealer);
  s.trickLeader = leader;
  s.toAct = leader;
  s.currentTrick = [];
  s.phase = 'playing';
  bump(s);
  events.push({ type: 'turn', seat: leader });
  return { state: s, events, ok: true };
}

function removeFromHand(hand: Card[], card: Card): boolean {
  const idx = hand.findIndex((c) => cardEquals(c, card));
  if (idx < 0) return false;
  hand.splice(idx, 1);
  return true;
}

function finishHand(
  s: CourtpieceState,
  events: CourtpieceEvent[],
  _shuffle: <T>(arr: T[]) => T[],
): void {
  const { winningTeam, handsAwarded, tricks, court, stakeMultiplier } = scoreHand(s);
  s.teamHands[winningTeam] += handsAwarded;
  s.lastHand = { winningTeam, handsAwarded, tricks, court, stakeMultiplier };
  if (court) s.courts[winningTeam] += 1;
  const caller = s.trumpSetter;
  if (caller != null && teamOf(caller) === winningTeam) s.stats[caller]!.trumpCallsWon += 1;
  if (stakeMultiplier > 0) {
    const amount = s.config.stakePerDeal * stakeMultiplier;
    for (const seat of s.seats) {
      s.stats[seat.seat]!.chips += teamOf(seat.seat) === winningTeam ? amount : -amount;
    }
  }
  const record: DealRecord = {
    handNumber: s.handNumber,
    variant: s.config.rulesVariant,
    dealer: s.dealer,
    callerSeat: caller,
    trump: s.trump,
    tricks: [tricks[0], tricks[1]],
    winningTeam,
    court,
    handsAwarded,
    stakeMultiplier,
    trickLog: s.trickLog,
  };
  s.deals.push(record);
  events.push({ type: 'hand_scored', winningTeam, handsAwarded, tricks, court, stakeMultiplier });

  const courtEndsMatch = court && s.config.matchLength === 'first_to_court';
  if (courtEndsMatch || s.teamHands[winningTeam] >= s.config.handsToWin) {
    s.phase = 'finished';
    s.winnerTeam = winningTeam;
    s.toAct = null;
    clearHumanReady(s);
    events.push({ type: 'won', team: winningTeam });
    return;
  }

  if (s.config.rulesVariant === 'hokm') {
    const hakemTeam = teamOf(s.hakem!);
    if (winningTeam !== hakemTeam) {
      s.hakem = nextSeat(s.hakem!);
    }
    s.dealer = s.hakem!;
  } else {
    s.dealer = nextSeat(s.dealer);
  }

  s.phase = 'between_hands';
  s.toAct = null;
  s.currentTrick = [];
  s.trickLeader = null;
  clearHumanReady(s);
}

export function playCard(
  state: CourtpieceState,
  seat: number,
  card: Card,
  seq?: number,
  opts?: { shuffle?: CreateMatchOpts['shuffle'] },
): ApplyResult {
  const stale = checkSeq(state, seq);
  if (stale) return fail(state, stale);
  if (state.phase !== 'playing') return fail(state, 'Not accepting plays');
  if (state.toAct !== seat) return fail(state, 'Not your turn');
  if (!state.trump) return fail(state, 'Trump not set');
  if (!isLegalPlay(state, seat, card)) return fail(state, 'Illegal play');

  const s = cloneState(state);
  const events: CourtpieceEvent[] = [];
  const hand = s.seats[seat]!.hand;
  if (!removeFromHand(hand, card)) return fail(state, 'Card not in hand');

  s.currentTrick.push({ seat, card: { ...card } });
  events.push({ type: 'card_played', seat, card: { ...card } });

  if (s.currentTrick.length < SEAT_COUNT) {
    s.toAct = nextSeat(seat);
    bump(s);
    events.push({ type: 'turn', seat: s.toAct });
    return { state: s, events, ok: true };
  }

  const winner = trickWinner(s.currentTrick, s.trump!);
  const cuts = cutSeats(s.currentTrick, s.trump!);
  for (const c of cuts) s.stats[c]!.cuts += 1;
  events.push({ type: 'trick_won', seat: winner, team: teamOf(winner) });
  const cardsLeft = s.seats.reduce((n, p) => n + p.hand.length, 0);

  let collected = 1;
  if (s.config.rulesVariant === 'double_sir') {
    s.pile += 1;
    if (s.streakSeat === winner) s.streakCount += 1;
    else {
      s.streakSeat = winner;
      s.streakCount = 1;
    }
    // Two in a row collects the pile; the last trick of the deal sweeps whatever is left.
    if (s.streakCount >= 2 || cardsLeft === 0) {
      collected = s.pile;
      s.pile = 0;
      s.streakSeat = null;
      s.streakCount = 0;
      if (collected >= 2) s.stats[winner]!.pickups += 1;
      events.push({ type: 'pile_collected', seat: winner, team: teamOf(winner), count: collected });
    } else {
      collected = 0;
    }
  }
  s.seats[winner]!.tricksThisHand += collected;
  s.stats[winner]!.tricks += collected;
  const plays = s.currentTrick.map((p) => ({ seat: p.seat, card: { ...p.card } }));
  s.trickLog.push({ trick: s.trickLog.length + 1, plays, winner, collected, cuts });
  s.lastTrick = { plays, winner, collected };
  s.currentTrick = [];
  s.trickLeader = winner;

  if (cardsLeft === 0 || sirDealDecided(s)) {
    bump(s);
    finishHand(s, events, opts?.shuffle ?? defaultShuffle);
    return { state: s, events, ok: true };
  }

  s.toAct = winner;
  bump(s);
  events.push({ type: 'turn', seat: winner });
  return { state: s, events, ok: true };
}

/** Auto-play for turn timeout. */
export function autoPlayLegal(
  state: CourtpieceState,
  seat: number,
  seq?: number,
  opts?: {
    shuffle?: CreateMatchOpts['shuffle'];
    pick?: (cards: Card[]) => Card;
  },
): ApplyResult {
  const cards = legalCards(state, seat);
  if (cards.length === 0) return fail(state, 'No legal cards');
  const card = opts?.pick?.(cards) ?? cards[0]!;
  return playCard(state, seat, card, seq, opts);
}

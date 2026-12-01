import { createDeck, shuffle, type Card } from './cards.js';
import { compareHands, rankHand } from './rank.js';
import {
  BUY_IN_BOOTS,
  DEFAULT_TURN_MS,
  MIN_PLAYERS,
  SEAT_COUNT,
  isBootAmount,
  type ApplyResult,
  type BootAmount,
  type CreateMatchOpts,
  type DealOpts,
  type LegalActions,
  type SeatAction,
  type SeatState,
  type SitOpts,
  type TeenpattiState,
} from './types.js';

export function createMatch(opts: CreateMatchOpts): TeenpattiState {
  const boot = opts.boot ?? 10;
  if (!isBootAmount(boot)) throw new Error('Boot must be 10, 20, 50, or 100');
  return {
    matchId: opts.matchId,
    phase: 'lobby',
    config: {
      boot,
      turnTimeMs: opts.turnTimeMs ?? DEFAULT_TURN_MS,
      botDifficulty: opts.botDifficulty ?? 'medium',
    },
    seats: Array.from({ length: SEAT_COUNT }, (_, seat) => emptySeat(seat)),
    dealer: -1,
    toAct: null,
    pot: 0,
    stake: boot,
    handNumber: 0,
    sideshow: null,
    result: null,
    actionSeq: 0,
    seed: opts.seed && opts.seed > 0 ? opts.seed : 1,
  };
}

export function sit(prev: TeenpattiState, seat: number, opts: SitOpts): ApplyResult {
  const state = clone(prev);
  if (!inRange(seat)) return fail(prev, 'Seat is out of range');
  if (state.phase !== 'lobby' && state.phase !== 'result') {
    return fail(prev, 'You can sit between hands');
  }
  const existing = state.seats.find((s) => s.userId === opts.userId && s.status === 'seated');
  if (existing && existing.seat !== seat) return fail(prev, 'Already seated');
  const target = state.seats[seat]!;
  if (target.status === 'seated' && target.userId !== opts.userId) return fail(prev, 'Seat is taken');
  const name = opts.name.trim() || 'Player';
  target.userId = opts.userId;
  target.name = name;
  target.isBot = Boolean(opts.isBot);
  target.ready = Boolean(opts.isBot);
  target.status = 'seated';
  target.stack = state.config.boot * BUY_IN_BOOTS;
  target.cards = [];
  target.seen = false;
  target.inHand = false;
  target.packed = false;
  target.putIn = 0;
  target.blindBets = 0;
  target.lastAction = null;
  target.botDifficulty = opts.isBot ? (opts.botDifficulty ?? state.config.botDifficulty) : undefined;
  state.actionSeq += 1;
  return { ok: true, state };
}

export function stand(prev: TeenpattiState, seat: number): ApplyResult {
  const state = clone(prev);
  if (!inRange(seat)) return fail(prev, 'Seat is out of range');
  if (state.phase !== 'lobby' && state.phase !== 'result') {
    return fail(prev, 'You can stand between hands');
  }
  const target = state.seats[seat]!;
  if (target.status !== 'seated') return fail(prev, 'That seat is empty');
  state.seats[seat] = emptySeat(seat);
  state.actionSeq += 1;
  return { ok: true, state };
}

export function setReady(prev: TeenpattiState, seat: number, ready: boolean): ApplyResult {
  const state = clone(prev);
  if (!inRange(seat)) return fail(prev, 'Seat is out of range');
  const target = state.seats[seat]!;
  if (target.status !== 'seated') return fail(prev, 'Sit first');
  target.ready = ready;
  state.actionSeq += 1;
  return { ok: true, state };
}

export function deal(prev: TeenpattiState, opts: DealOpts = {}): ApplyResult {
  if (prev.phase !== 'lobby' && prev.phase !== 'result') {
    return fail(prev, 'The hand is still going');
  }
  const state = clone(prev);
  const boot = state.config.boot;
  const playing = state.seats.filter((s) => s.status === 'seated' && s.stack >= boot);
  if (playing.length < MIN_PLAYERS) {
    return fail(prev, 'Need at least 3 players who can post the boot');
  }
  const playingSet = new Set(playing.map((s) => s.seat));
  if (state.dealer < 0) {
    state.dealer = playing[playing.length - 1]!.seat;
  } else {
    state.dealer = nextWhere(state, state.dealer, (s) => playingSet.has(s.seat));
  }
  state.pot = 0;
  state.stake = boot;
  state.sideshow = null;
  state.result = null;
  for (const seat of state.seats) {
    seat.cards = [];
    seat.seen = false;
    seat.packed = false;
    seat.putIn = 0;
    seat.blindBets = 0;
    seat.lastAction = null;
    seat.inHand = false;
  }
  for (const seat of state.seats) {
    if (!playingSet.has(seat.seat)) continue;
    pay(seat, state, boot);
    seat.inHand = true;
  }
  const order = orderFrom(state, state.dealer, (s) => s.inHand);
  const deck = opts.deck ? opts.deck.map((c) => ({ ...c })) : shuffledDeck(state);
  let cursor = 0;
  for (let round = 0; round < 3; round++) {
    for (const index of order) {
      const card = deck[cursor];
      if (!card) return fail(prev, 'Deck ran out');
      state.seats[index]!.cards.push(card);
      cursor += 1;
    }
  }
  state.handNumber += 1;
  state.phase = 'betting';
  state.toAct = order[0] ?? null;
  state.actionSeq += 1;
  return { ok: true, state };
}

export function legalActions(state: TeenpattiState, seat: number | null): LegalActions {
  const none = emptyLegal();
  if (seat == null || !inRange(seat)) return none;
  const player = state.seats[seat]!;
  if (player.status !== 'seated' || !player.inHand || player.packed) return none;
  const stake = state.stake;
  const seenCost = stake * 2;
  const callCost = player.seen ? seenCost : stake;
  none.blindCost = player.seen ? 0 : stake;
  none.chaalCost = callCost;
  none.showCost = callCost;
  none.sideshowCost = player.seen ? seenCost : 0;
  if (state.phase === 'sideshow' && state.sideshow && state.toAct === seat) {
    none.answerSideshow = true;
    none.pack = true;
    return none;
  }
  if (state.phase !== 'betting' || state.toAct !== seat) return none;
  const active = activeSeats(state);
  const target = player.seen ? previousSeen(state, seat) : null;
  none.sideshowTarget = target;
  none.look = !player.seen;
  none.blind = !player.seen && player.stack >= stake && stake > 0;
  none.chaal = player.stack >= callCost && callCost > 0;
  none.pack = true;
  none.show = active.length === 2 && player.stack >= callCost && callCost > 0;
  none.sideshow =
    player.seen &&
    active.length >= 3 &&
    target != null &&
    player.stack >= seenCost &&
    seenCost > 0;
  return none;
}

export function applySeatAction(prev: TeenpattiState, seat: number, action: SeatAction): ApplyResult {
  switch (action.type) {
    case 'look':
      return look(prev, seat);
    case 'blind':
      return blind(prev, seat);
    case 'chaal':
      return chaal(prev, seat);
    case 'pack':
      return pack(prev, seat);
    case 'sideshow':
      return sideshow(prev, seat);
    case 'sideshow_answer':
      return sideshowAnswer(prev, seat, action.accept);
    case 'show':
      return show(prev, seat);
    default:
      return fail(prev, 'Unknown action');
  }
}

export function look(prev: TeenpattiState, seat: number): ApplyResult {
  const options = legalActions(prev, seat);
  if (!options.look) return fail(prev, 'You cannot look right now');
  const state = clone(prev);
  const player = state.seats[seat]!;
  player.seen = true;
  player.lastAction = 'Seen';
  state.actionSeq += 1;
  return { ok: true, state };
}

export function blind(prev: TeenpattiState, seat: number): ApplyResult {
  const options = legalActions(prev, seat);
  if (!options.blind) {
    if (prev.seats[seat]?.seen) return fail(prev, 'Blind is only while you have not looked');
    return fail(prev, 'You cannot play blind right now');
  }
  const state = clone(prev);
  const player = state.seats[seat]!;
  pay(player, state, options.blindCost);
  player.blindBets += 1;
  player.lastAction = `Blind ${options.blindCost}`;
  state.actionSeq += 1;
  advance(state, seat);
  return { ok: true, state };
}

export function chaal(prev: TeenpattiState, seat: number): ApplyResult {
  const options = legalActions(prev, seat);
  if (!options.chaal) return fail(prev, 'Chaal is not available');
  const state = clone(prev);
  const player = state.seats[seat]!;
  pay(player, state, options.chaalCost);
  if (!player.seen) player.blindBets += 1;
  player.lastAction = player.seen ? `Chaal ${options.chaalCost}` : `Blind ${options.chaalCost}`;
  state.actionSeq += 1;
  advance(state, seat);
  return { ok: true, state };
}

export function pack(prev: TeenpattiState, seat: number): ApplyResult {
  const options = legalActions(prev, seat);
  if (!options.pack) return fail(prev, 'You cannot pack');
  const state = clone(prev);
  const player = state.seats[seat]!;
  player.packed = true;
  player.lastAction = 'Packed';
  if (state.phase === 'sideshow') {
    state.sideshow = null;
    state.phase = 'betting';
  }
  state.actionSeq += 1;
  advance(state, seat);
  return { ok: true, state };
}

export function sideshow(prev: TeenpattiState, seat: number): ApplyResult {
  const options = legalActions(prev, seat);
  if (!options.sideshow || options.sideshowTarget == null) {
    return fail(prev, 'Sideshow is only between seen players');
  }
  const state = clone(prev);
  const player = state.seats[seat]!;
  const target = options.sideshowTarget;
  pay(player, state, options.sideshowCost);
  player.lastAction = `Sideshow ${options.sideshowCost}`;
  state.sideshow = { asker: seat, target, paid: options.sideshowCost };
  state.phase = 'sideshow';
  state.toAct = target;
  state.actionSeq += 1;
  return { ok: true, state };
}

export function sideshowAnswer(prev: TeenpattiState, seat: number, accept: boolean): ApplyResult {
  const options = legalActions(prev, seat);
  if (!options.answerSideshow || !prev.sideshow) {
    return fail(prev, 'Nobody has asked you for a sideshow');
  }
  const state = clone(prev);
  const offer = state.sideshow!;
  const asker = state.seats[offer.asker]!;
  const target = state.seats[offer.target]!;
  if (!accept) {
    target.lastAction = 'Refused sideshow';
    state.sideshow = null;
    state.phase = 'betting';
    state.actionSeq += 1;
    advance(state, offer.asker);
    return { ok: true, state };
  }
  const cmp = compareHands(asker.cards, target.cards);
  const packedSeat = cmp > 0 ? target : asker;
  packedSeat.packed = true;
  packedSeat.lastAction = 'Packed';
  state.sideshow = null;
  state.phase = 'betting';
  state.actionSeq += 1;
  advance(state, offer.asker);
  return { ok: true, state };
}

export function show(prev: TeenpattiState, seat: number): ApplyResult {
  const options = legalActions(prev, seat);
  if (!options.show) return fail(prev, 'Show is only when two players remain');
  const opponent = activeSeats(prev).find((s) => s.seat !== seat);
  if (!opponent) return fail(prev, 'Nobody left to show');
  const state = clone(prev);
  const caller = state.seats[seat]!;
  const other = state.seats[opponent.seat]!;
  pay(caller, state, options.showCost);
  caller.lastAction = `Show ${options.showCost}`;
  const cmp = compareHands(caller.cards, other.cards);
  const tie = cmp === 0;
  const callerWins = cmp > 0;
  const winner = tie || !callerWins ? other : caller;
  const potWon = state.pot;
  winner.stack += potWon;
  state.pot = 0;
  state.result = {
    winnerSeat: winner.seat,
    winnerName: winner.name ?? 'Player',
    pot: potWon,
    kind: 'show',
    tie,
    hands: [caller, other].map((s) => ({
      seat: s.seat,
      name: s.name ?? 'Player',
      cards: s.cards.map((c) => ({ ...c })),
      label: rankHand(s.cards).label,
      winner: s.seat === winner.seat,
    })),
  };
  state.phase = 'result';
  state.toAct = null;
  state.sideshow = null;
  state.actionSeq += 1;
  return { ok: true, state };
}

export function activeSeats(state: TeenpattiState): SeatState[] {
  return state.seats.filter((s) => s.inHand && !s.packed);
}

/** Previous seen player who is still in the hand. Blind and packed seats are skipped. */
export function previousSeen(state: TeenpattiState, from: number): number | null {
  for (let step = 1; step < SEAT_COUNT; step++) {
    const i = (from - step + SEAT_COUNT) % SEAT_COUNT;
    const seat = state.seats[i]!;
    if (!seat.inHand || seat.packed) continue;
    if (seat.seen) return i;
  }
  return null;
}

export function callAmount(seen: boolean, stake: number): number {
  return seen ? stake * 2 : stake;
}

function advance(state: TeenpattiState, from: number): void {
  const active = activeSeats(state);
  if (active.length <= 1) {
    const winner = active[0];
    if (winner) awardUnshown(state, winner.seat);
    else {
      state.phase = 'result';
      state.toAct = null;
    }
    return;
  }
  state.phase = 'betting';
  state.sideshow = null;
  state.toAct = nextWhere(state, from, (s) => s.inHand && !s.packed);
}

function awardUnshown(state: TeenpattiState, winnerSeat: number): void {
  const winner = state.seats[winnerSeat]!;
  const potWon = state.pot;
  winner.stack += potWon;
  state.pot = 0;
  state.result = {
    winnerSeat,
    winnerName: winner.name ?? 'Player',
    pot: potWon,
    kind: 'unshown',
    tie: false,
    hands: [],
  };
  state.phase = 'result';
  state.toAct = null;
  state.sideshow = null;
}

function pay(seat: SeatState, state: TeenpattiState, amount: number): void {
  if (amount < 0 || seat.stack < amount) throw new Error('Not enough chips');
  seat.stack -= amount;
  seat.putIn += amount;
  state.pot += amount;
}

function shuffledDeck(state: TeenpattiState): Card[] {
  const shuffled = shuffle(createDeck(), state.seed || 1);
  state.seed = shuffled.seed;
  return shuffled.items;
}

function orderFrom(state: TeenpattiState, after: number, pred: (seat: SeatState) => boolean): number[] {
  const order: number[] = [];
  for (let step = 1; step <= SEAT_COUNT; step++) {
    const i = (after + step) % SEAT_COUNT;
    if (pred(state.seats[i]!)) order.push(i);
  }
  return order;
}

function nextWhere(state: TeenpattiState, after: number, pred: (seat: SeatState) => boolean): number {
  for (let step = 1; step <= SEAT_COUNT; step++) {
    const i = (after + step) % SEAT_COUNT;
    if (pred(state.seats[i]!)) return i;
  }
  return after;
}

function emptySeat(seat: number): SeatState {
  return {
    seat,
    userId: null,
    name: null,
    isBot: false,
    ready: false,
    status: 'empty',
    stack: 0,
    cards: [],
    seen: false,
    inHand: false,
    packed: false,
    putIn: 0,
    blindBets: 0,
    lastAction: null,
  };
}

function emptyLegal(): LegalActions {
  return {
    look: false,
    blind: false,
    chaal: false,
    pack: false,
    sideshow: false,
    show: false,
    answerSideshow: false,
    blindCost: 0,
    chaalCost: 0,
    showCost: 0,
    sideshowCost: 0,
    sideshowTarget: null,
  };
}

function inRange(seat: number): boolean {
  return Number.isInteger(seat) && seat >= 0 && seat < SEAT_COUNT;
}

function fail(state: TeenpattiState, error: string): ApplyResult {
  return { ok: false, state, error };
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

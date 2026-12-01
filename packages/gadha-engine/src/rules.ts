import { cardLabel, cardSuit, fullDeck, highestCard, isCard, rankValue, shuffle, suitSymbol } from './cards.js';
import {
  ACE_OF_SPADES,
  CARDS_PER_HAND,
  SEAT_COUNT,
  type BeginDealOpts,
  type BotDifficulty,
  type Card,
  type CreateDealOpts,
  type GadhaState,
  type LogLine,
  type PlayResult,
  type RoundOutcome,
  type SeatState,
  type Suit,
  type TrickPlay,
} from './types.js';

export const DEFAULT_NAMES = ['You', 'West Bot', 'North Bot', 'East Bot'] as const;

function emptySeat(seat: number, name: string, isBot: boolean, difficulty: BotDifficulty | null, hand: Card[]): SeatState {
  return {
    seat,
    name,
    isBot,
    difficulty,
    hand: [...hand],
    safe: hand.length === 0,
    safePlace: null,
    cardsPickedUp: 0,
    voids: [],
  };
}

export function cloneState(state: GadhaState): GadhaState {
  return {
    ...state,
    seats: state.seats.map((seat) => ({
      ...seat,
      hand: [...seat.hand],
      voids: [...seat.voids],
    })) as GadhaState['seats'],
    plays: state.plays.map((play) => ({ ...play })),
    roundSeats: [...state.roundSeats],
    lastRound: state.lastRound
      ? {
          ...state.lastRound,
          plays: state.lastRound.plays.map((play) => ({ ...play })),
          pile: [...state.lastRound.pile],
          newlySafe: [...state.lastRound.newlySafe],
        }
      : null,
    log: state.log.map((line) => ({ ...line })),
    discarded: [...state.discarded],
  };
}

function pushLog(state: GadhaState, tone: LogLine['tone'], text: string): void {
  state.log.push({ tone, text });
}

function seatsInOrder(seats: readonly SeatState[], leader: number): number[] {
  const order: number[] = [];
  for (let step = 0; step < SEAT_COUNT; step++) {
    const seat = (leader + step) % SEAT_COUNT;
    if (seats[seat]!.hand.length > 0) order.push(seat);
  }
  return order;
}

function nextHolding(seats: readonly SeatState[], from: number): number | null {
  for (let step = 1; step <= SEAT_COUNT; step++) {
    const seat = (from + step) % SEAT_COUNT;
    if (seats[seat]!.hand.length > 0) return seat;
  }
  return null;
}

function difficultiesFor(
  level: CreateDealOpts['botLevel'],
  humanSeat: number,
): [BotDifficulty | null, BotDifficulty | null, BotDifficulty | null, BotDifficulty | null] {
  const mixed: BotDifficulty[] = ['easy', 'medium', 'hard'];
  let botIndex = 0;
  const out: (BotDifficulty | null)[] = [];
  for (let seat = 0; seat < SEAT_COUNT; seat++) {
    if (seat === humanSeat) {
      out.push(null);
      continue;
    }
    if (level === 'mixed') out.push(mixed[botIndex++] ?? 'medium');
    else out.push(level ?? 'medium');
  }
  return out as [BotDifficulty | null, BotDifficulty | null, BotDifficulty | null, BotDifficulty | null];
}

export function createDeal(opts: CreateDealOpts = {}): GadhaState {
  const names = opts.names ?? DEFAULT_NAMES;
  const humanSeat = opts.humanSeat ?? 0;
  const deck = shuffle(fullDeck(), opts.rng ?? Math.random);
  const hands = [0, 1, 2, 3].map((seat) =>
    deck.slice(seat * CARDS_PER_HAND, (seat + 1) * CARDS_PER_HAND),
  ) as [Card[], Card[], Card[], Card[]];
  return beginDeal({
    hands,
    names,
    humanSeat,
    difficulties: difficultiesFor(opts.botLevel, humanSeat),
    openingAce: true,
  });
}

export function beginDeal(opts: BeginDealOpts): GadhaState {
  if (opts.hands.length !== SEAT_COUNT) throw new Error('Gadha Ladan needs 4 hands');
  const seen = new Set<string>();
  for (const hand of opts.hands) {
    for (const card of hand) {
      if (!isCard(card)) throw new Error(`Not a card: ${card}`);
      if (seen.has(card)) throw new Error(`Duplicate card: ${card}`);
      seen.add(card);
    }
  }

  const humanSeat = opts.humanSeat ?? 0;
  const difficulties = opts.difficulties ?? [null, 'medium', 'medium', 'medium'];
  const seats = [0, 1, 2, 3].map((seat) => {
    const bot = opts.isBot ? Boolean(opts.isBot[seat]) : seat !== humanSeat;
    return emptySeat(seat, opts.names[seat] ?? `Seat ${seat + 1}`, bot, bot ? difficulties[seat] ?? 'medium' : null, [...opts.hands[seat]!]);
  }) as GadhaState['seats'];

  let place = 0;
  for (const seat of seats) {
    if (seat.hand.length === 0) seat.safePlace = ++place;
  }

  const openingAce = opts.openingAce !== false;
  let leader: number | null = null;
  if (openingAce) {
    leader = seats.findIndex((seat) => seat.hand.includes(ACE_OF_SPADES));
    if (leader < 0) throw new Error('The ace of spades must be in a hand');
  } else {
    const asked = opts.leader ?? 0;
    leader = seats[asked]!.hand.length > 0 ? asked : nextHolding(seats, asked);
  }

  const holding = seats.filter((seat) => seat.hand.length > 0).length;
  const state: GadhaState = {
    seats,
    turn: null,
    leadSuit: null,
    plays: [],
    roundSeats: [],
    round: 1,
    mustLeadAce: openingAce && holding > 1,
    phase: 'playing',
    gadhaSeat: null,
    noGadha: false,
    lastRound: null,
    log: [],
    thullaCount: 0,
    discarded: [],
  };

  const dealt = seen.size;
  pushLog(state, 'info', `New game. ${dealt} cards dealt.`);
  if (holding === 0) {
    state.phase = 'finished';
    state.noGadha = true;
    state.mustLeadAce = false;
    pushLog(state, 'gadha', 'Everyone is empty. There is no Gadha.');
    return state;
  }
  if (holding === 1) {
    const last = seats.find((seat) => seat.hand.length > 0)!;
    state.phase = 'finished';
    state.gadhaSeat = last.seat;
    state.mustLeadAce = false;
    pushLog(state, 'gadha', `${last.name} is the Gadha.`);
    return state;
  }

  state.turn = leader;
  state.roundSeats = seatsInOrder(seats, leader!);
  const opener = seats[leader!]!;
  pushLog(
    state,
    'info',
    openingAce
      ? `${opener.name} holds the ${cardLabel(ACE_OF_SPADES)} and must lead it.`
      : `${opener.name} leads.`,
  );
  return state;
}

export function legalCards(state: GadhaState, seat: number): Card[] {
  if (state.phase !== 'playing' || state.turn !== seat) return [];
  const hand = state.seats[seat]?.hand ?? [];
  if (state.mustLeadAce) return hand.includes(ACE_OF_SPADES) ? [ACE_OF_SPADES] : [];
  if (!state.leadSuit || state.plays.length === 0) return [...hand];
  const followed = hand.filter((card) => cardSuit(card) === state.leadSuit);
  return followed.length > 0 ? followed : [...hand];
}

function winnerOfLedSuit(plays: readonly TrickPlay[], lead: Suit): TrickPlay {
  const followed = plays.filter((play) => cardSuit(play.card) === lead);
  return followed.reduce((best, play) => (rankValue(play.card) > rankValue(best.card) ? play : best));
}

function finishIfNeeded(state: GadhaState, winnerSeat: number): number | null {
  const holding = state.seats.filter((seat) => seat.hand.length > 0);
  if (holding.length === 0) {
    state.phase = 'finished';
    state.noGadha = true;
    state.gadhaSeat = null;
    state.turn = null;
    state.plays = [];
    state.leadSuit = null;
    state.roundSeats = [];
    pushLog(state, 'gadha', 'Everyone emptied on the same round. There is no Gadha.');
    return null;
  }
  if (holding.length === 1) {
    const last = holding[0]!;
    state.phase = 'finished';
    state.noGadha = false;
    state.gadhaSeat = last.seat;
    state.turn = null;
    state.plays = [];
    state.leadSuit = null;
    state.roundSeats = [];
    pushLog(state, 'gadha', `${last.name} is the Gadha.`);
    return null;
  }
  const leader = state.seats[winnerSeat]!.hand.length > 0 ? winnerSeat : nextHolding(state.seats, winnerSeat);
  state.turn = leader;
  state.plays = [];
  state.leadSuit = null;
  state.round += 1;
  state.roundSeats = leader == null ? [] : seatsInOrder(state.seats, leader);
  return leader;
}

function resolveRound(state: GadhaState): void {
  const lead = state.leadSuit;
  if (!lead) throw new Error('Round has no led suit');
  const plays = state.plays;
  const winner = winnerOfLedSuit(plays, lead);
  const thulla = plays.find((play) => play.thulla) ?? null;
  const pile = plays.map((play) => play.card);
  const kind = thulla ? 'thulla' : 'discard';

  if (thulla) {
    const taker = state.seats[winner.seat]!;
    taker.hand.push(...pile);
    taker.cardsPickedUp += pile.length;
    state.thullaCount += 1;
    if (!thullaSeatVoid(state, thulla.seat, lead)) state.seats[thulla.seat]!.voids.push(lead);
  } else {
    state.discarded.push(...pile);
  }

  let nextPlace = 0;
  for (const seat of state.seats) {
    if (seat.safePlace != null) nextPlace = Math.max(nextPlace, seat.safePlace);
  }
  const newlySafe: number[] = [];
  const emptied = state.seats
    .filter((seat) => !seat.safe && seat.hand.length === 0)
    .sort((a, b) => playIndex(plays, a.seat) - playIndex(plays, b.seat));
  for (const seat of emptied) {
    seat.safe = true;
    seat.safePlace = ++nextPlace;
    newlySafe.push(seat.seat);
    pushLog(state, 'safe', `${seat.name} is out of cards. Safe, ${placeLabel(seat.safePlace)}.`);
  }

  const nextLeader = finishIfNeeded(state, winner.seat);
  const winnerName = state.seats[winner.seat]!.name;
  const summary = thulla
    ? `${state.seats[thulla.seat]!.name} has no ${suitSymbol(lead)} and throws ${cardLabel(thulla.card)}. ${winnerName} played the highest ${suitNameLower(lead)} (${cardLabel(winner.card)}) and picks up ${pile.length}.`
    : `Everyone followed ${suitSymbol(lead)}. ${winnerName} wins with ${cardLabel(winner.card)} and the pile is discarded.`;
  if (thulla) pushLog(state, 'thulla', summary);
  else pushLog(state, 'discard', summary);
  if (nextLeader != null) {
    pushLog(state, 'info', `${state.seats[nextLeader]!.name} leads next.`);
  }

  const outcome: RoundOutcome = {
    round: state.round - (state.phase === 'playing' ? 1 : 0),
    leadSuit: lead,
    plays: plays.map((play) => ({ ...play })),
    kind,
    winnerSeat: winner.seat,
    pile,
    thullaSeat: thulla?.seat ?? null,
    newlySafe,
    nextLeader,
    summary,
  };
  state.lastRound = outcome;
}

function thullaSeatVoid(state: GadhaState, seat: number, suit: Suit): boolean {
  return state.seats[seat]!.voids.includes(suit);
}

function playIndex(plays: readonly TrickPlay[], seat: number): number {
  const index = plays.findIndex((play) => play.seat === seat);
  return index < 0 ? 99 : index;
}

function suitNameLower(suit: Suit): string {
  if (suit === 's') return 'spade';
  if (suit === 'h') return 'heart';
  if (suit === 'd') return 'diamond';
  return 'club';
}

export function placeLabel(place: number): string {
  if (place === 1) return '1st';
  if (place === 2) return '2nd';
  if (place === 3) return '3rd';
  return `${place}th`;
}

export function playCard(state: GadhaState, seat: number, card: Card): PlayResult {
  if (state.phase !== 'playing' || state.turn == null) {
    return { ok: false, error: 'The deal is over', state };
  }
  if (seat !== state.turn) return { ok: false, error: 'It is not your turn', state };
  const hand = state.seats[seat]?.hand;
  if (!hand || !hand.includes(card)) return { ok: false, error: 'That card is not in the hand', state };
  if (state.mustLeadAce && card !== ACE_OF_SPADES) {
    return { ok: false, error: 'Only the ace of spades can open the game', state };
  }
  const leading = state.plays.length === 0;
  if (!leading && state.leadSuit && cardSuit(card) !== state.leadSuit) {
    const canFollow = hand.some((held) => cardSuit(held) === state.leadSuit);
    if (canFollow) return { ok: false, error: 'You must follow the led suit', state };
  }

  const next = cloneState(state);
  const player = next.seats[seat]!;
  player.hand = player.hand.filter((held) => held !== card);
  const thulla = !leading && cardSuit(card) !== next.leadSuit;
  if (leading) next.leadSuit = cardSuit(card);
  next.mustLeadAce = false;
  const play: TrickPlay = { seat, card, thulla };
  next.plays.push(play);
  pushLog(next, 'play', `${player.name} played ${cardLabel(card)}${thulla ? ' — thulla' : ''}.`);

  const roundComplete = thulla || next.plays.length >= next.roundSeats.length;
  if (roundComplete) {
    resolveRound(next);
    return { ok: true, state: next };
  }

  const index = next.roundSeats.indexOf(seat);
  const follower = next.roundSeats[index + 1];
  if (follower == null) {
    resolveRound(next);
    return { ok: true, state: next };
  }
  next.turn = follower;
  return { ok: true, state: next };
}

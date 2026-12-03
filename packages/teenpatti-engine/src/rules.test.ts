import { describe, expect, it } from 'vitest';
import { parseCard, type Card } from './cards.js';
import { chooseBotAction } from './bot.js';
import { BOT_NAMES, applyAction, createTable, legal, type ApplyResult, type HandState } from './game.js';
import { compareHands, rankHand } from './rank.js';

function cards(codes: string[]): Card[] {
  return codes.map(parseCard);
}

function must(result: ApplyResult): HandState {
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

function table(extra: Partial<Parameters<typeof createTable>[0]> = {}): HandState {
  return createTable({
    boot: 50,
    bots: 2,
    stack: 5_000,
    seed: 1,
    deck: cards(['As', 'Kd', 'Qh', 'Jc', 'Ts', '9d', '8c', '7h', '6s', '5d', '4c', '3h']),
    ...extra,
  });
}

describe('boot', () => {
  it('collects the boot from every player before the deal', () => {
    const state = table();
    expect(state.seats).toHaveLength(3);
    expect(state.pot).toBe(150);
    expect(state.stake).toBe(50);
    for (const seat of state.seats) {
      expect(seat.stack).toBe(4_950);
      expect(seat.putIn).toBe(50);
      expect(seat.cards).toHaveLength(3);
      expect(seat.seen).toBe(false);
      expect(seat.status).toBe('active');
    }
    expect(state.config.chaalLimit).toBe(6_400);
    expect(state.config.potLimit).toBe(25_600);
    expect(state.toAct).toBe(0);
    expect(state.dealer).toBe(2);
  });

  it('sits out a player who cannot pay, and refills practice stacks if fewer than three can', () => {
    const dealt = table({ bots: 3 });
    dealt.phase = 'showdown';
    dealt.seats[3]!.stack = 10;
    const next = must(applyAction(dealt, { type: 'next' }));
    expect(next.seats[3]!.status).toBe('sitting-out');
    expect(next.seats[3]!.cards).toHaveLength(0);
    expect(next.pot).toBe(150);
    expect(next.seats.filter((s) => s.status === 'active')).toHaveLength(3);

    const broke = table();
    broke.phase = 'showdown';
    for (const seat of broke.seats) seat.stack = 10;
    const refilled = must(applyAction(broke, { type: 'next' }));
    expect(refilled.pot).toBe(150);
    for (const seat of refilled.seats) {
      expect(seat.status).toBe('active');
      expect(seat.stack).toBe(5_000 - 50);
    }
  });
});

describe('blind and seen stakes', () => {
  it('charges a blind chaal 1× and a seen chaal 2×, without changing the stake', () => {
    let state = table();
    expect(legal(state).chaalCost).toBe(50);
    state = must(applyAction(state, { type: 'chaal' }));
    expect(state.seats[0]!.stack).toBe(4_900);
    expect(state.stake).toBe(50);
    expect(state.pot).toBe(200);
    expect(state.toAct).toBe(1);

    expect(legal(state).see).toBe(true);
    state = must(applyAction(state, { type: 'see' }));
    expect(state.toAct).toBe(1);
    expect(state.seats[1]!.seen).toBe(true);
    expect(legal(state).chaalCost).toBe(100);
    expect(legal(state).raiseCost).toBe(200);
    state = must(applyAction(state, { type: 'chaal' }));
    expect(state.seats[1]!.stack).toBe(4_850);
    expect(state.stake).toBe(50);
    expect(state.pot).toBe(300);
  });

  it('doubles the stake on a raise: blind pays 2×, seen pays 4×', () => {
    let state = table();
    expect(legal(state).raiseCost).toBe(100);
    state = must(applyAction(state, { type: 'raise' }));
    expect(state.seats[0]!.stack).toBe(4_850);
    expect(state.stake).toBe(100);
    state = must(applyAction(state, { type: 'see' }));
    expect(legal(state).raiseCost).toBe(400);
    state = must(applyAction(state, { type: 'raise' }));
    expect(state.seats[1]!.stack).toBe(4_550);
    expect(state.stake).toBe(200);
  });

  it('stops raises once a seen chaal would pass the chaal limit', () => {
    const state = table();
    state.stake = 3_200;
    expect(legal(state).raise).toBe(false);
    expect(legal(state).chaalCost).toBe(3_200);
    state.seats[0]!.seen = true;
    expect(legal(state).chaalCost).toBe(6_400);
    expect(legal(state).raise).toBe(false);
    expect(legal(state).raiseCost).toBe(12_800);
  });
});

describe('pack', () => {
  it('drops the player and gives the pot to the last one standing, without a show', () => {
    let state = table();
    state = must(applyAction(state, { type: 'pack' }));
    expect(state.seats[0]!.status).toBe('packed');
    expect(state.seats[0]!.stack).toBe(4_950);
    state = must(applyAction(state, { type: 'pack' }));
    expect(state.phase).toBe('showdown');
    expect(state.showdown?.kind).toBe('unshown');
    expect(state.showdown?.winnerId).toBe('bot-2');
    expect(state.showdown?.potWon).toBe(150);
    expect(state.seats[2]!.stack).toBe(4_950 + 150);
    expect(state.showdown?.hands).toHaveLength(0);
  });
});

describe('show', () => {
  it('is refused until two players are left, then the better hand takes the pot', () => {
    let state = table();
    state.seats[0]!.cards = cards(['As', 'Ah', 'Ad']);
    state.seats[1]!.cards = cards(['Qs', 'Jh', '9d']);
    state.seats[2]!.cards = cards(['Ks', 'Kh', 'Kd']);
    expect(legal(state).show).toBe(false);
    const refused = applyAction(state, { type: 'show' });
    expect(refused.ok).toBe(false);

    state = must(applyAction(state, { type: 'chaal' }));
    state = must(applyAction(state, { type: 'pack' }));
    state = must(applyAction(state, { type: 'chaal' }));
    expect(legal(state).show).toBe(true);
    expect(legal(state).showCost).toBe(50);
    state = must(applyAction(state, { type: 'show' }));
    expect(state.phase).toBe('showdown');
    expect(state.showdown?.kind).toBe('show');
    expect(state.showdown?.winnerId).toBe('human');
    expect(state.showdown?.potWon).toBe(300);
    expect(state.seats[0]!.stack).toBe(5_150);
    expect(state.showdown?.hands.map((h) => h.label)).toEqual(['Trail of Aces', 'Trail of Kings']);
  });

  it('gives a tie to the player who did not ask', () => {
    let state = table();
    state.seats[0]!.cards = cards(['Qh', 'Jh', '9d']);
    state.seats[1]!.cards = cards(['As', 'Kd', '2c']);
    state.seats[2]!.cards = cards(['Ah', 'Kc', '2d']);
    state = must(applyAction(state, { type: 'pack' }));
    state = must(applyAction(state, { type: 'show' }));
    expect(state.showdown?.tie).toBe(true);
    expect(state.showdown?.winnerId).toBe('bot-2');
    expect(state.showdown?.askerId).toBe('bot-1');
  });

  it('charges a seen player 2× the stake to show', () => {
    let state = table();
    state.seats[0]!.cards = cards(['As', 'Kd', '2c']);
    state.seats[1]!.cards = cards(['Qh', 'Jh', '9d']);
    state.seats[2]!.cards = cards(['Ah', 'Kc', '2d']);
    state = must(applyAction(state, { type: 'see' }));
    state = must(applyAction(state, { type: 'chaal' }));
    state = must(applyAction(state, { type: 'pack' }));
    state = must(applyAction(state, { type: 'chaal' }));
    expect(state.phase).toBe('betting');
    expect(state.toAct).toBe(0);
    expect(legal(state).showCost).toBe(100);
    state = must(applyAction(state, { type: 'show' }));
    expect(state.showdown?.paid).toBe(100);
    expect(state.showdown?.tie).toBe(true);
    expect(state.showdown?.winnerId).toBe('bot-2');
  });
});

describe('side-show', () => {
  it('is only offered to a seen player, against the previous seen player, with three still in', () => {
    const blind = table();
    expect(legal(blind).sideShow).toBe(false);
    const denied = applyAction(blind, { type: 'side-show' });
    expect(denied.ok).toBe(false);

    const seen = table();
    seen.seats[0]!.seen = true;
    seen.seats[1]!.seen = true;
    seen.seats[2]!.seen = false;
    const options = legal(seen);
    expect(options.sideShow).toBe(true);
    expect(options.sideShowTarget).toBe(1);
    expect(options.sideShowCost).toBe(100);

    const noSeenBehind = table();
    noSeenBehind.seats[0]!.seen = true;
    expect(legal(noSeenBehind).sideShow).toBe(false);

    const skipsBlind = table();
    skipsBlind.seats[0]!.seen = true;
    skipsBlind.seats[1]!.seen = true;
    skipsBlind.seats[2]!.seen = false;
    skipsBlind.seats[2]!.status = 'active';
    expect(legal(skipsBlind).sideShowTarget).toBe(1);

    const twoLeft = table();
    twoLeft.seats[0]!.seen = true;
    twoLeft.seats[1]!.seen = true;
    twoLeft.seats[2]!.status = 'packed';
    expect(legal(twoLeft).sideShow).toBe(false);
    expect(legal(twoLeft).show).toBe(true);

    const switchedOff = table({ allowSideShow: false });
    switchedOff.seats[0]!.seen = true;
    switchedOff.seats[1]!.seen = true;
    switchedOff.seats[2]!.seen = true;
    expect(legal(switchedOff).sideShow).toBe(false);
  });

  it('packs the weaker hand, and packs the asker when the hands tie', () => {
    let state = table();
    state.seats[0]!.seen = true;
    state.seats[1]!.seen = true;
    state.seats[0]!.cards = cards(['Ks', 'Kh', '7d']);
    state.seats[1]!.cards = cards(['Qc', 'Jd', '9c']);
    state = must(applyAction(state, { type: 'side-show' }));
    expect(state.phase).toBe('side-show-offer');
    expect(state.pot).toBe(250);
    expect(state.stake).toBe(50);
    state = must(applyAction(state, { type: 'respond-side-show', accept: true }));
    expect(state.sideResult?.packedId).toBe('bot-1');
    expect(state.sideResult?.tie).toBe(false);
    state = must(applyAction(state, { type: 'dismiss-side-show' }));
    expect(state.seats[1]!.status).toBe('packed');
    expect(state.phase).toBe('betting');
    expect(state.seats[0]!.status).toBe('active');

    let tied = table();
    tied.seats[0]!.seen = true;
    tied.seats[2]!.seen = true;
    tied.seats[0]!.cards = cards(['As', 'Kd', '2c']);
    tied.seats[2]!.cards = cards(['Ah', 'Kc', '2d']);
    tied = must(applyAction(tied, { type: 'side-show' }));
    expect(stateToTarget(tied)).toBe(2);
    tied = must(applyAction(tied, { type: 'respond-side-show', accept: true }));
    expect(tied.sideResult?.tie).toBe(true);
    expect(tied.sideResult?.packedId).toBe('human');
  });

  it('leaves both players in when the request is declined', () => {
    let state = table();
    state.seats[0]!.seen = true;
    state.seats[1]!.seen = true;
    state.seats[0]!.cards = cards(['Ks', 'Kh', '7d']);
    state.seats[1]!.cards = cards(['Qc', 'Jd', '9c']);
    state = must(applyAction(state, { type: 'side-show' }));
    state = must(applyAction(state, { type: 'respond-side-show', accept: false }));
    expect(state.phase).toBe('betting');
    expect(state.seats[0]!.status).toBe('active');
    expect(state.seats[1]!.status).toBe('active');
    expect(state.pot).toBe(250);
    expect(state.toAct).toBe(1);
  });
});

describe('ranking', () => {
  it('orders trail, pure sequence, sequence, color, pair, then high card', () => {
    const ordered = [
      cards(['As', 'Ah', 'Ad']),
      cards(['Qh', 'Kh', 'Ah']),
      cards(['4c', '5d', '6s']),
      cards(['Ac', '9c', '4c']),
      cards(['Ks', 'Kh', '7d']),
      cards(['Ad', 'Jc', '8s']),
    ];
    expect(ordered.map((hand) => rankHand(hand).category)).toEqual([
      'trail',
      'pure-sequence',
      'sequence',
      'color',
      'pair',
      'high-card',
    ]);
    for (let i = 0; i < ordered.length - 1; i++) {
      expect(compareHands(ordered[i]!, ordered[i + 1]!)).toBe(1);
    }
  });

  it('ranks A-K-Q above A-2-3, and A-2-3 above K-Q-J, with suits ignored', () => {
    expect(compareHands(cards(['As', 'Kd', 'Qc']), cards(['Ah', '2c', '3d']))).toBe(1);
    expect(compareHands(cards(['Ah', '2c', '3d']), cards(['Ks', 'Qd', 'Jc']))).toBe(1);
    expect(compareHands(cards(['4c', '5c', '6c']), cards(['As', 'Kd', 'Qc']))).toBe(1);
    expect(compareHands(cards(['As', 'Kd', '2c']), cards(['Ah', 'Kc', '2d']))).toBe(0);
    expect(compareHands(cards(['Ks', 'Kh', '8d']), cards(['Kc', 'Kd', '7s']))).toBe(1);
    expect(compareHands(cards(['Ac', '9c', '4c']), cards(['Ad', '9d', '3d']))).toBe(1);
    expect(compareHands(cards(['As', 'Ah', 'Ad']), cards(['Ks', 'Kh', 'Kd']))).toBe(1);
    expect(rankHand(cards(['As', 'Kh', '2d'])).category).toBe('high-card');
    expect(rankHand(cards(['Ks', 'Kh', '7d'])).label).toBe('Pair of Kings');
  });
});

describe('practice table', () => {
  it('plays a full practice hand and keeps every chip on the table', () => {
    let state = createTable({ boot: 50, bots: 5, seed: 42, stack: 5_000 });
    const bank = 5_000 * state.seats.length;
    for (let step = 0; step < 200 && state.phase !== 'showdown'; step++) {
      if (state.phase === 'side-show-result') {
        state = must(applyAction(state, { type: 'dismiss-side-show' }));
        continue;
      }
      const actor = state.seats[state.toAct]!;
      if (actor.bot) {
        state = must(applyAction(state, chooseBotAction(state, () => 0.4)));
      } else if (state.phase === 'side-show-offer') {
        state = must(applyAction(state, { type: 'respond-side-show', accept: true }));
      } else if (legal(state).see && actor.blindActs >= 1) {
        state = must(applyAction(state, { type: 'see' }));
      } else if (legal(state).show) {
        state = must(applyAction(state, { type: 'show' }));
      } else if (legal(state).chaal) {
        state = must(applyAction(state, { type: 'chaal' }));
      } else {
        state = must(applyAction(state, { type: 'pack' }));
      }
      const held = state.seats.reduce((sum, seat) => sum + seat.stack, 0) + state.pot;
      expect(held).toBe(bank);
    }
    expect(state.phase).toBe('showdown');
    expect(state.pot).toBe(0);
  });

  it('names bots as bots', () => {
    const state = createTable({ boot: 50, bots: 5, seed: 3 });
    expect(state.seats.filter((s) => s.bot).map((s) => s.name)).toEqual([...BOT_NAMES]);
    for (const name of BOT_NAMES) {
      expect(name.startsWith('Bot ')).toBe(true);
      expect(name.toLowerCase()).not.toMatch(/meera|irony|dev_on_tilt/);
    }
  });
});

function stateToTarget(state: HandState): number {
  return state.toAct;
}

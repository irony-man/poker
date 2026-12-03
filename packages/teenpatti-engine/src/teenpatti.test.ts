import { describe, expect, it } from 'vitest';
import { chooseTeenpattiBot } from './bot.js';
import { parseCard, type Card } from './cards.js';
import {
  applySeatAction,
  blind,
  chaal,
  createMatch,
  deal,
  legalActions,
  look,
  show,
  sideshow,
  sit,
} from './match.js';
import { compareHands, rankHand } from './rank.js';
import type { ApplyResult, TeenpattiState } from './types.js';

function cards(codes: string[]): Card[] {
  return codes.map(parseCard);
}

function must(result: ApplyResult): TeenpattiState {
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

function seated(boot: 10 | 20 | 50 | 100 = 20): TeenpattiState {
  let state = createMatch({ matchId: 'tp', boot, seed: 3, turnTimeMs: 20_000 });
  state = must(sit(state, 0, { userId: 'a', name: 'Asha' }));
  state = must(sit(state, 1, { userId: 'b', name: 'Bela' }));
  state = must(sit(state, 2, { userId: 'c', name: 'Chaya' }));
  return state;
}

describe('ranking', () => {
  it('orders trail, pure sequence, sequence, color, pair, then high card', () => {
    const ordered = [
      cards(['As', 'Ah', 'Ad']),
      cards(['Ah', 'Kh', 'Qh']),
      cards(['As', 'Kd', 'Qc']),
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

  it('ranks A-K-Q above A-2-3, and A-2-3 above K-Q-J', () => {
    const akq = cards(['As', 'Kd', 'Qc']);
    const a23 = cards(['Ah', '2c', '3d']);
    const kqj = cards(['Ks', 'Qd', 'Jc']);
    expect(compareHands(akq, a23)).toBe(1);
    expect(compareHands(a23, kqj)).toBe(1);
    expect(compareHands(cards(['Qh', 'Kh', 'Ah']), cards(['As', 'Kd', 'Qc']))).toBe(1);
    expect(compareHands(cards(['Qs', 'Kd', 'Ac']), akq)).toBe(0);
    expect(compareHands(cards(['As', 'Ah', 'Ad']), cards(['Ks', 'Kh', 'Kd']))).toBe(1);
  });
});

describe('stakes', () => {
  it('charges a blind player S and a seen player 2S', () => {
    const boot = 20;
    let state = must(deal(seated(boot)));
    expect(state.stake).toBe(boot);
    expect(state.pot).toBe(boot * 3);
    expect(state.toAct).toBe(0);
    const blindLegal = legalActions(state, 0);
    expect(blindLegal.blindCost).toBe(boot);
    expect(blindLegal.chaalCost).toBe(boot);
    expect(blindLegal.show).toBe(false);

    state = must(blind(state, 0));
    expect(state.seats[0]!.stack).toBe(boot * 100 - boot - boot);
    expect(state.stake).toBe(boot);
    expect(state.pot).toBe(boot * 4);
    expect(state.toAct).toBe(1);

    state = must(look(state, 1));
    expect(state.seats[1]!.seen).toBe(true);
    expect(state.toAct).toBe(1);
    const seenLegal = legalActions(state, 1);
    expect(seenLegal.blind).toBe(false);
    expect(seenLegal.chaalCost).toBe(boot * 2);
    expect(seenLegal.showCost).toBe(boot * 2);
    state = must(chaal(state, 1));
    expect(state.seats[1]!.stack).toBe(boot * 100 - boot - boot * 2);
    expect(state.stake).toBe(boot);
    expect(state.pot).toBe(boot * 6);
  });
});

describe('show', () => {
  it('is rejected when more than two players remain', () => {
    const state = must(deal(seated()));
    expect(legalActions(state, 0).show).toBe(false);
    const refused = show(state, 0);
    expect(refused.ok).toBe(false);
    expect(refused.error).toMatch(/two players/i);
    expect(state.phase).toBe('betting');
  });
});

describe('sideshow', () => {
  it('is only between seen players', () => {
    let state = must(deal(seated()));
    expect(legalActions(state, 0).sideshow).toBe(false);
    expect(sideshow(state, 0).ok).toBe(false);

    state = must(look(state, 0));
    expect(sideshow(state, 0).ok).toBe(false);
    expect(sideshow(state, 0).error).toMatch(/seen/i);

    state = must(chaal(state, 0));
    state = must(look(state, 1));
    state = must(chaal(state, 1));
    state = must(applySeatAction(state, 2, { type: 'blind' }));
    expect(state.toAct).toBe(0);
    expect(state.seats[2]!.seen).toBe(false);
    const options = legalActions(state, 0);
    expect(options.sideshow).toBe(true);
    expect(options.sideshowTarget).toBe(1);
    state = must(sideshow(state, 0));
    expect(state.phase).toBe('sideshow');
    expect(state.sideshow).toMatchObject({ asker: 0, target: 1 });
    expect(legalActions(state, 2).answerSideshow).toBe(false);
    expect(legalActions(state, 1).answerSideshow).toBe(true);
  });
});

describe('bots', () => {
  it('stays blind for a couple of bets, then the hand can finish', () => {
    let state = createMatch({ matchId: 'bots', boot: 10, seed: 11, botDifficulty: 'medium' });
    state = must(sit(state, 0, { userId: 'h', name: 'You' }));
    state = must(sit(state, 1, { userId: 'b1', name: 'Bot Rani', isBot: true, botDifficulty: 'easy' }));
    state = must(sit(state, 2, { userId: 'b2', name: 'Bot Kavi', isBot: true, botDifficulty: 'hard' }));
    state = must(deal(state));
    const bank = state.seats.reduce((sum, seat) => sum + seat.stack, 0) + state.pot;
    const easy = state.seats[1]!;
    expect(chooseTeenpattiBot(state, 0, 'medium', () => 0.9).type).toBe('blind');
    state = must(applySeatAction(state, 0, { type: 'pack' }));
    for (let step = 0; step < 40 && state.phase !== 'result'; step++) {
      const seat = state.toAct;
      if (seat == null) break;
      const player = state.seats[seat]!;
      const action = chooseTeenpattiBot(state, seat, player.botDifficulty ?? 'medium', () => 0.4);
      if (!player.seen && player.blindBets < 1 && player.isBot) expect(action.type).not.toBe('look');
      state = must(applySeatAction(state, seat, action));
      const held = state.seats.reduce((sum, s) => sum + s.stack, 0) + state.pot;
      expect(held).toBe(bank);
    }
    expect(state.phase).toBe('result');
    expect(state.pot).toBe(0);
    expect(easy.isBot).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { defaultBotPersonas } from './bot-personas.js';
import {
  botHandFromHistory,
  botHandsFromHistory,
  playerNetsFromBets,
} from './bot-persona-history.js';

const personas = defaultBotPersonas();

describe('bot persona history backfill', () => {
  it('rebuilds signed nets from blinds and bets', () => {
    const nets = playerNetsFromBets({
      winners: [{ seat: 0, amount: 70 }],
      players: [
        { seat: 0, userId: 'u1', name: 'Hero', stack: 1020 },
        { seat: 1, userId: 'bot:tight:solidrock', name: 'SolidRock', stack: 980 },
      ],
      actions: [
        { type: 'blinds_posted', sb: 10, bb: 20, sbSeat: 0, bbSeat: 1 },
        { type: 'action', seat: 0, action: 'raise', amount: 50 },
        { type: 'action', seat: 1, action: 'fold', amount: 0 },
      ],
    });
    expect(nets).toEqual([
      { userId: 'u1', name: 'Hero', seat: 0, net: 20, stack: 1020 },
      { userId: 'bot:tight:solidrock', name: 'SolidRock', seat: 1, net: -20, stack: 980 },
    ]);
  });

  it('records only named table bots on a historical hand', () => {
    const converted = botHandFromHistory(
      {
        tableId: 't1',
        handId: 'h1',
        startedAt: 1,
        endedAt: 2,
        isPrivate: true,
        buyIn: 1000,
        result: {
          winners: [{ seat: 0, amount: 40 }],
          players: [
            { seat: 0, userId: 'u1', name: 'Hero', stack: 1020 },
            { seat: 1, userId: 'bot:balanced:ayush', name: 'Ayush', stack: 980 },
            { seat: 2, userId: 'bot:tight:xyz', name: 'SolidRock', stack: 1000 },
          ],
          actions: [
            { type: 'blinds_posted', sb: 10, bb: 20, sbSeat: 0, bbSeat: 1 },
            { type: 'action', seat: 2, action: 'fold', amount: 0 },
            { type: 'action', seat: 0, action: 'call', amount: 10 },
            { type: 'action', seat: 1, action: 'check', amount: 0 },
          ],
        },
      },
      personas,
      new Map(),
    );
    expect(converted.hand?.bots).toEqual([
      {
        personaId: 'ayush',
        userId: 'bot:balanced:ayush',
        name: 'Ayush',
        personality: 'balanced',
        net: -20,
        vsHumans: -20,
      },
    ]);
    expect(converted.hand?.isPrivate).toBe(true);
  });

  it('falls back to stack deltas when a hand has no betting log', () => {
    const hands = botHandsFromHistory(
      [
        {
          tableId: 't1',
          handId: 'h1',
          startedAt: 1,
          endedAt: 2,
          isPrivate: false,
          buyIn: 1000,
          result: {
            winners: [{ seat: 1, amount: 40 }],
            players: [
              { seat: 0, userId: 'u1', name: 'Hero', stack: 980 },
              { seat: 1, userId: 'bot:lag:virat', name: 'Virat', stack: 1020 },
            ],
            actions: [],
          },
        },
      ],
      personas,
    );
    expect(hands).toHaveLength(1);
    expect(hands[0]!.bots[0]).toMatchObject({
      personaId: 'virat',
      net: 20,
      vsHumans: 20,
    });
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { setReady, startMatch } from '@poker/gadha-engine';
import { GadhaPublicViewSchema } from '../../../../packages/protocol/src/gadha.ts';
import { GADHA_RECLAIM_MS, GadhaRoomManager } from './gadha-room.js';

function table(turnTimeMs = 0) {
  const credits: { matchId: string; userIds: string[] }[] = [];
  const manager = new GadhaRoomManager();
  manager.setHooks({
    creditSafe: (matchId, userIds) => credits.push({ matchId, userIds }),
  });
  const meta = manager.create({
    name: 'Bhabhi',
    hostUserId: 'u0',
    botLevel: 'medium',
    turnTimeMs,
  });
  const room = manager.get(meta.id)!;
  for (let seat = 0; seat < 4; seat++) room.sit(`u${seat}`, `P${seat}`, seat);
  return { room, credits, meta };
}

describe('Gadha room', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('credits +1 table_game Whuffie to safe humans and not the Gadha', () => {
    const { room, credits, meta } = table();
    let state = room.state;
    for (let seat = 0; seat < 4; seat++) state = setReady(state, seat, true).state;
    state = startMatch(state, {
      openingAce: false,
      leader: 0,
      hands: [['2s'], ['3s'], ['4s'], ['5s', '2h']],
    }).state;
    room.state = state;
    expect(room.play('u0', '2s').ok).toBe(true);
    expect(room.play('u1', '3s').ok).toBe(true);
    expect(room.play('u2', '4s').ok).toBe(true);
    expect(room.play('u3', '5s').ok).toBe(true);
    expect(room.state.phase).toBe('finished');
    expect(room.state.deal?.gadhaSeat).toBe(3);
    expect(credits).toEqual([{ matchId: meta.id, userIds: ['u0', 'u1', 'u2'] }]);
    const view = room.toPublicView();
    expect(GadhaPublicViewSchema.safeParse(view).success).toBe(true);
    expect(view.noGadha).toBe(false);
    expect(view.gadhaSeat).toBe(3);
  });

  it('credits every human when the round empties all four hands', () => {
    const { room, credits } = table();
    let state = room.state;
    for (let seat = 0; seat < 4; seat++) state = setReady(state, seat, true).state;
    state = startMatch(state, {
      openingAce: false,
      leader: 0,
      hands: [['2s'], ['3s'], ['4s'], ['As']],
    }).state;
    room.state = state;
    room.play('u0', '2s');
    room.play('u1', '3s');
    room.play('u2', '4s');
    room.play('u3', 'As');
    expect(room.state.deal?.noGadha).toBe(true);
    expect(credits[0]?.userIds).toEqual(['u0', 'u1', 'u2', 'u3']);
  });

  it('covers a disconnected human with a bot and gives the seat back within 48 seconds', () => {
    vi.useFakeTimers();
    const { room } = table(0);
    let state = room.state;
    for (let seat = 0; seat < 4; seat++) state = setReady(state, seat, true).state;
    state = startMatch(state, {
      openingAce: false,
      leader: 0,
      hands: [
        ['2c', '3d'],
        ['4c', '5d'],
        ['6c', '7d'],
        ['8c', '9d'],
      ],
    }).state;
    room.state = state;
    const send = () => {};
    room.attach({ userId: 'u1', name: 'P1', avatarId: 1, avatarUrl: null, send });
    room.detach( 'u1');
    room.scheduleDisconnect('u1');
    expect(room.state.roster[1]?.isBot).toBe(true);
    expect(room.state.roster[1]?.coveredUserId).toBe('u1');

    room.attach({ userId: 'u1', name: 'P1', avatarId: 1, avatarUrl: null, send });
    expect(room.state.roster[1]?.isBot).toBe(false);
    expect(room.state.roster[1]?.userId).toBe('u1');
    expect(room.state.roster[1]?.coveredUserId).toBeNull();

    room.detach('u1');
    room.scheduleDisconnect('u1');
    vi.advanceTimersByTime(GADHA_RECLAIM_MS);
    room.attach({ userId: 'u1', name: 'P1', avatarId: 1, avatarUrl: null, send });
    expect(room.state.roster[1]?.coveredUserId).toBeNull();
    expect(room.state.roster[1]?.userId).not.toBe('u1');
    room.shutdown();
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { memoryHistoryStore } from '../history/history.store.js';
import { MemoryKv } from '../kv/kv.store.js';
import { RoomManager } from '../rooms/room.js';
import { defaultBotPersonas, type BotHandResult } from './bot-personas.js';

const settle = () => new Promise((r) => setTimeout(r, 30));

describe('named table bots', () => {
  let rooms: RoomManager;

  afterEach(async () => {
    await rooms?.shutdownAll();
  });

  it('seats unique named personas on private and public tables', async () => {
    rooms = new RoomManager(new MemoryKv(), memoryHistoryStore());
    rooms.setBotPersonaSource(() => defaultBotPersonas());

    const priv = rooms.create({
      name: 'Home',
      hostUserId: 'u1',
      isPrivate: true,
      config: { maxSeats: 6, smallBlind: 5, bigBlind: 10, buyIn: 1000, turnTimeMs: 20_000 },
    });
    const privateRoom = rooms.get(priv.id)!;
    expect((await privateRoom.sit('u1', 'Host', 0, 1000)).ok).toBe(true);
    expect(privateRoom.addBot('u1', undefined, 1000, 2).ok).toBe(true);
    const privateBots = privateRoom.state.players.filter((p) => p.userId?.startsWith('bot:'));
    expect(privateBots).toHaveLength(2);
    expect(new Set(privateBots.map((p) => p.name)).size).toBe(2);
    expect(privateBots.every((p) => defaultBotPersonas().some((persona) => persona.name === p.name))).toBe(
      true,
    );

    const pub = rooms.create({
      name: 'Public table',
      hostUserId: 'felt-house',
      isPrivate: false,
      matchmade: true,
      config: { maxSeats: 6, smallBlind: 5, bigBlind: 10, buyIn: 1000, turnTimeMs: 20_000 },
    });
    const publicRoom = rooms.get(pub.id)!;
    expect(publicRoom.seatSystemBots(2).ok).toBe(true);
    const publicIds = publicRoom.state.players
      .filter((p) => p.userId?.startsWith('bot:'))
      .map((p) => p.userId);
    const privateIds = new Set(privateBots.map((p) => p.userId));
    expect(publicIds.every((id) => !privateIds.has(id))).toBe(true);
  });

  it('records signed bot chips after a hand against a human', async () => {
    rooms = new RoomManager(new MemoryKv(), memoryHistoryStore());
    rooms.setBotPersonaSource(() => defaultBotPersonas());
    const hands: BotHandResult[] = [];
    rooms.setBotHandHook((hand) => hands.push(hand));

    const meta = rooms.create({
      name: 'Home',
      hostUserId: 'u1',
      isPrivate: true,
      config: { maxSeats: 6, smallBlind: 5, bigBlind: 10, buyIn: 1000, turnTimeMs: 20_000 },
    });
    const room = rooms.get(meta.id)!;
    expect((await room.sit('u1', 'Host', 0, 1000)).ok).toBe(true);
    expect(room.addBot('u1').ok).toBe(true);
    (room as unknown as { dealHand(): { ok: boolean } }).dealHand();
    expect(room.state.street).not.toBe('waiting');

    const bot = room.state.players.find((p) => p.userId?.startsWith('bot:'));
    expect(bot?.userId).toBeTruthy();
    room.leave('u1');
    await settle();

    expect(hands).toHaveLength(1);
    expect(hands[0]!.bots).toHaveLength(1);
    expect(hands[0]!.bots[0]!.personaId).toBeTruthy();
    expect(hands[0]!.isPrivate).toBe(true);
    expect(hands[0]!.bots[0]!.net).toBeGreaterThan(0);
    expect(hands[0]!.bots[0]!.vsHumans).toBe(hands[0]!.bots[0]!.net);
  });
});

import { describe, expect, it } from 'vitest';
import { TeenpattiStateSyncSchema } from '../../../../packages/protocol/src/teenpatti.js';
import { TeenpattiRoomManager } from './teenpatti-room.js';

describe('teen patti room', () => {
  it('collects the boot and rejects show while three players remain', () => {
    const manager = new TeenpattiRoomManager();
    const meta = manager.create({
      name: 'Chai',
      hostUserId: 'host',
      boot: 10,
      turnTimeMs: 0,
      botDifficulty: 'easy',
    });
    const room = manager.get(meta.id)!;
    expect(room.sit('host', 'Host', 0).ok).toBe(true);
    expect(room.sit('asha', 'Asha', 1).ok).toBe(true);
    expect(room.sit('bela', 'Bela', 2).ok).toBe(true);
    expect(room.deal('asha').ok).toBe(false);
    expect(room.deal('host').ok).toBe(true);
    expect(room.state.pot).toBe(30);
    expect(room.state.stake).toBe(10);
    expect(room.state.seats[0]!.stack).toBe(990);
    expect(room.show('host').ok).toBe(false);

    const sent: unknown[] = [];
    room.attach({ userId: 'host', name: 'Host', send: (payload) => sent.push(payload) });
    const sync = sent.at(-1);
    expect(TeenpattiStateSyncSchema.safeParse(sync).success).toBe(true);
    expect(room.look('host').ok).toBe(true);
    const seen = sent.at(-1) as { you?: { hand?: string[] | null; seen?: boolean } };
    expect(seen.you?.seen).toBe(true);
    expect(seen.you?.hand).toHaveLength(3);
  });
});

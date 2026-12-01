import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { BootAmount, BotDifficulty } from '@poker/teenpatti-engine';
import {
  TEENPATTI_IDLE_SWEEP_MS,
  TEENPATTI_INACTIVITY_MS,
  TeenpattiRoomManager,
  type TeenpattiMeta,
} from './teenpatti-room.js';

@Injectable()
export class TeenpattiRoomsService implements OnModuleInit, OnModuleDestroy {
  private manager!: TeenpattiRoomManager;
  private idleSweepTimer: NodeJS.Timeout | null = null;

  onModuleInit(): void {
    this.manager = new TeenpattiRoomManager();
    this.idleSweepTimer = setInterval(() => {
      this.manager.terminateIdleRooms(Date.now(), TEENPATTI_INACTIVITY_MS);
    }, TEENPATTI_IDLE_SWEEP_MS);
    this.idleSweepTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.idleSweepTimer) {
      clearInterval(this.idleSweepTimer);
      this.idleSweepTimer = null;
    }
  }

  create(opts: {
    name: string;
    hostUserId: string;
    boot?: BootAmount;
    inviteCode?: string;
    botCount?: number;
    botDifficulty?: BotDifficulty;
    turnTimeMs?: number;
  }): TeenpattiMeta {
    const meta = this.manager.create({
      name: opts.name,
      hostUserId: opts.hostUserId,
      boot: opts.boot,
      inviteCode: opts.inviteCode,
      turnTimeMs: opts.turnTimeMs ?? 20_000,
      botDifficulty: opts.botDifficulty,
    });
    const room = this.manager.get(meta.id);
    const bots = Math.min(opts.botCount ?? 0, 5);
    if (room && bots > 0) {
      for (let n = 0; n < bots; n++) {
        const seat = n + 1;
        room.addBot(opts.hostUserId, seat, opts.botDifficulty);
      }
    }
    return meta;
  }

  get(id: string) {
    return this.manager.get(id);
  }

  getByInvite(code: string) {
    return this.manager.getByInvite(code);
  }

  disconnect(userId: string): void {
    this.manager.disconnect(userId);
  }
}

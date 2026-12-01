import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import type { BotDifficulty, BotLevel } from '@poker/gadha-engine';
import { difficultyForBot } from '@poker/gadha-engine';
import { ContestsService } from '../contests/contests.service.js';
import { CourtpieceRoomsService } from '../courtpiece/courtpiece.service.js';
import { LudoRoomsService } from '../ludo/ludo.service.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import { SnakesRoomsService } from '../snakes/snakes.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import {
  GADHA_IDLE_SWEEP_MS,
  GADHA_INACTIVITY_MS,
  GadhaRoomManager,
  type GadhaMeta,
} from './gadha-room.js';

@Injectable()
export class GadhaRoomsService implements OnModuleInit, OnModuleDestroy {
  private manager!: GadhaRoomManager;
  private idleSweepTimer: NodeJS.Timeout | null = null;
  private readonly log = new Logger('GadhaRoomsService');

  constructor(
    private readonly rooms: RoomsService,
    private readonly contests: ContestsService,
    @Optional() private readonly ludo?: LudoRoomsService,
    @Optional() private readonly snakes?: SnakesRoomsService,
    @Optional() private readonly courtpiece?: CourtpieceRoomsService,
    @Optional() private readonly site?: SiteConfigService,
    @Optional() private readonly wallet?: WalletService,
  ) {}

  onModuleInit(): void {
    this.manager = new GadhaRoomManager();
    this.manager.setHooks({
      creditSafe: (matchId, userIds) => {
        void this.creditSafe(matchId, userIds);
      },
    });
    this.manager.setExternalInviteTaken((code) => {
      return Boolean(
        this.rooms.getByInvite(code) ||
          this.contests.getByInvite(code) ||
          this.ludo?.getByInvite(code) ||
          this.snakes?.getByInvite(code) ||
          this.courtpiece?.getByInvite(code),
      );
    });
    this.idleSweepTimer = setInterval(() => {
      const inactivityMs = this.site?.getRoomInactivityMs() ?? GADHA_INACTIVITY_MS;
      this.manager.terminateIdleRooms(Date.now(), inactivityMs);
    }, GADHA_IDLE_SWEEP_MS);
    this.idleSweepTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.idleSweepTimer) {
      clearInterval(this.idleSweepTimer);
      this.idleSweepTimer = null;
    }
  }

  /** +1 Whuffie for each human who finished safe. No new WhuffieReason. */
  private async creditSafe(matchId: string, userIds: string[]): Promise<void> {
    if (!this.wallet) return;
    for (const userId of userIds) {
      try {
        await this.wallet.creditWhuffies(userId, 1, 'table_game', matchId);
      } catch (err) {
        this.log.warn(`Gadha Whuffie credit failed (${userId}): ${String(err)}`);
      }
    }
  }

  botSeating() {
    return this.site?.getBotSeatingConfig();
  }

  create(opts: {
    name: string;
    hostUserId: string;
    inviteCode?: string;
    botCount?: number;
    botLevel?: BotLevel;
    botSeats?: number[];
    turnTimeMs?: number;
  }): GadhaMeta {
    const level = opts.botLevel ?? 'mixed';
    const meta = this.manager.create({
      name: opts.name,
      hostUserId: opts.hostUserId,
      inviteCode: opts.inviteCode,
      botLevel: level,
      turnTimeMs: opts.turnTimeMs,
    });
    const room = this.manager.get(meta.id);
    if (!room) return meta;
    const seating = this.site?.getBotSeatingConfig();
    const seats = opts.botSeats ? [...new Set(opts.botSeats)].filter((n) => n >= 1 && n <= 3) : [];
    if (seats.length > 0) {
      seats.forEach((seat, index) => {
        room.addBot(
          opts.hostUserId,
          seat,
          1,
          seating?.names,
          seating,
          difficultyForBot(level, index) as BotDifficulty,
        );
      });
    } else {
      const bots = Math.min(opts.botCount ?? 0, 3);
      if (bots > 0) {
        for (let i = 0; i < bots; i++) {
          room.addBot(
            opts.hostUserId,
            undefined,
            1,
            seating?.names,
            seating,
            difficultyForBot(level, i) as BotDifficulty,
          );
        }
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

  leaveUser(userId: string) {
    this.manager.leaveUser(userId);
  }
}

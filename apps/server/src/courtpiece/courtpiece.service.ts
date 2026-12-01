import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import type { BotDifficulty, MatchLength, RulesVariant } from '@poker/courtpiece-engine';
import type {
  CourtpieceMatchListItem,
  CourtpieceMatchRecord,
  CourtpiecePublicTablesResponse,
  CourtpieceStats,
  CourtpieceVisibility,
} from '@poker/protocol';
import { DataSource } from 'typeorm';
import { dataSourceAsQueryable } from '../database/queryable.js';
import { WalletService } from '../wallet/wallet.service.js';
import { CourtpieceHistoryStore } from './courtpiece-history.store.js';
import { computeStats, toListItem } from './courtpiece-stats.js';
import { ContestsService } from '../contests/contests.service.js';
import { LudoRoomsService } from '../ludo/ludo.service.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import { SnakesRoomsService } from '../snakes/snakes.service.js';
import {
  COURTPIECE_IDLE_SWEEP_MS,
  COURTPIECE_INACTIVITY_MS,
  CourtpieceRoomManager,
  type CourtpieceMeta,
} from './courtpiece-room.js';

@Injectable()
export class CourtpieceRoomsService implements OnModuleInit, OnModuleDestroy {
  private manager!: CourtpieceRoomManager;
  private idleSweepTimer: NodeJS.Timeout | null = null;
  private history: CourtpieceHistoryStore;
  private readonly log = new Logger('CourtpieceRoomsService');

  constructor(
    private readonly rooms: RoomsService,
    private readonly contests: ContestsService,
    @Optional() private readonly ludo?: LudoRoomsService,
    @Optional() private readonly snakes?: SnakesRoomsService,
    @Optional() private readonly site?: SiteConfigService,
    @Optional() private readonly wallet?: WalletService,
    @Optional() private readonly config?: ConfigService,
    @Optional() @InjectDataSource() private readonly dataSource?: DataSource,
  ) {
    const dataDir = this.config?.get<string>('DATA_DIR') ?? `${process.cwd()}/data`;
    this.history = new CourtpieceHistoryStore(
      dataDir,
      this.dataSource ? dataSourceAsQueryable(this.dataSource) : null,
    );
  }

  onModuleInit(): void {
    this.manager = new CourtpieceRoomManager();
    this.manager.setHooks({
      canAfford: (userId, amount) => !this.wallet || this.wallet.getBalance(userId) >= amount,
      settleDeal: (roomId, deltas) => {
        void this.settleDeal(roomId, deltas);
      },
      recordMatch: (record) => {
        this.history.record(record).catch((err: unknown) => {
          this.log.warn(`Failed to save Court Piece match ${record.id}: ${String(err)}`);
        });
      },
    });
    // Intentionally do not inject MemoryRoomsService — that creates an ESM
    // circular init with Nest design:paramtypes (crash on boot).
    this.manager.setExternalInviteTaken((code) => {
      return Boolean(
        this.rooms.getByInvite(code) ||
          this.contests.getByInvite(code) ||
          this.ludo?.getByInvite(code) ||
          this.snakes?.getByInvite(code),
      );
    });
    this.idleSweepTimer = setInterval(() => {
      const inactivityMs = this.site?.getRoomInactivityMs() ?? COURTPIECE_INACTIVITY_MS;
      this.manager.terminateIdleRooms(Date.now(), inactivityMs);
    }, COURTPIECE_IDLE_SWEEP_MS);
    this.idleSweepTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.idleSweepTimer) {
      clearInterval(this.idleSweepTimer);
      this.idleSweepTimer = null;
    }
  }

  asManager(): CourtpieceRoomManager {
    return this.manager;
  }

  /**
   * Zero-sum stake settlement between the humans at the table: collect from the losing
   * side first (capped at each balance), then split what was collected across the winners.
   */
  private async settleDeal(roomId: string, deltas: { userId: string; amount: number }[]): Promise<void> {
    if (!this.wallet) return;
    let pot = 0;
    for (const d of deltas.filter((x) => x.amount < 0)) {
      const take = Math.min(-d.amount, Math.max(0, Math.floor(this.wallet.getBalance(d.userId))));
      if (take <= 0) continue;
      try {
        await this.wallet.debit(d.userId, take, 'buy_in', roomId);
        pot += take;
      } catch (err) {
        this.log.warn(`Court Piece stake debit failed (${d.userId}): ${String(err)}`);
      }
    }
    const winners = deltas.filter((x) => x.amount > 0);
    if (pot <= 0 || winners.length === 0) return;
    const share = Math.floor(pot / winners.length);
    let remainder = pot - share * winners.length;
    for (const w of winners) {
      const amount = share + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
      try {
        await this.wallet.credit(w.userId, amount, 'table_cash_out', roomId);
      } catch (err) {
        this.log.warn(`Court Piece stake credit failed (${w.userId}): ${String(err)}`);
      }
    }
  }

  create(opts: {
    name: string;
    hostUserId: string;
    rulesVariant: RulesVariant;
    inviteCode?: string;
    botCount?: number;
    matchLength?: MatchLength;
    stakePerDeal?: number;
    turnTimeMs?: number;
    botDifficulty?: BotDifficulty;
    visibility?: CourtpieceVisibility;
    botSeats?: number[];
  }): CourtpieceMeta {
    const meta = this.manager.create({
      name: opts.name,
      hostUserId: opts.hostUserId,
      rulesVariant: opts.rulesVariant,
      inviteCode: opts.inviteCode,
      matchLength: opts.matchLength,
      stakePerDeal: opts.stakePerDeal,
      turnTimeMs: opts.turnTimeMs,
      botDifficulty: opts.botDifficulty,
      visibility: opts.visibility,
    });
    const room = this.manager.get(meta.id);
    const bots = Math.min(opts.botCount ?? 0, 3);
    if (room && opts.botSeats && opts.botSeats.length > 0) {
      const seating = this.site?.getBotSeatingConfig();
      for (const seat of [...new Set(opts.botSeats)].filter((n) => n >= 1 && n <= 3)) {
        room.addBot(opts.hostUserId, seat, 1, seating?.names, seating ?? undefined, opts.botDifficulty);
      }
    } else if (room && bots > 0) {
      const seating = this.site?.getBotSeatingConfig();
      room.addBot(
        opts.hostUserId,
        undefined,
        bots,
        seating?.names,
        seating
          ? {
              defaultPersonality: seating.defaultPersonality,
              namePersonalities: seating.namePersonalities,
            }
          : undefined,
        opts.botDifficulty,
      );
    }
    return meta;
  }

  listPublic(variant?: RulesVariant): CourtpiecePublicTablesResponse {
    const all = this.manager.listPublic();
    const tables = variant ? all.filter((t) => t.rulesVariant === variant) : all;
    const openSeats = all.reduce((n, t) => n + (t.status === 'waiting' ? 4 - t.seated : 0), 0);
    return { tables, openSeats };
  }

  async stats(userId: string): Promise<CourtpieceStats> {
    return computeStats(await this.history.allForUser(userId), userId);
  }

  async listHistory(userId: string, limit = 30): Promise<CourtpieceMatchListItem[]> {
    const rows = await this.history.listForUser(userId, limit);
    return rows.map((m) => toListItem(m, userId));
  }

  getHistory(id: string): Promise<CourtpieceMatchRecord | null> {
    return this.history.get(id);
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

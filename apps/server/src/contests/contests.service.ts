import { Injectable, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { dataSourceAsQueryable } from '../database/queryable.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { PostgresContestStore } from './contest.store.js';
import { TournamentManager, type CreateContestOpts, type ContestState } from './tournament.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { ContestStatus } from '@poker/protocol';

@Injectable()
export class ContestsService implements OnModuleInit, OnModuleDestroy {
  private tournaments!: TournamentManager;

  constructor(
    private readonly rooms: RoomsService,
    private readonly wallet: WalletService,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Optional() private readonly realtime?: RealtimeService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  private readonly prevStatus = new Map<string, ContestStatus>();

  async onModuleInit(): Promise<void> {
    this.tournaments = new TournamentManager(this.rooms.asManager(), this.wallet.asStore());
    this.tournaments.setPersistence(
      new PostgresContestStore(dataSourceAsQueryable(this.dataSource)),
    );
    try {
      await this.tournaments.restore();
    } catch (err) {
      console.error('[contests] restore failed', err);
    }
    this.tournaments.setListChangeHandler((c) => this.onContestListChange(c));
    if (this.realtime) {
      this.realtime.setMyContestsLoader((userId) => this.listForUser(userId));
      this.realtime.setPublicContests(this.listPublic());
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.tournaments?.flushPersistence();
  }

  private onContestListChange(c: ContestState): void {
    const userIds = [c.hostUserId, ...c.entrants.map((e) => e.userId)];
    if (this.realtime) {
      this.realtime.notifyContestLists(this.listPublic(), userIds);
    }
    // Status-transition notifications (dedupe keys make repeats harmless).
    const prev = this.prevStatus.get(c.id);
    this.prevStatus.set(c.id, c.status);
    if (!this.notifications || prev === undefined || prev === c.status) return;
    const href = `/contest/${c.id}`;
    if (c.status === 'running') {
      void this.notifications.notifyMany(userIds, {
        type: 'contest_started',
        title: 'Contest started',
        body: `${c.name} is now live`,
        href,
        payload: { contestId: c.id },
        dedupeKey: `contest_started:${c.id}`,
      });
    } else if (c.status === 'completed') {
      for (const userId of new Set(userIds)) {
        const placement = c.placements.find((p) => p.userId === userId);
        void this.notifications.notify(userId, {
          type: 'contest_result',
          title: 'Contest finished',
          body: placement
            ? `${c.name} finished — you placed #${placement.place}`
            : `${c.name} has finished`,
          href,
          payload: {
            contestId: c.id,
            ...(placement ? { place: placement.place, prizeWhuffies: placement.prizeWhuffies } : {}),
          },
          dedupeKey: `contest_result:${c.id}`,
        });
      }
    } else if (c.status === 'cancelled') {
      void this.notifications.notifyMany(
        userIds.filter((id) => id !== c.hostUserId),
        {
          type: 'contest_cancelled',
          title: 'Contest cancelled',
          body: `${c.name} was cancelled by the host`,
          href: '/contests',
          payload: { contestId: c.id },
          dedupeKey: `contest_cancelled:${c.id}`,
        },
      );
    }
  }

  asManager(): TournamentManager {
    return this.tournaments;
  }

  create(opts: CreateContestOpts) {
    return this.tournaments.create(opts);
  }

  get(id: string) {
    return this.tournaments.get(id);
  }

  recordPendingInvites(id: string, invites: Array<{ userId: string; name: string }>) {
    return this.tournaments.recordPendingInvites(id, invites);
  }

  getByInvite(code: string) {
    return this.tournaments.getByInvite(code);
  }

  listPublic() {
    return this.tournaments.listPublic();
  }

  listPublicBrowse() {
    return this.tournaments.listPublicBrowse();
  }

  cancelByHost(id: string, userId: string) {
    return this.tournaments.cancelByHost(id, userId);
  }

  listAll() {
    return this.tournaments.listAll();
  }

  listLive() {
    return this.tournaments.listLive();
  }

  listForUser(userId: string) {
    return this.tournaments.listForUser(userId);
  }

  async register(id: string, userId: string, name: string) {
    const result = await this.tournaments.register(id, userId, name);
    if (result.ok && this.notifications) {
      const contest = this.get(id);
      await this.notifications.notify(userId, {
        type: 'contest_registered',
        title: 'Contest registration confirmed',
        body: contest ? `You're in: ${contest.name}` : "You're registered for the contest",
        href: `/contest/${id}`,
        payload: { contestId: id },
        dedupeKey: `contest_registered:${id}:${userId}`,
      });
      if (contest && contest.hostUserId !== userId) {
        await this.notifications.notify(contest.hostUserId, {
          type: 'contest_registered',
          title: 'New contest entrant',
          body: `${name} registered for ${contest.name}`,
          href: `/contest/${id}`,
          actorUserId: userId,
          payload: { contestId: id },
        });
      }
    }
    return result;
  }

  unregister(id: string, userId: string) {
    return this.tournaments.unregister(id, userId);
  }

  /** Current wallet chips, for responses after a paid entry or refund. */
  chipBalance(userId: string): number {
    return this.wallet.getBalance(userId);
  }

  start(id: string, userId: string) {
    return this.tournaments.start(id, userId);
  }

  attachWatcher(contestId: string, userId: string, send: (msg: unknown) => void) {
    return this.tournaments.attachWatcher(contestId, userId, send);
  }

  detachWatcher(contestId: string, userId: string) {
    return this.tournaments.detachWatcher(contestId, userId);
  }

  detachWatcherAll(userId: string) {
    return this.tournaments.detachWatcherAll(userId);
  }

  /** Drop a deleted account from open contests. */
  removeUser(userId: string) {
    return this.tournaments.removeUser(userId);
  }
}

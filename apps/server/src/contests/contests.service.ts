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
import { AuthService } from '../auth/auth.service.js';
import { RatingService } from '../ratings/rating.service.js';
import type { ContestStatus, ContestView } from '@poker/protocol';

@Injectable()
export class ContestsService implements OnModuleInit, OnModuleDestroy {
  private tournaments!: TournamentManager;

  constructor(
    private readonly rooms: RoomsService,
    private readonly wallet: WalletService,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly auth: AuthService,
    @Optional() private readonly realtime?: RealtimeService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly ratings?: RatingService,
  ) {}

  /** Attach each human entrant's saved avatar so lobby cards show the real DP. */
  private withEntrantAvatars(view: ContestView): ContestView {
    return {
      ...view,
      entrants: view.entrants.map((entrant) => {
        if (entrant.isBot) return entrant;
        const user = this.auth.getUser(entrant.userId);
        if (!user) return entrant;
        return { ...entrant, avatarId: user.avatarId, avatarUrl: user.avatarUrl };
      }),
    };
  }

  private withEntrantAvatarsMaybe(view: ContestView | undefined): ContestView | undefined {
    return view ? this.withEntrantAvatars(view) : undefined;
  }

  private readonly prevStatus = new Map<string, ContestStatus>();
  private scheduleTimer: ReturnType<typeof setInterval> | null = null;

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
    if (this.ratings) {
      const ratings = this.ratings;
      this.tournaments.setRatingHook((contest) => ratings.recordContest(contest));
    }
    if (this.realtime) {
      this.realtime.setMyContestsLoader((userId) => this.listForUser(userId));
      this.realtime.setPublicContests(this.listPublic());
    }
    this.scheduleTimer = setInterval(() => {
      void this.tournaments.startDueContests();
    }, 15_000);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.scheduleTimer) clearInterval(this.scheduleTimer);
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

  async create(opts: CreateContestOpts) {
    return this.withEntrantAvatars(await this.tournaments.create(opts));
  }

  get(id: string) {
    return this.withEntrantAvatarsMaybe(this.tournaments.get(id));
  }

  recordPendingInvites(id: string, invites: Array<{ userId: string; name: string }>) {
    return this.withEntrantAvatarsMaybe(this.tournaments.recordPendingInvites(id, invites));
  }

  getByInvite(code: string) {
    return this.withEntrantAvatarsMaybe(this.tournaments.getByInvite(code));
  }

  listPublic() {
    return this.tournaments.listPublic().map((view) => this.withEntrantAvatars(view));
  }

  listPublicBrowse() {
    return this.tournaments.listPublicBrowse().map((view) => this.withEntrantAvatars(view));
  }

  async cancelByHost(id: string, userId: string) {
    const result = await this.tournaments.cancelByHost(id, userId);
    return result.ok ? { ...result, contest: this.withEntrantAvatars(result.contest) } : result;
  }

  listAll() {
    return this.tournaments.listAll().map((view) => this.withEntrantAvatars(view));
  }

  listLive() {
    return this.tournaments.listLive().map((view) => this.withEntrantAvatars(view));
  }

  listForUser(userId: string) {
    return this.tournaments.listForUser(userId).map((view) => this.withEntrantAvatars(view));
  }

  listCompletedSince(since: number) {
    return this.tournaments
      .listAll()
      .filter((c) => c.status === 'completed' && (c.completedAt ?? 0) >= since)
      .map((view) => this.withEntrantAvatars(view));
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
    return result.contest ? { ...result, contest: this.withEntrantAvatars(result.contest) } : result;
  }

  async unregister(id: string, userId: string) {
    const result = await this.tournaments.unregister(id, userId);
    return result.contest ? { ...result, contest: this.withEntrantAvatars(result.contest) } : result;
  }

  /** Current wallet chips, for responses after a paid entry or refund. */
  chipBalance(userId: string): number {
    return this.wallet.getBalance(userId);
  }

  async start(id: string, userId: string) {
    const result = await this.tournaments.start(id, userId);
    return result.contest ? { ...result, contest: this.withEntrantAvatars(result.contest) } : result;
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

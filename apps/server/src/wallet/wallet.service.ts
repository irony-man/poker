import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { WalletCurrency, WalletTrailPage } from '@poker/protocol';
import { DataSource } from 'typeorm';
import { AuthService } from '../auth/auth.service.js';
import { dataSourceAsQueryable } from '../database/queryable.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import {
  WalletError,
  type WalletMutationResult,
  type WalletReason,
  type WalletStore,
  type WhuffieReason,
} from './wallet.constants.js';
import { AuthWalletStore } from './wallet.store.js';
import { NotificationsService } from '../notifications/notifications.service.js';

@Injectable()
export class WalletService implements WalletStore, OnModuleInit {
  private readonly store: AuthWalletStore;

  constructor(
    private readonly auth: AuthService,
    private readonly siteConfig: SiteConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Optional() private readonly notifications?: NotificationsService,
  ) {
    this.store = new AuthWalletStore(this.auth);
    this.store.setEconomyProvider(() => this.siteConfig.getEconomy());
  }

  onModuleInit(): void {
    this.store.setPool(dataSourceAsQueryable(this.dataSource));
    this.store.setEconomyProvider(() => this.siteConfig.getEconomy());
  }

  asStore(): WalletStore {
    return this.store;
  }

  getBalance(userId: string): number {
    return this.store.getBalance(userId);
  }

  getWhuffieBalance(userId: string): number {
    return this.store.getWhuffieBalance(userId);
  }

  ensureStartingBalance(userId: string): Promise<number> {
    return this.store.ensureStartingBalance(userId);
  }

  ensureStartingWhuffies(userId: string): Promise<number> {
    return this.store.ensureStartingWhuffies(userId);
  }

  debit(
    userId: string,
    amount: number,
    reason: WalletReason,
    tableId?: string,
  ): Promise<WalletMutationResult> {
    return this.store.debit(userId, amount, reason, tableId);
  }

  async credit(
    userId: string,
    amount: number,
    reason: WalletReason,
    tableId?: string,
  ): Promise<WalletMutationResult> {
    const result = await this.store.credit(userId, amount, reason, tableId);
    if (
      this.notifications &&
      (reason === 'contest_payout' ||
        reason === 'admin_credit' ||
        reason === 'free_refill' ||
        reason === 'daily_bonus')
    ) {
      await this.notifications.notify(userId, {
        type: 'wallet_credit',
        title: 'Chips credited',
        body: `+${amount.toLocaleString()} chips (${reason.replace(/_/g, ' ')}) — new balance ${result.balance.toLocaleString()}`,
        href: '/profile?tab=wallet',
        payload: { amount, reason, balance: result.balance, tableId: tableId ?? null },
      });
    }
    return result;
  }

  async creditWhuffies(
    userId: string,
    amount: number,
    reason: WhuffieReason,
    tableId?: string,
  ): Promise<WalletMutationResult> {
    const result = await this.store.creditWhuffies(userId, amount, reason, tableId);
    if (this.notifications && (reason === 'contest_prize' || reason === 'admin_credit')) {
      await this.notifications.notify(userId, {
        type: 'wallet_credit',
        title: 'Whuffies credited',
        body: `+${amount} Whuffies (${reason.replace(/_/g, ' ')})`,
        href: '/profile?tab=wallet',
        payload: { amount, reason, currency: 'whuffies', tableId: tableId ?? null },
      });
    }
    return result;
  }

  debitWhuffies(
    userId: string,
    amount: number,
    reason: WhuffieReason,
    tableId?: string,
  ): Promise<WalletMutationResult> {
    return this.store.debitWhuffies(userId, amount, reason, tableId);
  }

  async transferWhuffies(
    fromUserId: string,
    toUserId: string,
    amount: number,
  ): Promise<{ ok: true; fromBalance: number; toBalance: number }> {
    const from = this.auth.getUser(fromUserId);
    const to = this.auth.getUser(toUserId);
    if (!from || !to) {
      throw new WalletError('unknown_user', 'Unknown user');
    }
    return this.store.transferWhuffies(fromUserId, toUserId, amount, {
      fromUsername: from.username,
      toUsername: to.username,
    });
  }

  async claimRefill(userId: string): Promise<WalletMutationResult> {
    const result = await this.store.claimRefill(userId);
    if (this.notifications) {
      await this.notifications.notify(userId, {
        type: 'wallet_credit',
        title: 'Free refill claimed',
        body: `Your free chips are in — new balance ${result.balance.toLocaleString()}`,
        href: '/profile?tab=wallet',
        payload: { reason: 'free_refill', balance: result.balance },
      });
    }
    return result;
  }

  refillInfo(userId: string) {
    return this.store.refillInfo(userId);
  }

  async listTrail(
    userId: string,
    currency: WalletCurrency,
    opts: { before?: string | null; limit?: number } = {},
  ): Promise<WalletTrailPage> {
    await this.store.ensureOpeningEntry(userId, currency);
    return this.store.listTrail(userId, currency, opts);
  }

  chipNetSince(sinceMs: number): Promise<Map<string, number>> {
    return this.store.chipNetSince(sinceMs);
  }
}

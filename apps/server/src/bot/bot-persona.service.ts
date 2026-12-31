import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { isBotPersonalityId, type BotPersonalityId } from '@poker/engine';
import { DataSource } from 'typeorm';
import { dataSourceAsQueryable } from '../database/queryable.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import { botHandsFromHistory } from './bot-persona-history.js';
import { PostgresBotPersonaLedger, type BotPersonaLedger } from './bot-persona.store.js';
import {
  MAX_BOT_PERSONAS,
  normalizeBotPersona,
  type BotHandResult,
  type BotPersona,
  type BotPersonaAnalytics,
} from './bot-personas.js';

@Injectable()
export class BotPersonaService implements OnModuleInit {
  private readonly ledger: PostgresBotPersonaLedger;

  constructor(
    private readonly site: SiteConfigService,
    @InjectDataSource() dataSource: DataSource,
  ) {
    this.ledger = new PostgresBotPersonaLedger(dataSourceAsQueryable(dataSource));
  }

  async onModuleInit(): Promise<void> {
    await this.ledger.init();
    try {
      await this.syncPersonasAndHistory();
    } catch (err) {
      console.error('[bots] persona history backfill failed', err);
    }
  }

  /** Test escape hatch. */
  asLedger(): BotPersonaLedger {
    return this.ledger;
  }

  async recordHand(hand: BotHandResult): Promise<void> {
    if (hand.bots.length === 0) return;
    await this.ledger.recordHand(hand);
  }

  analytics(): Promise<BotPersonaAnalytics> {
    return this.ledger.analytics(this.site.getBotPersonas());
  }

  private async syncPersonasAndHistory(): Promise<void> {
    const roster = await this.ensureRoster();
    const recorded = await this.ledger.recordedHandKeys();
    const history = await this.ledger.listCashHistoryHands();
    const hands = botHandsFromHistory(history, roster).filter(
      (hand) => !recorded.has(`${hand.tableId}:${hand.handId}`),
    );
    if (hands.length === 0) return;
    await this.ledger.recordHands(hands);
    console.log(`[bots] backfilled persona analytics from ${hands.length} historical hands`);
  }

  private async ensureRoster(): Promise<BotPersona[]> {
    const current = this.site.getBotPersonas();
    const stored = await this.ledger.hasStoredBotPersonas();
    if (stored) return current;

    const merged = [...current];
    const ids = new Set(merged.map((persona) => persona.id));
    const names = new Set(merged.map((persona) => persona.name.toLowerCase()));
    for (const row of await this.ledger.distinctPersonas()) {
      if (merged.length >= MAX_BOT_PERSONAS) break;
      if (ids.has(row.id) || names.has(row.name.toLowerCase())) continue;
      const personality: BotPersonalityId = isBotPersonalityId(row.personality)
        ? row.personality
        : 'balanced';
      const persona = normalizeBotPersona(
        { id: row.id, name: row.name, personality, enabled: true },
        merged.length,
      );
      if (!persona) continue;
      merged.push(persona);
      ids.add(persona.id);
      names.add(persona.name.toLowerCase());
    }
    return this.site.setBotPersonas(merged);
  }
}

import { describe, expect, it } from 'vitest';
import {
  attributeBotVsHumans,
  defaultBotPersonas,
  foldBotPersonaAnalytics,
  normalizeBotPersonas,
  personaIdFromBotUserId,
  pickBotPersona,
  resolveAnalyticsPersonaId,
} from './bot-personas.js';
import { MemoryBotPersonaLedger } from './bot-persona.store.js';

describe('bot personas', () => {
  it('seeds human-like table bots for every personality', () => {
    const personas = defaultBotPersonas();
    expect(personas.map((p) => p.name)).toEqual([
      'Ayush',
      'Harshada',
      'Ankita',
      'Happy',
      'Ashwin',
      'Shiya',
      'Prerna',
      'Aarav',
      'Virat',
      'Rohit',
      'Jasmine',
      'Smriti',
      'Narendra',
      'Mira',
      'Guddu',
    ]);
    expect(personas.length).toBeGreaterThanOrEqual(11);
    expect(new Set(personas.map((p) => p.personality)).size).toBe(11);
    expect(personas.every((p) => p.enabled && p.name && p.id)).toBe(true);
  });

  it('normalizes names, ids, and duplicate rows', () => {
    const personas = normalizeBotPersonas([
      { id: 'Maya!', name: 'Maya', personality: 'passive', enabled: true },
      { name: 'Maya', personality: 'aggro' },
      { name: 'Blake', personality: 'not-a-style' },
      { name: '' },
    ]);
    expect(personas).toEqual([
      { id: 'maya', name: 'Maya', personality: 'passive', enabled: true },
      { id: 'blake', name: 'Blake', personality: 'balanced', enabled: true },
    ]);
  });

  it('picks a free persona and prefers the requested styles', () => {
    const personas = defaultBotPersonas();
    const picked = pickBotPersona(personas, {
      takenNames: new Set(['Ayush']),
      occupiedIds: new Set(['harshada']),
      preferred: ['nit'],
    });
    expect(picked?.personality).toBe('nit');
    expect(picked?.name).not.toBe('Ayush');
    expect(picked?.id).not.toBe('harshada');
  });

  it('reads a persona id from a styled bot user id', () => {
    expect(personaIdFromBotUserId('bot:nit:helen')).toBe('helen');
    expect(personaIdFromBotUserId('u1')).toBeNull();
  });

  it('resolves analytics ids only for named table bots', () => {
    const personas = defaultBotPersonas();
    expect(resolveAnalyticsPersonaId('bot:balanced:ayush', 'Ayush', personas)).toBe('ayush');
    expect(resolveAnalyticsPersonaId('bot:tight:off-0', 'Harshada', personas)).toBe('harshada');
    expect(resolveAnalyticsPersonaId('bot:tight:xyz', 'SolidRock', personas)).toBeNull();
  });

  it('attributes bot chips against humans and ignores bot-vs-bot swings', () => {
    const mixed = attributeBotVsHumans([
      { userId: 'u1', net: 50 },
      { userId: 'bot:nit:helen', net: -80 },
      { userId: 'bot:aggro:blake', net: 30 },
    ]);
    expect(mixed.get('bot:nit:helen')).toBe(-50);
    expect(mixed.get('bot:aggro:blake')).toBe(0);

    const botsOnly = attributeBotVsHumans([
      { userId: 'bot:nit:helen', net: 40 },
      { userId: 'bot:aggro:blake', net: -40 },
    ]);
    expect(botsOnly.get('bot:nit:helen')).toBe(0);
    expect(botsOnly.get('bot:aggro:blake')).toBe(0);
  });

  it('records signed nets and folds personality analytics', async () => {
    const ledger = new MemoryBotPersonaLedger();
    await ledger.recordHand({
      tableId: 't1',
      handId: 'h1',
      isPrivate: false,
      matchmade: true,
      bots: [
        {
          personaId: 'helen',
          userId: 'bot:nit:helen',
          name: 'Helen',
          personality: 'nit',
          net: -120,
          vsHumans: -120,
        },
      ],
    });
    await ledger.recordHand({
      tableId: 't2',
      handId: 'h2',
      isPrivate: true,
      matchmade: false,
      bots: [
        {
          personaId: 'helen',
          userId: 'bot:nit:helen',
          name: 'Helen',
          personality: 'nit',
          net: 40,
          vsHumans: 40,
        },
      ],
    });
    const roster = [{ id: 'helen', name: 'Helen', personality: 'nit' as const, enabled: true }];
    const analytics = await ledger.analytics(roster);
    const nit = analytics.personalities.find((row) => row.personality === 'nit')!;
    const helen = analytics.personas.find((row) => row.id === 'helen')!;
    expect(nit).toMatchObject({ hands: 2, wins: 1, net: -80, vsHumans: -80, publicHands: 1, privateHands: 1 });
    expect(helen).toMatchObject({ hands: 2, net: -80, vsHumans: -80 });
    expect(analytics.personas).toHaveLength(1);
    expect(foldBotPersonaAnalytics([], []).personalities).toHaveLength(11);
    expect(foldBotPersonaAnalytics([], []).personas).toHaveLength(0);
  });

  it('ignores chip rows from bots that are not on the named roster', () => {
    const analytics = foldBotPersonaAnalytics(defaultBotPersonas(), [
      {
        personaId: 'solidrock',
        name: 'SolidRock',
        personality: 'tight',
        net: 200,
        vsHumans: 200,
        isPrivate: false,
      },
      {
        personaId: 'ayush',
        name: 'Ayush',
        personality: 'balanced',
        net: -40,
        vsHumans: -40,
        isPrivate: true,
      },
    ]);
    expect(analytics.personas.map((row) => row.id)).toEqual(defaultBotPersonas().map((row) => row.id));
    expect(analytics.personas.find((row) => row.id === 'ayush')).toMatchObject({ hands: 1, net: -40 });
    expect(analytics.personalities.find((row) => row.personality === 'tight')).toMatchObject({
      hands: 0,
      net: 0,
    });
    expect(analytics.personalities.find((row) => row.personality === 'balanced')).toMatchObject({
      hands: 1,
      net: -40,
    });
  });
});

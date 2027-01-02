import {
  BOT_PERSONALITY_IDS,
  isBotPersonalityId,
  isBotUserId,
  type BotPersonalityId,
} from '@poker/engine';

export const MAX_BOT_PERSONAS = 80;
export const MAX_BOT_PERSONA_ID_LEN = 32;
export const MAX_BOT_PERSONA_NAME_LEN = 24;

/** Named table-only bot. Not a user account: it can only sit and play. */
export interface BotPersona {
  id: string;
  name: string;
  personality: BotPersonalityId;
  enabled: boolean;
}

export interface BotHandPlayerNet {
  userId: string;
  net: number;
}

export interface BotHandBotResult {
  personaId: string | null;
  userId: string;
  name: string;
  personality: BotPersonalityId;
  net: number;
  vsHumans: number;
}

export interface BotHandResult {
  tableId: string;
  handId: string;
  isPrivate: boolean;
  matchmade: boolean;
  bots: BotHandBotResult[];
  at?: number;
}

export interface BotPersonaStats {
  hands: number;
  wins: number;
  net: number;
  vsHumans: number;
  publicHands: number;
  privateHands: number;
}

export interface BotPersonaAnalyticsRow extends BotPersonaStats {
  id: string;
  name: string;
  personality: BotPersonalityId;
}

export interface BotPersonalityAnalyticsRow extends BotPersonaStats {
  personality: BotPersonalityId;
}

export interface BotPersonaAnalytics {
  personalities: BotPersonalityAnalyticsRow[];
  personas: BotPersonaAnalyticsRow[];
}

const DEFAULT_PERSONA_SEEDS: ReadonlyArray<{ name: string; personality: BotPersonalityId }> = [
  { name: 'Ayush', personality: 'balanced' },
  { name: 'Harshada', personality: 'tight' },
  { name: 'Ankita', personality: 'loose' },
  { name: 'Happy', personality: 'aggro' },
  { name: 'Ashwin', personality: 'passive' },
  { name: 'Shiya', personality: 'maniac' },
  { name: 'Prerna', personality: 'caller' },
  { name: 'Aarav', personality: 'nit' },
  { name: 'Virat', personality: 'lag' },
  { name: 'Rohit', personality: 'humanoid' },
  { name: 'Jasmine', personality: 'exploiter' },
  { name: 'Smriti', personality: 'balanced' },
  { name: 'Narendra', personality: 'tight' },
  { name: 'Mira', personality: 'aggro' },
  { name: 'Guddu', personality: 'humanoid' },
];

export function slugBotPersonaId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_BOT_PERSONA_ID_LEN);
}

export function defaultBotPersonas(): BotPersona[] {
  return DEFAULT_PERSONA_SEEDS.map((seed) => ({
    id: slugBotPersonaId(seed.name),
    name: seed.name,
    personality: seed.personality,
    enabled: true,
  }));
}

export function cloneBotPersona(persona: BotPersona): BotPersona {
  return { ...persona };
}

export function normalizeBotPersona(raw: unknown, index: number): BotPersona | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const name =
    typeof o.name === 'string' ? o.name.trim().slice(0, MAX_BOT_PERSONA_NAME_LEN) : '';
  if (!name) return null;
  const idSource = typeof o.id === 'string' && o.id.trim() ? o.id : name || `persona-${index + 1}`;
  const id = slugBotPersonaId(idSource) || `persona-${index + 1}`;
  const personality = isBotPersonalityId(typeof o.personality === 'string' ? o.personality : null)
    ? (o.personality as BotPersonalityId)
    : 'balanced';
  return {
    id,
    name,
    personality,
    enabled: o.enabled !== false,
  };
}

export function normalizeBotPersonas(raw: unknown): BotPersona[] {
  if (!Array.isArray(raw)) return defaultBotPersonas();
  const out: BotPersona[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  for (let i = 0; i < raw.length && out.length < MAX_BOT_PERSONAS; i++) {
    const persona = normalizeBotPersona(raw[i], i);
    if (!persona) continue;
    let id = persona.id;
    let n = 2;
    while (seenIds.has(id)) {
      const suffix = `-${n++}`;
      id = `${persona.id.slice(0, MAX_BOT_PERSONA_ID_LEN - suffix.length)}${suffix}`;
    }
    const nameKey = persona.name.toLowerCase();
    if (seenNames.has(nameKey)) continue;
    seenIds.add(id);
    seenNames.add(nameKey);
    out.push({ ...persona, id });
  }
  return out;
}

/** Persona id encoded in `bot:{style}:{personaId}` or `bot:{personaId}`. */
export function personaIdFromBotUserId(userId: string | null | undefined): string | null {
  if (!isBotUserId(userId)) return null;
  const rest = userId!.slice('bot:'.length);
  const split = rest.indexOf(':');
  const id = split > 0 ? rest.slice(split + 1) : rest;
  return id.trim() || null;
}

/** Named-roster id for a seated bot, or null when the bot is not a named table bot. */
export function resolveAnalyticsPersonaId(
  userId: string | null | undefined,
  name: string | null | undefined,
  personas: readonly BotPersona[],
): string | null {
  const encoded = personaIdFromBotUserId(userId);
  if (encoded && personas.some((persona) => persona.id === encoded)) return encoded;
  const needle = (name ?? '').trim().toLowerCase();
  if (!needle) return null;
  return personas.find((persona) => persona.name.toLowerCase() === needle)?.id ?? null;
}

export function preferredPersonalitiesFromStyles(styles: {
  defaultPersonality?: BotPersonalityId | null;
  namePersonalities?: Record<string, BotPersonalityId> | null;
} | null): BotPersonalityId[] {
  const ids = new Set<BotPersonalityId>();
  if (styles?.defaultPersonality && isBotPersonalityId(styles.defaultPersonality)) {
    ids.add(styles.defaultPersonality);
  }
  if (styles?.namePersonalities) {
    for (const value of Object.values(styles.namePersonalities)) {
      if (isBotPersonalityId(value)) ids.add(value);
    }
  }
  return [...ids];
}

export function pickBotPersona(
  personas: readonly BotPersona[],
  opts: {
    takenNames: ReadonlySet<string>;
    occupiedIds: ReadonlySet<string>;
    preferred?: readonly BotPersonalityId[];
  },
): BotPersona | null {
  const taken = new Set([...opts.takenNames].map((n) => n.toLowerCase()));
  const free = personas.filter(
    (p) => p.enabled && !opts.occupiedIds.has(p.id) && !taken.has(p.name.toLowerCase()),
  );
  if (free.length === 0) return null;
  const preferred = new Set(opts.preferred ?? []);
  const pool = preferred.size > 0 ? free.filter((p) => preferred.has(p.personality)) : free;
  const choices = pool.length > 0 ? pool : free;
  return choices[Math.floor(Math.random() * choices.length)] ?? null;
}

function emptyStats(): BotPersonaStats {
  return { hands: 0, wins: 0, net: 0, vsHumans: 0, publicHands: 0, privateHands: 0 };
}

function addHand(stats: BotPersonaStats, row: { net: number; vsHumans: number; isPrivate: boolean }): void {
  stats.hands += 1;
  if (row.net > 0) stats.wins += 1;
  stats.net += row.net;
  stats.vsHumans += row.vsHumans;
  if (row.isPrivate) stats.privateHands += 1;
  else stats.publicHands += 1;
}

function distributeSigned(
  total: number,
  parts: readonly { userId: string; weight: number }[],
  weightTotal: number,
): Map<string, number> {
  const out = new Map<string, number>();
  if (parts.length === 0 || weightTotal <= 0 || total === 0) return out;
  const sign = total < 0 ? -1 : 1;
  const absTotal = Math.abs(total);
  const raw = parts.map((part) => {
    const exact = (absTotal * part.weight) / weightTotal;
    return { userId: part.userId, whole: Math.floor(exact), frac: exact - Math.floor(exact) };
  });
  let used = raw.reduce((sum, row) => sum + row.whole, 0);
  raw.sort((a, b) => b.frac - a.frac);
  for (const row of raw) {
    if (used >= absTotal) break;
    row.whole += 1;
    used += 1;
  }
  for (const row of raw) out.set(row.userId, sign * row.whole);
  return out;
}

/**
 * Split each bot's result into chips moved against humans.
 * Bot-vs-bot transfers stay out of `vsHumans`.
 */
export function attributeBotVsHumans(players: readonly BotHandPlayerNet[]): Map<string, number> {
  const out = new Map<string, number>();
  const humans = players.filter((p) => p.userId && !isBotUserId(p.userId));
  const bots = players.filter((p) => isBotUserId(p.userId));
  for (const bot of bots) out.set(bot.userId, 0);
  if (humans.length === 0 || bots.length === 0) return out;
  const humanNet = humans.reduce((sum, p) => sum + p.net, 0);
  if (humanNet === 0) return out;
  if (humanNet > 0) {
    const losers = bots.filter((b) => b.net < 0);
    const lossTotal = losers.reduce((sum, b) => sum + -b.net, 0);
    const split = distributeSigned(
      -humanNet,
      losers.map((b) => ({ userId: b.userId, weight: -b.net })),
      lossTotal,
    );
    for (const [id, value] of split) out.set(id, value);
    return out;
  }
  const winners = bots.filter((b) => b.net > 0);
  const winTotal = winners.reduce((sum, b) => sum + b.net, 0);
  const split = distributeSigned(
    -humanNet,
    winners.map((b) => ({ userId: b.userId, weight: b.net })),
    winTotal,
  );
  for (const [id, value] of split) out.set(id, value);
  return out;
}

export function emptyBotPersonaAnalytics(personas: readonly BotPersona[]): BotPersonaAnalytics {
  return {
    personalities: BOT_PERSONALITY_IDS.map((personality) => ({
      personality,
      ...emptyStats(),
    })),
    personas: personas.map((persona) => ({
      id: persona.id,
      name: persona.name,
      personality: persona.personality,
      ...emptyStats(),
    })),
  };
}

export function foldBotPersonaAnalytics(
  personas: readonly BotPersona[],
  rows: readonly {
    personaId: string | null;
    name: string;
    personality: BotPersonalityId;
    net: number;
    vsHumans: number;
    isPrivate: boolean;
  }[],
): BotPersonaAnalytics {
  const analytics = emptyBotPersonaAnalytics(personas);
  const byPersonality = new Map(analytics.personalities.map((row) => [row.personality, row]));
  const byPersona = new Map(analytics.personas.map((row) => [row.id, row]));
  for (const row of rows) {
    if (!row.personaId) continue;
    const persona = byPersona.get(row.personaId);
    if (!persona) continue;
    const personality = byPersonality.get(persona.personality);
    if (personality) addHand(personality, row);
    addHand(persona, row);
  }
  return analytics;
}

import {
  BOT_PERSONALITY_IDS,
  isBotPersonalityId,
  type BotPersonalityId,
} from '@poker/engine';
import type { BotPersona } from '@/lib/api';

export const MAX_BOT_PERSONAS = 80;
export const MAX_BOT_PERSONA_ID_LEN = 32;
export const MAX_BOT_PERSONA_NAME_LEN = 24;

export type BotPersonasImportMode = 'merge' | 'replace';

export type ParseBotPersonasJsonResult =
  | { ok: true; personas: BotPersona[] }
  | { ok: false; errors: string[] };

export type ApplyBotPersonasImportResult =
  | { ok: true; personas: BotPersona[]; added: number; replaced: number }
  | { ok: false; errors: string[] };

const DEFAULTS: Array<{ name: string; personality: BotPersonalityId }> = [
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
  return DEFAULTS.map((row) => ({
    id: slugBotPersonaId(row.name),
    name: row.name,
    personality: row.personality,
    enabled: true,
  }));
}

export function emptyBotPersona(): BotPersona {
  return { id: `persona-${Date.now().toString(36)}`, name: '', personality: 'balanced', enabled: true };
}

export function formatSignedChips(n: number): string {
  const v = Math.trunc(n);
  const sign = v > 0 ? '+' : '';
  return `${sign}${v.toLocaleString()}`;
}

function cloneBotPersona(persona: BotPersona): BotPersona {
  return {
    id: persona.id,
    name: persona.name,
    personality: persona.personality,
    enabled: persona.enabled,
  };
}

/** Pretty-print the named table-bot roster for clipboard export. */
export function serializeBotPersonasJson(personas: BotPersona[]): string {
  const payload = {
    personas: personas.map((persona) => ({
      id: persona.id,
      name: persona.name,
      personality: persona.personality,
      enabled: persona.enabled,
    })),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

/**
 * Parse pasted named-bot JSON. Accepts a persona array, `{ "personas": [...] }`,
 * or a single persona object.
 */
export function parseBotPersonasJson(text: string): ParseBotPersonasJsonResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, errors: ['Paste JSON for one or more named bots'] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed) as unknown;
  } catch {
    return { ok: false, errors: ['Invalid JSON — check brackets, commas, and quotes'] };
  }

  let list: unknown[];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const o = parsed as Record<string, unknown>;
    if (Array.isArray(o.personas)) {
      list = o.personas;
    } else if ('name' in o || 'id' in o || 'personality' in o) {
      list = [parsed];
    } else {
      return {
        ok: false,
        errors: [
          'JSON must be an array of named bots, { "personas": [...] }, or one bot object',
        ],
      };
    }
  } else {
    return {
      ok: false,
      errors: [
        'JSON must be an array of named bots, { "personas": [...] }, or one bot object',
      ],
    };
  }

  if (list.length === 0) {
    return { ok: false, errors: ['JSON array is empty — include at least one named bot'] };
  }
  if (list.length > MAX_BOT_PERSONAS) {
    return {
      ok: false,
      errors: [`Too many named bots in JSON (max ${MAX_BOT_PERSONAS}; got ${list.length})`],
    };
  }

  const personas: BotPersona[] = [];
  const usedIds = new Set<string>();
  const usedNames = new Set<string>();
  const errors: string[] = [];

  for (let i = 0; i < list.length; i++) {
    const persona = parseOneImportedPersona(list[i], i, errors);
    if (!persona) continue;
    if (usedIds.has(persona.id)) {
      errors.push(`Bot ${i + 1}: duplicate id "${persona.id}"`);
      continue;
    }
    const nameKey = persona.name.toLowerCase();
    if (usedNames.has(nameKey)) {
      errors.push(`Bot ${i + 1}: duplicate name "${persona.name}"`);
      continue;
    }
    usedIds.add(persona.id);
    usedNames.add(nameKey);
    personas.push(persona);
  }

  if (errors.length > 0) return { ok: false, errors };
  if (personas.length === 0) {
    return { ok: false, errors: ['No valid named bots found in JSON'] };
  }
  return { ok: true, personas };
}

function parseOneImportedPersona(
  raw: unknown,
  index: number,
  errors: string[],
): BotPersona | null {
  const label = `Bot ${index + 1}`;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push(`${label}: must be an object with name and personality`);
    return null;
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.name !== 'string' || !o.name.trim()) {
    errors.push(`${label}: name is required`);
    return null;
  }
  const name = o.name.trim();
  if (name.length > MAX_BOT_PERSONA_NAME_LEN) {
    errors.push(`${label}: name must be ${MAX_BOT_PERSONA_NAME_LEN} characters or fewer`);
    return null;
  }

  let id: string;
  if (o.id == null || o.id === '') {
    id = slugBotPersonaId(name);
  } else if (typeof o.id !== 'string') {
    errors.push(`${label}: id must be a string`);
    return null;
  } else {
    id = slugBotPersonaId(o.id);
    if (!id) {
      errors.push(`${label}: id must use letters, numbers, - or _`);
      return null;
    }
  }
  if (!id) {
    errors.push(`${label}: could not build an id from name "${name}"`);
    return null;
  }

  if (o.personality != null && o.personality !== '') {
    if (typeof o.personality !== 'string' || !isBotPersonalityId(o.personality)) {
      errors.push(
        `${label}: personality must be one of ${BOT_PERSONALITY_IDS.join(', ')}`,
      );
      return null;
    }
  }
  const personality = isBotPersonalityId(typeof o.personality === 'string' ? o.personality : null)
    ? (o.personality as BotPersonalityId)
    : 'balanced';

  if (o.enabled != null && typeof o.enabled !== 'boolean') {
    errors.push(`${label}: enabled must be true or false`);
    return null;
  }

  return {
    id,
    name,
    personality,
    enabled: o.enabled !== false,
  };
}

/**
 * Merge imported named bots into existing (by id) or replace the full list.
 * Does not auto-save — caller should update local state then Save.
 */
export function applyBotPersonasImport(
  existing: BotPersona[],
  imported: BotPersona[],
  mode: BotPersonasImportMode,
): ApplyBotPersonasImportResult {
  if (imported.length === 0) {
    return { ok: false, errors: ['Import list is empty'] };
  }
  if (mode === 'replace') {
    if (imported.length > MAX_BOT_PERSONAS) {
      return {
        ok: false,
        errors: [`Too many named bots (max ${MAX_BOT_PERSONAS}; got ${imported.length})`],
      };
    }
    return {
      ok: true,
      personas: imported.map(cloneBotPersona),
      added: imported.length,
      replaced: existing.length,
    };
  }

  const byId = new Map(existing.map((persona) => [persona.id, cloneBotPersona(persona)]));
  let added = 0;
  let replaced = 0;
  for (const raw of imported) {
    const next = cloneBotPersona(raw);
    if (byId.has(next.id)) {
      byId.set(next.id, next);
      replaced += 1;
    } else {
      byId.set(next.id, next);
      added += 1;
    }
  }
  const merged = [...byId.values()];
  if (merged.length > MAX_BOT_PERSONAS) {
    return {
      ok: false,
      errors: [
        `Merge would exceed ${MAX_BOT_PERSONAS} named bots (would be ${merged.length}). Remove some first or use Replace.`,
      ],
    };
  }
  const seenNames = new Set<string>();
  for (const persona of merged) {
    const nameKey = persona.name.toLowerCase();
    if (seenNames.has(nameKey)) {
      return {
        ok: false,
        errors: [`Merge would create a duplicate name "${persona.name}"`],
      };
    }
    seenNames.add(nameKey);
  }
  return { ok: true, personas: merged, added, replaced };
}

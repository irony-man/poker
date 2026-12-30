import {
  MAX_TROPHIES,
  cloneTrophies,
  normalizeTrophies,
  type TrophyDefinition,
} from '@poker/protocol';

export type TrophiesImportMode = 'merge' | 'replace';

export type ParseTrophiesJsonResult =
  | { ok: true; trophies: TrophyDefinition[] }
  | { ok: false; errors: string[] };

export type ApplyTrophiesImportResult =
  | { ok: true; trophies: TrophyDefinition[]; added: number; replaced: number }
  | { ok: false; errors: string[] };

/** Pretty-print the current catalog for clipboard / file export. */
export function serializeTrophiesJson(trophies: TrophyDefinition[]): string {
  const payload = {
    trophies: trophies.map((trophy, index) => ({
      id: trophy.id,
      title: trophy.title,
      criteria: trophy.criteria,
      metric: trophy.metric,
      threshold: trophy.threshold,
      badgeImage: trophy.badgeImage,
      badgeAlt: trophy.badgeAlt,
      enabled: trophy.enabled,
      sort: index,
    })),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

/**
 * Parse pasted trophy JSON. Accepts a trophy array, `{ "trophies": [...] }`,
 * or a single trophy object.
 */
export function parseTrophiesJson(text: string): ParseTrophiesJsonResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, errors: ['Paste JSON for one or more trophies'] };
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
    if (Array.isArray(o.trophies)) {
      list = o.trophies;
    } else if ('metric' in o || 'title' in o || 'id' in o) {
      list = [parsed];
    } else {
      return {
        ok: false,
        errors: ['JSON must be an array of trophies, { "trophies": [...] }, or one trophy object'],
      };
    }
  } else {
    return {
      ok: false,
      errors: ['JSON must be an array of trophies, { "trophies": [...] }, or one trophy object'],
    };
  }

  if (list.length === 0) {
    return { ok: false, errors: ['JSON array is empty — include at least one trophy'] };
  }
  if (list.length > MAX_TROPHIES) {
    return {
      ok: false,
      errors: [`Too many trophies in JSON (max ${MAX_TROPHIES}; got ${list.length})`],
    };
  }

  const trophies = normalizeTrophies(list);
  if (trophies.length === 0) {
    return {
      ok: false,
      errors: [
        'No valid trophies found — each row needs a title, a metric, and a threshold of 1+',
      ],
    };
  }
  if (trophies.length < list.length) {
    return {
      ok: false,
      errors: [
        `Only ${trophies.length} of ${list.length} rows were valid — fix or drop invalid trophies (blank title, missing metric, etc.)`,
      ],
    };
  }
  return { ok: true, trophies };
}

/** Merge imported trophies into existing (by id) or replace the full list. */
export function applyTrophiesImport(
  existing: TrophyDefinition[],
  imported: TrophyDefinition[],
  mode: TrophiesImportMode,
): ApplyTrophiesImportResult {
  if (imported.length === 0) {
    return { ok: false, errors: ['Import list is empty'] };
  }
  if (mode === 'replace') {
    if (imported.length > MAX_TROPHIES) {
      return {
        ok: false,
        errors: [`Too many trophies (max ${MAX_TROPHIES}; got ${imported.length})`],
      };
    }
    return {
      ok: true,
      trophies: cloneTrophies(imported).map((trophy, index) => ({ ...trophy, sort: index })),
      added: imported.length,
      replaced: existing.length,
    };
  }

  const byId = new Map(existing.map((trophy) => [trophy.id, trophy]));
  let added = 0;
  let replaced = 0;
  for (const trophy of imported) {
    if (byId.has(trophy.id)) {
      byId.set(trophy.id, { ...trophy });
      replaced += 1;
    } else {
      byId.set(trophy.id, { ...trophy });
      added += 1;
    }
  }
  const merged = [...byId.values()];
  if (merged.length > MAX_TROPHIES) {
    return {
      ok: false,
      errors: [
        `Merge would exceed ${MAX_TROPHIES} trophies (got ${merged.length}). Remove some first or use Replace.`,
      ],
    };
  }
  return {
    ok: true,
    trophies: merged.map((trophy, index) => ({ ...trophy, sort: index })),
    added,
    replaced,
  };
}

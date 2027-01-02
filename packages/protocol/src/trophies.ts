/** Admin-managed trophy catalog. Players earn a trophy when a stat reaches its threshold. */

export const TROPHY_METRICS = [
  'hands_played',
  'hands_won',
  'showdowns_won',
  'contests_played',
  'contest_wins',
  'friends',
  'heads_up_tables',
  'private_tables_hosted',
  'learn_modules',
] as const;

export type KnownTrophyMetric = (typeof TROPHY_METRICS)[number];
/** Built-in or custom admin metric slug, e.g. `hands_played` or `river_outer_wins`. */
export type TrophyMetric = string;

export const TROPHY_METRIC_LABELS: Record<KnownTrophyMetric, string> = {
  hands_played: 'Hands played',
  hands_won: 'Hands won',
  showdowns_won: 'Showdowns won',
  contests_played: 'Contests played',
  contest_wins: 'Contest wins',
  friends: 'Friends',
  heads_up_tables: 'Heads-up tables',
  private_tables_hosted: 'Private tables hosted',
  learn_modules: 'Learn modules finished',
};

export interface TrophyDefinition {
  id: string;
  title: string;
  criteria: string;
  metric: TrophyMetric;
  threshold: number;
  badgeImage: string;
  badgeAlt: string;
  enabled: boolean;
  sort: number;
}

export interface TrophyShelfItem {
  id: string;
  title: string;
  criteria: string;
  metric: TrophyMetric;
  threshold: number;
  badgeImage: string;
  badgeAlt: string;
  earned: boolean;
  earnedAt: number | null;
  progress: number;
}

export const MAX_TROPHIES = 24;
export const MAX_FEATURED_TROPHIES = 5;
export const MAX_TROPHY_ID_CHARS = 64;
export const MAX_TROPHY_TITLE_CHARS = 80;
export const MAX_TROPHY_CRITERIA_CHARS = 200;
export const MAX_TROPHY_ALT_CHARS = 200;
export const MAX_TROPHY_IMAGE_CHARS = 500;
export const MAX_TROPHY_THRESHOLD = 1_000_000;
export const MAX_TROPHY_METRIC_CHARS = 64;
export const DEFAULT_TROPHY_BADGE = '/art/art-trophy.webp';

const LEARN_MODULE_IDS = ['rank', 'flow', 'bet', 'tips', 'quiz', 'practice'] as const;

export function isKnownTrophyMetric(value: unknown): value is KnownTrophyMetric {
  return typeof value === 'string' && (TROPHY_METRICS as readonly string[]).includes(value);
}

/** Accept a built-in metric or any slug an admin imports. */
export function normalizeTrophyMetric(value: unknown): TrophyMetric | null {
  if (typeof value !== 'string') return null;
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, MAX_TROPHY_METRIC_CHARS);
  return slug || null;
}

export function isTrophyMetric(value: unknown): value is TrophyMetric {
  return normalizeTrophyMetric(value) != null;
}

export function trophyMetricLabel(metric: TrophyMetric): string {
  if (isKnownTrophyMetric(metric)) return TROPHY_METRIC_LABELS[metric];
  return metric.replace(/_/g, ' ');
}

export function defaultTrophyCriteria(metric: TrophyMetric, threshold: number): string {
  const n = Math.max(1, Math.floor(threshold));
  const label = trophyMetricLabel(metric).toLowerCase();
  return `Reach ${n.toLocaleString('en-US')} ${label}`;
}

export const DEFAULT_TROPHIES: readonly TrophyDefinition[] = [
  {
    id: 'hundred_hands',
    title: 'Hundred hands',
    criteria: 'Play 100 hands',
    metric: 'hands_played',
    threshold: 100,
    badgeImage: DEFAULT_TROPHY_BADGE,
    badgeAlt: 'Hundred hands trophy',
    enabled: true,
    sort: 0,
  },
  {
    id: 'ten_wins',
    title: 'Ten wins',
    criteria: 'Win 10 hands',
    metric: 'hands_won',
    threshold: 10,
    badgeImage: DEFAULT_TROPHY_BADGE,
    badgeAlt: 'Ten wins trophy',
    enabled: true,
    sort: 1,
  },
  {
    id: 'contest_champ',
    title: 'Contest champ',
    criteria: 'Win a contest',
    metric: 'contest_wins',
    threshold: 1,
    badgeImage: DEFAULT_TROPHY_BADGE,
    badgeAlt: 'Contest champ trophy',
    enabled: true,
    sort: 2,
  },
  {
    id: 'table_host',
    title: 'Table host',
    criteria: 'Host a private table',
    metric: 'private_tables_hosted',
    threshold: 1,
    badgeImage: DEFAULT_TROPHY_BADGE,
    badgeAlt: 'Table host trophy',
    enabled: true,
    sort: 3,
  },
];

export function cloneTrophies(list: readonly TrophyDefinition[]): TrophyDefinition[] {
  return list.map((trophy) => ({ ...trophy }));
}

export function defaultTrophies(): TrophyDefinition[] {
  return cloneTrophies(DEFAULT_TROPHIES);
}

function slugTrophyId(raw: string, fallback: string): string {
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, MAX_TROPHY_ID_CHARS);
  return slug || fallback;
}

function normalizeImageRef(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, MAX_TROPHY_IMAGE_CHARS);
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/') || /^https:\/\//i.test(trimmed)) return trimmed;
  return fallback;
}

function asTrimmed(value: unknown, max: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, max);
  return trimmed || fallback;
}

function asThreshold(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_TROPHY_THRESHOLD, Math.max(1, Math.floor(n)));
}

/**
 * Normalize an admin trophy list.
 * `undefined` / non-array falls back to the default catalog.
 * An empty array stays empty so admins can clear the shelf.
 */
export function normalizeTrophies(raw: unknown): TrophyDefinition[] {
  if (raw === undefined || raw === null) return defaultTrophies();
  if (!Array.isArray(raw)) return defaultTrophies();
  const seen = new Set<string>();
  const out: TrophyDefinition[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_TROPHIES; i += 1) {
    const row = raw[i];
    if (!row || typeof row !== 'object') continue;
    const o = row as Record<string, unknown>;
    const metric = normalizeTrophyMetric(o.metric);
    if (!metric) continue;
    const threshold = asThreshold(o.threshold, 1);
    const title = asTrimmed(o.title, MAX_TROPHY_TITLE_CHARS, '');
    if (!title) continue;
    let id = slugTrophyId(typeof o.id === 'string' ? o.id : title, `trophy_${i + 1}`);
    if (seen.has(id)) {
      let n = 2;
      while (seen.has(`${id}_${n}`.slice(0, MAX_TROPHY_ID_CHARS))) n += 1;
      id = `${id}_${n}`.slice(0, MAX_TROPHY_ID_CHARS);
    }
    seen.add(id);
    const criteria = asTrimmed(o.criteria, MAX_TROPHY_CRITERIA_CHARS, defaultTrophyCriteria(metric, threshold));
    const sortRaw = typeof o.sort === 'number' && Number.isFinite(o.sort) ? Math.floor(o.sort) : i;
    out.push({
      id,
      title,
      criteria,
      metric,
      threshold,
      badgeImage: normalizeImageRef(o.badgeImage, DEFAULT_TROPHY_BADGE),
      badgeAlt: asTrimmed(o.badgeAlt, MAX_TROPHY_ALT_CHARS, title),
      enabled: o.enabled !== false,
      sort: sortRaw,
    });
  }
  out.sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
  return out.map((trophy, index) => ({ ...trophy, sort: index }));
}

/**
 * Normalize a stored featured-trophy list.
 * `null` / missing means the player has not chosen a shelf yet.
 * An empty array is a deliberate "show none" choice.
 */
export function normalizeFeaturedTrophyIds(raw: unknown): string[] | null {
  if (raw == null) return null;
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const id = item.trim().slice(0, MAX_TROPHY_ID_CHARS);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_FEATURED_TROPHIES) break;
  }
  return out;
}

/** Trophies shown on a profile shelf: chosen top 5, or the five most recently earned. */
export function trophiesForFeaturedShelf(
  trophies: TrophyShelfItem[],
  featuredIds: string[] | null | undefined,
): TrophyShelfItem[] {
  const earned = trophies.filter((trophy) => trophy.earned);
  if (featuredIds) {
    const byId = new Map(earned.map((trophy) => [trophy.id, trophy]));
    return featuredIds
      .map((id) => byId.get(id))
      .filter((trophy): trophy is TrophyShelfItem => trophy != null)
      .slice(0, MAX_FEATURED_TROPHIES);
  }
  return [...earned]
    .sort((a, b) => (b.earnedAt ?? 0) - (a.earnedAt ?? 0) || a.title.localeCompare(b.title))
    .slice(0, MAX_FEATURED_TROPHIES);
}

/** Count Learn modules marked done in a stored progress snapshot. */
export function learnModulesDone(progress: unknown): number {
  if (!progress || typeof progress !== 'object' || Array.isArray(progress)) return 0;
  const modules = (progress as { modules?: unknown }).modules;
  if (!modules || typeof modules !== 'object' || Array.isArray(modules)) return 0;
  let n = 0;
  for (const id of LEARN_MODULE_IDS) {
    const row = (modules as Record<string, unknown>)[id];
    if (row && typeof row === 'object' && (row as { status?: unknown }).status === 'done') n += 1;
  }
  return n;
}

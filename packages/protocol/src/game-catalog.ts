/** Admin-controlled Games catalog. Hidden games disappear from /games and their pages 404 for players; admins can still open them. */

export type GameCatalogId =
  | 'ludo'
  | 'snakes-ladders'
  | 'memory-match'
  | 'court-piece'
  | 'gadha-ladan'
  | 'teen-patti';

export interface GameCatalogItemConfig {
  id: GameCatalogId;
  visible: boolean;
}

export type GameCatalogConfig = GameCatalogItemConfig[];

export const GAME_CATALOG_IDS: readonly GameCatalogId[] = [
  'ludo',
  'snakes-ladders',
  'memory-match',
  'court-piece',
  'gadha-ladan',
  'teen-patti',
] as const;

export const DEFAULT_GAME_CATALOG: GameCatalogConfig = GAME_CATALOG_IDS.map((id) => ({
  id,
  visible: true,
}));

const GAME_PATHS: Record<GameCatalogId, readonly string[]> = {
  ludo: ['/ludo'],
  'snakes-ladders': ['/snakes'],
  'memory-match': ['/memory'],
  'court-piece': ['/court-piece', '/courtpiece'],
  'gadha-ladan': ['/gadha-ladan'],
  'teen-patti': ['/teen-patti'],
};

export function isGameCatalogId(value: unknown): value is GameCatalogId {
  return typeof value === 'string' && (GAME_CATALOG_IDS as readonly string[]).includes(value);
}

export function cloneGameCatalog(config: GameCatalogConfig): GameCatalogConfig {
  return config.map((item) => ({ ...item }));
}

/** Drops unknown ids and duplicates; ids missing from `raw` stay visible. */
export function normalizeGameCatalog(raw: unknown): GameCatalogConfig {
  if (!Array.isArray(raw)) return cloneGameCatalog(DEFAULT_GAME_CATALOG);
  const out: GameCatalogConfig = [];
  const seen = new Set<GameCatalogId>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const o = entry as Record<string, unknown>;
    if (!isGameCatalogId(o.id) || seen.has(o.id)) continue;
    seen.add(o.id);
    const fallback = DEFAULT_GAME_CATALOG.find((d) => d.id === o.id)!;
    out.push({
      id: o.id,
      visible: typeof o.visible === 'boolean' ? o.visible : fallback.visible,
    });
  }
  for (const d of DEFAULT_GAME_CATALOG) {
    if (!seen.has(d.id)) out.push({ ...d });
  }
  return out;
}

export function isGameVisible(config: GameCatalogConfig, id: GameCatalogId): boolean {
  const item = config.find((c) => c.id === id);
  return item ? item.visible : true;
}

function underPath(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

/** Game that owns a route, or null for the Games landing page and unrelated routes. */
export function gameIdForPath(pathname: string): GameCatalogId | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  for (const id of GAME_CATALOG_IDS) {
    if (GAME_PATHS[id].some((base) => underPath(path, base))) return id;
  }
  return null;
}

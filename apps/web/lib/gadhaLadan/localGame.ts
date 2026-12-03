import type { BotLevel, GadhaState } from '@poker/gadha-engine';

const PREFIX = 'gadha-ladan:';

export interface SavedGadhaGame {
  id: string;
  botLevel: BotLevel;
  state: GadhaState;
  statsRecorded: boolean;
}

export function newLocalId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return `local-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export function saveGadhaGame(game: SavedGadhaGame): void {
  sessionStorage.setItem(PREFIX + game.id, JSON.stringify(game));
}

export function loadGadhaGame(id: string): SavedGadhaGame | null {
  const raw = sessionStorage.getItem(PREFIX + id);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SavedGadhaGame;
    if (!parsed?.state?.seats || parsed.state.seats.length !== 4) return null;
    return parsed;
  } catch {
    return null;
  }
}

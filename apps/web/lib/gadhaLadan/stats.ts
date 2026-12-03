const KEY = 'gadha-ladan-stats';

export interface GadhaStats {
  games: number;
  safeFinishes: number;
  timesGadha: number;
  streak: number;
}

const EMPTY: GadhaStats = { games: 0, safeFinishes: 0, timesGadha: 0, streak: 0 };

export function readGadhaStats(): GadhaStats {
  if (typeof localStorage === 'undefined') return EMPTY;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '') as Partial<GadhaStats>;
    return {
      games: parsed.games ?? 0,
      safeFinishes: parsed.safeFinishes ?? 0,
      timesGadha: parsed.timesGadha ?? 0,
      streak: parsed.streak ?? 0,
    };
  } catch {
    return EMPTY;
  }
}

/** Local tally only. Does not touch the wallet. */
export function recordGadhaFinish(humanWasGadha: boolean): GadhaStats {
  const prev = readGadhaStats();
  const next: GadhaStats = {
    games: prev.games + 1,
    safeFinishes: prev.safeFinishes + (humanWasGadha ? 0 : 1),
    timesGadha: prev.timesGadha + (humanWasGadha ? 1 : 0),
    streak: humanWasGadha ? 0 : prev.streak + 1,
  };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

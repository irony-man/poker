import type { HandAnalysis, StreetActionKind } from '@poker/engine';

function actionScore(kind: StreetActionKind, equity: number): number | null {
  if (kind === 'small_blind' || kind === 'big_blind') return null;
  if (kind === 'fold') {
    if (equity <= 28) return 92;
    if (equity <= 42) return 70;
    if (equity <= 55) return 42;
    return 18;
  }
  if (kind === 'check') return equity >= 35 ? 78 : 68;
  if (kind === 'call') {
    if (equity >= 40) return 86;
    if (equity >= 28) return 64;
    return 28;
  }
  if (kind === 'bet' || kind === 'raise' || kind === 'allin') {
    if (equity >= 52) return 90;
    if (equity >= 38) return 68;
    if (equity >= 25) return 44;
    return 24;
  }
  return null;
}

/** 0–100 decision score from street equity versus the viewer's actions. */
export function coachScoreFromAnalysis(analysis: HandAnalysis): number | null {
  let total = 0;
  let count = 0;
  for (const street of analysis.streets) {
    const viewer = street.players.find((player) => player.isViewer);
    const equity = viewer?.winPct;
    if (equity == null) continue;
    for (const action of street.actions) {
      if (!action.isViewer) continue;
      const score = actionScore(action.kind, equity);
      if (score == null) continue;
      total += score;
      count += 1;
    }
  }
  if (count === 0) return null;
  return Math.max(0, Math.min(100, Math.round(total / count)));
}

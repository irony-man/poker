import type {
  CourtpieceMatchListItem,
  CourtpieceMatchRecord,
  CourtpieceStats,
} from '@poker/protocol';

/** The viewer's seat in a stored match, or null when they weren't seated. */
export function seatOfUser(match: CourtpieceMatchRecord, userId: string): number | null {
  const p = match.players.find((x) => x.userId === userId);
  return p ? p.seat : null;
}

export function toListItem(match: CourtpieceMatchRecord, userId: string | null): CourtpieceMatchListItem {
  const { deals, ...rest } = match;
  return {
    ...rest,
    dealCount: deals.length,
    youSeat: userId ? seatOfUser(match, userId) : null,
  };
}

/**
 * Career numbers for the hub "Your stats" card. Bots count as partners (shown as such);
 * best partner needs at least 2 matches together, ranked by win rate then matches.
 */
export function computeStats(matches: readonly CourtpieceMatchRecord[], userId: string): CourtpieceStats {
  let played = 0;
  let wins = 0;
  let courts = 0;
  let deals = 0;
  let tricks = 0;
  const partners = new Map<string, { userId: string | null; name: string; isBot: boolean; matches: number; wins: number }>();
  for (const m of matches) {
    const me = m.players.find((p) => p.userId === userId);
    if (!me) continue;
    played += 1;
    const won = m.winnerTeam === me.team;
    if (won) wins += 1;
    courts += m.deals.filter((d) => d.court && d.winningTeam === me.team).length;
    deals += m.deals.length;
    tricks += me.stats.tricks;
    const partner = m.players.find((p) => p.seat === (me.seat + 2) % 4);
    if (partner) {
      const key = partner.isBot ? `bot:${partner.name ?? ''}` : (partner.userId ?? `?${partner.name}`);
      const row = partners.get(key) ?? {
        userId: partner.isBot ? null : partner.userId,
        name: partner.name ?? 'Player',
        isBot: partner.isBot,
        matches: 0,
        wins: 0,
      };
      row.matches += 1;
      if (won) row.wins += 1;
      partners.set(key, row);
    }
  }
  const ranked = [...partners.values()]
    .filter((p) => p.matches >= 2 && p.wins > 0)
    .sort((a, b) => b.wins / b.matches - a.wins / a.matches || b.matches - a.matches);
  const best = ranked.find((p) => !p.isBot) ?? ranked[0] ?? null;
  return {
    matches: played,
    wins,
    winRate: played > 0 ? wins / played : 0,
    courts,
    deals,
    tricks,
    tricksPerDeal: deals > 0 ? Math.round((tricks / deals) * 10) / 10 : 0,
    bestPartner: best
      ? { ...best, winRate: best.matches > 0 ? best.wins / best.matches : 0 }
      : null,
  };
}

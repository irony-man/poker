import type { RecapYearPayload } from '@poker/protocol';
import { RECAP_MIN_HANDS } from '@poker/protocol';

export { RECAP_MIN_HANDS };

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? `Month ${month}`;
}

export function formatSignedChips(n: number): string {
  const abs = Math.abs(Math.round(n)).toLocaleString();
  if (n > 0) return `+${abs}`;
  if (n < 0) return `−${abs}`;
  return '0';
}

export function formatWinRate(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

export function recapSharePath(username: string, year: number): string {
  return `/u/${encodeURIComponent(username)}/recap/${year}`;
}

export function recapShareUrl(username: string, year: number, origin?: string): string {
  const path = recapSharePath(username, year);
  if (origin) return `${origin.replace(/\/$/, '')}${path}`;
  if (typeof window !== 'undefined') return `${window.location.origin}${path}`;
  return path;
}

/** Own Recap route, optionally preserving where the viewer opened it from. */
export function recapHref(year: number, from?: string | null): string {
  const base = `/recap/${year}`;
  const origin = from?.trim();
  if (!origin || !origin.startsWith('/') || origin.startsWith('//') || origin.includes('://')) {
    return base;
  }
  if (origin === '/recap' || origin.startsWith('/recap/')) return base;
  if (/^\/u\/[^/]+\/recap(\/|$)/.test(origin)) return base;
  return `${base}?from=${encodeURIComponent(origin)}`;
}

export function recapHeadline(data: RecapYearPayload): string {
  if (data.hands <= 0) return `${data.year} at POKR`;
  if (data.netChips > 0) return `${data.hands.toLocaleString()} hands · ${formatSignedChips(data.netChips)}`;
  return `${data.hands.toLocaleString()} hands in ${data.year}`;
}

export type RecapSlideId =
  | 'intro'
  | 'volume'
  | 'results'
  | 'pot'
  | 'hand'
  | 'mix'
  | 'rival'
  | 'stats'
  | 'banter'
  | 'closer';

export type RecapStatRow = {
  label: string;
  value: string;
};

export type RecapSlide = {
  id: RecapSlideId;
  eyebrow: string;
  headline: string;
  detail: string;
  accent?: string;
  /** Populated on the merged `stats` slide. */
  stats?: RecapStatRow[];
};

/** All year highlights in one list for the recap slide. */
export function buildRecapStatRows(data: RecapYearPayload): RecapStatRow[] {
  const rows: RecapStatRow[] = [
    { label: 'Hands', value: data.hands.toLocaleString() },
    { label: 'Tables', value: data.tables.toLocaleString() },
    { label: 'Wins', value: data.handsWon.toLocaleString() },
    { label: 'Win rate', value: formatWinRate(data.winRate) },
    { label: 'Net chips', value: formatSignedChips(data.netChips) },
  ];
  if (data.biggestPot > 0) {
    rows.push({
      label: 'Biggest pot',
      value: data.biggestPotTableName
        ? `${data.biggestPot.toLocaleString()} · ${data.biggestPotTableName}`
        : data.biggestPot.toLocaleString(),
    });
  }
  if (data.bestHandName) {
    rows.push({ label: 'Best hand', value: data.bestHandName });
  }
  rows.push({
    label: 'Vs players',
    value: `${data.vsPlayers.hands.toLocaleString()} hands`,
  });
  rows.push({
    label: 'Vs bots',
    value: `${data.vsBots.hands.toLocaleString()} hands`,
  });
  if (data.rival) {
    rows.push({
      label: 'Rival',
      value: `${data.rival.name} · ${data.rival.hands.toLocaleString()}`,
    });
  }
  if (data.busiestMonth) {
    rows.push({
      label: 'Busiest month',
      value: `${monthName(data.busiestMonth.month)} · ${data.busiestMonth.hands.toLocaleString()}`,
    });
  }
  return rows;
}

export function buildRecapSlides(
  data: RecapYearPayload,
  banter?: string | null,
): RecapSlide[] {
  const slides: RecapSlide[] = [
    {
      id: 'intro',
      eyebrow: 'POKR Recap',
      headline: `Your ${data.year} at POKR`,
      detail: data.name,
    },
    {
      id: 'volume',
      eyebrow: 'The grind',
      headline: data.hands.toLocaleString(),
      detail: `${data.tables.toLocaleString()} ${data.tables === 1 ? 'table' : 'tables'}${
        data.busiestMonth
          ? ` · busiest in ${monthName(data.busiestMonth.month)}`
          : ''
      }`,
      accent: 'hands played',
    },
    {
      id: 'results',
      eyebrow: 'Scoreboard',
      headline: formatWinRate(data.winRate),
      detail: `${data.handsWon.toLocaleString()} wins · net ${formatSignedChips(data.netChips)}`,
      accent: 'win rate',
    },
  ];

  if (data.biggestPot > 0) {
    slides.push({
      id: 'pot',
      eyebrow: 'Biggest pot',
      headline: data.biggestPot.toLocaleString(),
      detail: data.biggestPotTableName
        ? `at ${data.biggestPotTableName}`
        : 'chips in one pot',
      accent: 'chips',
    });
  }

  if (data.bestHandName) {
    slides.push({
      id: 'hand',
      eyebrow: 'Best hand shown',
      headline: data.bestHandName,
      detail: `Your strongest showdown in ${data.year}`,
    });
  }

  slides.push({
    id: 'mix',
    eyebrow: 'Who you played',
    headline: `${data.vsPlayers.hands.toLocaleString()} vs players`,
    detail: `${data.vsBots.hands.toLocaleString()} vs bots`,
  });

  if (data.rival) {
    slides.push({
      id: 'rival',
      eyebrow: 'Your rival',
      headline: data.rival.name,
      detail: `${data.rival.hands.toLocaleString()} hands across the felt`,
    });
  }

  slides.push({
    id: 'stats',
    eyebrow: `${data.year} at a glance`,
    headline: 'Your year',
    detail: 'Every number that mattered',
    stats: buildRecapStatRows(data),
  });

  if (banter?.trim()) {
    slides.push({
      id: 'banter',
      eyebrow: 'The Fun',
      headline: 'Your year, explained',
      detail: banter.trim(),
    });
  }

  slides.push({
    id: 'closer',
    eyebrow: `${data.year} Recap`,
    headline: recapHeadline(data),
    detail: banter?.trim() ? banter.trim() : 'Share your year at the tables',
  });

  return slides;
}

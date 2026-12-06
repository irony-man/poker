import type { RecapYearPayload } from '@poker/protocol';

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

export const RECAP_BANTER_TIMEOUT_MS = 45_000;
export const RECAP_BANTER_MAX_TOKENS = 220;
export const RECAP_BANTER_MAX_CHARS = 480;

export const RECAP_BANTER_SYSTEM = `You write a short year-recap-style roast for a Texas Hold'em year on POKR.
Tone: playful banter, lightly sarcastic, warm — never mean, toxic, or sexual.
Speak in second person ("you"). Reference the stats given; do not invent hands, wins, pots, or rivals.
2–4 sentences. No markdown, no bullet lists, no hashtags, no emojis.
End on a punchy closer that makes them want to share.`;

function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? `month ${month}`;
}

function pct(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

function signed(n: number): string {
  const abs = Math.abs(Math.round(n)).toLocaleString();
  if (n > 0) return `+${abs}`;
  if (n < 0) return `-${abs}`;
  return '0';
}

/** Compact stats block for the LLM user prompt. */
export function buildRecapBanterUserPrompt(data: RecapYearPayload): string {
  const lines = [
    `Player: ${data.name} (@${data.username})`,
    `Year: ${data.year}`,
    `Hands: ${data.hands} across ${data.tables} tables`,
    `Wins: ${data.handsWon} (${pct(data.winRate)} win rate)`,
    `Net chips: ${signed(data.netChips)}`,
    `Biggest pot: ${data.biggestPot.toLocaleString()}${
      data.biggestPotTableName ? ` at ${data.biggestPotTableName}` : ''
    }`,
    `Best hand shown: ${data.bestHandName ?? 'unknown'}`,
    `Vs players: ${data.vsPlayers.hands} hands (${data.vsPlayers.handsWon} won)`,
    `Vs bots: ${data.vsBots.hands} hands (${data.vsBots.handsWon} won)`,
  ];
  if (data.rival) {
    lines.push(`Rival: ${data.rival.name} (${data.rival.hands} shared hands)`);
  }
  if (data.busiestMonth) {
    lines.push(
      `Busiest month: ${monthName(data.busiestMonth.month)} (${data.busiestMonth.hands} hands)`,
    );
  }
  if (!data.complete) {
    lines.push('Note: stats may be truncated for a very active year.');
  }
  return `Write the ${data.year} POKR Recap roast from these stats:\n\n${lines.join('\n')}`;
}

export function buildRecapBanterPrompt(data: RecapYearPayload): {
  system: string;
  user: string;
} {
  return {
    system: RECAP_BANTER_SYSTEM,
    user: buildRecapBanterUserPrompt(data),
  };
}

/** Trim LLM output to a single shareable paragraph. */
export function clipRecapBanter(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let text = raw.trim();
  if (!text) return null;
  // Drop accidental quotes / markdown fences the model sometimes wraps.
  text = text.replace(/^```[\s\S]*?\n/, '').replace(/\n```$/, '').trim();
  text = text.replace(/^["“]|["”]$/g, '').trim();
  if (text.length > RECAP_BANTER_MAX_CHARS) {
    const cut = text.slice(0, RECAP_BANTER_MAX_CHARS - 1);
    const last = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    text = (last > 80 ? cut.slice(0, last + 1) : `${cut}…`).trim();
  }
  return text || null;
}

/** Deterministic fun summary when the LLM is offline / fails. */
export function fallbackRecapBanter(data: RecapYearPayload): string {
  const win = pct(data.winRate);
  const net = signed(data.netChips);
  const grind =
    data.busiestMonth != null
      ? ` ${monthName(data.busiestMonth.month)} was your busy season.`
      : '';
  const rival = data.rival
    ? ` ${data.rival.name} showed up in ${data.rival.hands} of your hands like rent was due.`
    : '';
  const pot =
    data.biggestPot > 0
      ? ` Biggest pot of the year: ${data.biggestPot.toLocaleString()} chips${
          data.biggestPotTableName ? ` at ${data.biggestPotTableName}` : ''
        }.`
      : '';
  const hand = data.bestHandName ? ` You flashed a ${data.bestHandName} when it counted.` : '';
  const vibe =
    data.netChips > 0
      ? 'The ledger smiled back — run it back.'
      : data.netChips < 0
        ? 'The felt took a cut, but the stories stuck. Shuffle up.'
        : 'Break-even energy with main-character vibes. Deal again.';
  return `You put in ${data.hands.toLocaleString()} hands in ${data.year} and won ${win} of them (${net} chips).${grind}${rival}${pot}${hand} ${vibe}`;
}

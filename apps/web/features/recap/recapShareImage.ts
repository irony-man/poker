import type { RecapYearPayload } from '@poker/protocol';
import {
  buildRecapStatRows,
  recapHeadline,
  type RecapSlide,
  type RecapSlideId,
  type RecapStatRow,
} from './recapFormat';

const CARD_W = 1080;
const CARD_H = 1350;
/** Same-origin mark so canvas export stays untainted. */
const LOGO_SRC = '/pokr-logo.webp';
const LOGO_H = 56;
/** Matches app display face (`Outfit` via next/font). */
const FONT = 'Outfit, "Segoe UI", system-ui, sans-serif';

function font(weight: number, sizePx: number): string {
  return `${weight} ${sizePx}px ${FONT}`;
}

async function ensureDisplayFont(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  try {
    await Promise.all([
      document.fonts.load(`600 32px ${FONT}`),
      document.fonts.load(`700 32px ${FONT}`),
      document.fonts.load(`800 72px ${FONT}`),
    ]);
  } catch {
    /* fall through — canvas will use the next available face */
  }
}

const COLORS = {
  cream: '#E6D9D7',
  gold: '#E8C15A',
  muted: 'rgba(230, 217, 215, 0.72)',
  faint: 'rgba(230, 217, 215, 0.55)',
  card: 'rgba(255, 255, 255, 0.08)',
  cardBorder: 'rgba(255, 255, 255, 0.12)',
} as const;

const SLIDE_GRADIENT: Record<RecapSlideId, [string, string, string]> = {
  intro: ['#1E0536', '#3D1766', '#5C1A6E'],
  volume: ['#170329', '#2B0B4A', '#1E0536'],
  results: ['#1E0536', '#22063D', '#0F3D2A'],
  pot: ['#2B0B4A', '#4A2A0A', '#1E0536'],
  hand: ['#1E0536', '#3A0D5C', '#4A1A3A'],
  mix: ['#170329', '#1E0536', '#2B0B4A'],
  rival: ['#2B0B4A', '#1E0536', '#3D1766'],
  stats: ['#170329', '#2B0B4A', '#1E0536'],
  banter: ['#2B0B4A', '#3D1766', '#1E0536'],
  closer: ['#1E0536', '#3D1766', '#5C1A6E'],
};

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = Number.POSITIVE_INFINITY,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0]!;
  for (let i = 1; i < words.length; i++) {
    const word = words[i]!;
    const next = `${current} ${word}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
      continue;
    }
    lines.push(current);
    current = word;
    if (Number.isFinite(maxLines) && lines.length === maxLines - 1) {
      const rest = words.slice(i).join(' ');
      let clipped = rest;
      while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
        clipped = clipped.slice(0, -1);
      }
      lines.push(`${clipped}…`);
      return lines;
    }
  }
  lines.push(current);
  return lines;
}

/** Shrink body copy until every line fits above `maxBottom`. */
function fitBodyText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startY: number,
  maxBottom: number,
  opts: { weight: number; maxSize: number; minSize: number; lineHeight: number },
): { lines: string[]; size: number; lineGap: number } {
  for (let size = opts.maxSize; size >= opts.minSize; size -= 2) {
    ctx.font = font(opts.weight, size);
    const lineGap = Math.round(size * opts.lineHeight);
    const lines = wrapText(ctx, text, maxWidth);
    if (startY + lines.length * lineGap <= maxBottom) {
      return { lines, size, lineGap };
    }
  }
  const size = opts.minSize;
  ctx.font = font(opts.weight, size);
  const lineGap = Math.round(size * opts.lineHeight);
  const maxLines = Math.max(1, Math.floor((maxBottom - startY) / lineGap));
  return { lines: wrapText(ctx, text, maxWidth, maxLines), size, lineGap };
}

const FOOTER_CLEARANCE = CARD_H - 110;

function paintBackground(ctx: CanvasRenderingContext2D, slideId: RecapSlideId = 'closer') {
  const [a, b, c] = SLIDE_GRADIENT[slideId];
  const gradient = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  gradient.addColorStop(0, a);
  gradient.addColorStop(0.45, b);
  gradient.addColorStop(1, c);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const glowA = ctx.createRadialGradient(220, 160, 40, 220, 160, 520);
  glowA.addColorStop(0, 'rgba(232, 193, 90, 0.22)');
  glowA.addColorStop(1, 'rgba(232, 193, 90, 0)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const glowB = ctx.createRadialGradient(920, 1120, 40, 920, 1120, 480);
  glowB.addColorStop(0, 'rgba(123, 79, 214, 0.35)');
  glowB.addColorStop(1, 'rgba(123, 79, 214, 0)');
  ctx.fillStyle = glowB;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
}

function pickShareStats(rows: RecapStatRow[]): RecapStatRow[] {
  const preferred = [
    'Hands',
    'Win rate',
    'Net chips',
    'Biggest pot',
    'Best hand',
    'Rival',
    'Busiest month',
    'Tables',
  ];
  const byLabel = new Map(rows.map((row) => [row.label, row]));
  const picked: RecapStatRow[] = [];
  for (const label of preferred) {
    const row = byLabel.get(label);
    if (row) picked.push(row);
    if (picked.length >= 6) break;
  }
  if (picked.length < 4) {
    for (const row of rows) {
      if (picked.some((p) => p.label === row.label)) continue;
      picked.push(row);
      if (picked.length >= 6) break;
    }
  }
  return picked;
}

function drawStatTiles(
  ctx: CanvasRenderingContext2D,
  rows: RecapStatRow[],
  top: number,
): number {
  const gap = 22;
  const cols = 2;
  const tileW = (CARD_W - 144 - gap) / cols;
  const tileH = 128;
  rows.forEach((row, i) => {
    const col = i % cols;
    const rowIdx = Math.floor(i / cols);
    const x = 72 + col * (tileW + gap);
    const y = top + rowIdx * (tileH + gap);

    ctx.fillStyle = COLORS.card;
    ctx.strokeStyle = COLORS.cardBorder;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, tileW, tileH, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = COLORS.faint;
    ctx.font = font(700, 22);
    ctx.fillText(row.label.toUpperCase(), x + 28, y + 42);

    ctx.fillStyle = COLORS.cream;
    ctx.font = font(800, 36);
    const valueLines = wrapText(ctx, row.value, tileW - 56, 2);
    valueLines.forEach((line, lineIdx) => {
      ctx.fillText(line, x + 28, y + 86 + lineIdx * 36);
    });
  });
  const rowsUsed = Math.ceil(rows.length / cols);
  return top + rowsUsed * (tileH + gap) - gap;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = LOGO_SRC;
  });
}

/** Draw POKR logo (or text fallback) in the top-left; returns bottom Y of the brand row. */
function drawBrand(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement | null,
  year: number,
): number {
  const top = 64;
  if (logo && logo.naturalWidth > 0) {
    const scale = LOGO_H / logo.naturalHeight;
    const w = Math.round(logo.naturalWidth * scale);
    ctx.drawImage(logo, 72, top, w, LOGO_H);
  } else {
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(800, 42);
    ctx.fillText('POKR', 72, top + 42);
  }

  ctx.fillStyle = COLORS.gold;
  ctx.font = font(700, 28);
  const yearLabel = `${year} RECAP`;
  const yearWidth = ctx.measureText(yearLabel).width;
  ctx.fillText(yearLabel, CARD_W - 72 - yearWidth, top + 40);

  return top + LOGO_H + 48;
}

function drawFooter(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null) {
  const y = CARD_H - 64;
  if (logo && logo.naturalWidth > 0) {
    const h = 28;
    const scale = h / logo.naturalHeight;
    const w = Math.round(logo.naturalWidth * scale);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(logo, 72, y - h + 6, w, h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = COLORS.faint;
    ctx.font = font(600, 24);
    ctx.fillText('pokr.site', 72 + w + 18, y);
  } else {
    ctx.fillStyle = COLORS.faint;
    ctx.font = font(600, 26);
    ctx.fillText('pokr.site', 72, y);
  }
}

function drawSummaryCard(
  ctx: CanvasRenderingContext2D,
  data: RecapYearPayload,
  banter: string | null | undefined,
  contentTop: number,
) {
  ctx.fillStyle = COLORS.muted;
  ctx.font = font(600, 34);
  ctx.fillText(`@${data.username}`, 72, contentTop);

  const headline = recapHeadline(data);
  ctx.fillStyle = COLORS.cream;
  ctx.font = font(800, 72);
  const headlineLines = wrapText(ctx, headline, CARD_W - 144, 3);
  let y = contentTop + 90;
  for (const line of headlineLines) {
    ctx.fillText(line, 72, y);
    y += 82;
  }

  const stats = pickShareStats(buildRecapStatRows(data));
  y = drawStatTiles(ctx, stats, y + 36) + 48;

  const roast = banter?.trim();
  if (roast) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = font(700, 24);
    ctx.fillText('THE FUN', 72, y);
    y += 44;
    const fitted = fitBodyText(ctx, roast, CARD_W - 144, y, FOOTER_CLEARANCE, {
      weight: 600,
      maxSize: 34,
      minSize: 22,
      lineHeight: 1.35,
    });
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(600, fitted.size);
    for (const line of fitted.lines) {
      ctx.fillText(line, 72, y);
      y += fitted.lineGap;
    }
  }
}

function drawSlideCard(
  ctx: CanvasRenderingContext2D,
  data: RecapYearPayload,
  slide: RecapSlide,
  contentTop: number,
) {
  ctx.fillStyle = COLORS.gold;
  ctx.font = font(700, 28);
  ctx.fillText(slide.eyebrow.toUpperCase(), 72, contentTop);

  ctx.fillStyle = COLORS.muted;
  ctx.font = font(600, 30);
  ctx.fillText(`@${data.username}`, 72, contentTop + 48);

  if (slide.id === 'stats' && slide.stats?.length) {
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(800, 64);
    const titleLines = wrapText(ctx, slide.headline, CARD_W - 144, 2);
    let y = contentTop + 140;
    for (const line of titleLines) {
      ctx.fillText(line, 72, y);
      y += 72;
    }
    ctx.fillStyle = COLORS.muted;
    ctx.font = font(600, 28);
    ctx.fillText(slide.detail, 72, y + 8);
    drawStatTiles(ctx, pickShareStats(slide.stats), y + 48);
    return;
  }

  if (slide.id === 'banter') {
    ctx.fillStyle = COLORS.gold;
    ctx.font = font(700, 28);
    ctx.fillText(slide.headline.toUpperCase(), 72, contentTop + 120);

    const bodyTop = contentTop + 180;
    const fitted = fitBodyText(ctx, slide.detail, CARD_W - 144, bodyTop, FOOTER_CLEARANCE, {
      weight: 600,
      maxSize: 44,
      minSize: 24,
      lineHeight: 1.32,
    });
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(600, fitted.size);
    let y = bodyTop;
    for (const line of fitted.lines) {
      ctx.fillText(line, 72, y);
      y += fitted.lineGap;
    }
    return;
  }

  if (slide.id === 'closer') {
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(800, 56);
    const headlineLines = wrapText(ctx, slide.headline, CARD_W - 144, 3);
    let y = contentTop + 130;
    for (const line of headlineLines) {
      ctx.fillText(line, 72, y);
      y += 64;
    }
    y += 28;
    const fitted = fitBodyText(ctx, slide.detail, CARD_W - 144, y, FOOTER_CLEARANCE, {
      weight: 600,
      maxSize: 36,
      minSize: 22,
      lineHeight: 1.34,
    });
    ctx.fillStyle = COLORS.muted;
    ctx.font = font(600, fitted.size);
    for (const line of fitted.lines) {
      ctx.fillText(line, 72, y);
      y += fitted.lineGap;
    }
    return;
  }

  const big = slide.id === 'intro' || slide.id === 'hand' || slide.id === 'rival';
  ctx.fillStyle = COLORS.cream;
  ctx.font = font(800, big ? 72 : 96);
  const headlineLines = wrapText(ctx, slide.headline, CARD_W - 144, big ? 3 : 2);
  let y = contentTop + 150;
  for (const line of headlineLines) {
    ctx.fillText(line, 72, y);
    y += big ? 84 : 108;
  }

  if (slide.accent) {
    ctx.fillStyle = COLORS.faint;
    ctx.font = font(700, 28);
    ctx.fillText(slide.accent.toUpperCase(), 72, y + 12);
    y += 56;
  }

  y += 24;
  const fitted = fitBodyText(ctx, slide.detail, CARD_W - 144, y, FOOTER_CLEARANCE, {
    weight: 600,
    maxSize: 36,
    minSize: 24,
    lineHeight: 1.35,
  });
  ctx.fillStyle = COLORS.muted;
  ctx.font = font(600, fitted.size);
  for (const line of fitted.lines) {
    ctx.fillText(line, 72, y);
    y += fitted.lineGap;
  }
}

export type RecapShareImageOpts = {
  banter?: string | null;
  /** When set, render that story slide; otherwise the year summary card. */
  slide?: RecapSlide | null;
};

/** Render a portrait Recap share card as a PNG blob. */
export async function renderRecapShareImage(
  data: RecapYearPayload,
  banterOrOpts?: string | null | RecapShareImageOpts,
): Promise<Blob> {
  const opts: RecapShareImageOpts =
    banterOrOpts && typeof banterOrOpts === 'object'
      ? banterOrOpts
      : { banter: banterOrOpts ?? null };

  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create image');

  await ensureDisplayFont();

  const slide = opts.slide ?? null;
  const slideId = slide?.id ?? 'closer';
  paintBackground(ctx, slideId);

  const logo = await loadLogo();
  const contentTop = drawBrand(ctx, logo, data.year);

  if (slide) drawSlideCard(ctx, data, slide, contentTop);
  else drawSummaryCard(ctx, data, opts.banter, contentTop);

  drawFooter(ctx, logo);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode image'));
      },
      'image/png',
    );
  });
}

export function recapShareImageFilename(
  username: string,
  year: number,
  slideId?: string,
): string {
  const safe = username.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'player';
  const slide = slideId ? `-${slideId}` : '';
  return `pokr-recap-${safe}-${year}${slide}.png`;
}

export async function recapShareImageFile(
  data: RecapYearPayload,
  banterOrOpts?: string | null | RecapShareImageOpts,
): Promise<File> {
  const opts: RecapShareImageOpts =
    banterOrOpts && typeof banterOrOpts === 'object'
      ? banterOrOpts
      : { banter: banterOrOpts ?? null };
  const blob = await renderRecapShareImage(data, opts);
  return new File(
    [blob],
    recapShareImageFilename(data.username, data.year, opts.slide?.id),
    { type: 'image/png' },
  );
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

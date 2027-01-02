/** Glicko-2 (Glickman, 2012) with optional per-outcome weights. */

export interface GlickoRating {
  rating: number;
  deviation: number;
  volatility: number;
}

export interface GlickoOutcome {
  opponent: GlickoRating;
  /** 1 win, 0.5 draw, 0 loss. */
  score: number;
  /** 1 is one full game. */
  weight?: number;
}

export const GLICKO_SCALE = 173.7178;
export const DEFAULT_RATING = 1500;
export const MAX_DEVIATION = 350;
export const MIN_DEVIATION = 45;
export const DEFAULT_VOLATILITY = 0.06;
export const PROVISIONAL_DEVIATION = 110;
export const TAU = 0.5;
export const RATING_PERIOD_MS = 24 * 60 * 60 * 1000;

const EPSILON = 0.000001;

export function defaultGlicko(): GlickoRating {
  return { rating: DEFAULT_RATING, deviation: MAX_DEVIATION, volatility: DEFAULT_VOLATILITY };
}

export function clampDeviation(deviation: number): number {
  return Math.min(MAX_DEVIATION, Math.max(MIN_DEVIATION, deviation));
}

function g(phi: number): number {
  return 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
}

function expected(mu: number, muJ: number, gJ: number): number {
  return 1 / (1 + Math.exp(-gJ * (mu - muJ)));
}

function nextVolatility(phi: number, sigma: number, v: number, delta: number, tau: number): number {
  const a = Math.log(sigma * sigma);
  const f = (x: number) => {
    const ex = Math.exp(x);
    const d = phi * phi + v + ex;
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * d * d) - (x - a) / (tau * tau);
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * tau) < 0 && k < 100) k += 1;
    B = a - k * tau;
  }
  let fA = f(A);
  let fB = f(B);
  for (let i = 0; Math.abs(B - A) > EPSILON && i < 100; i += 1) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA /= 2;
    }
    B = C;
    fB = fC;
  }
  return Math.exp(A / 2);
}

/** Grow deviation for time spent without a rated event. */
export function inflateDeviation(player: GlickoRating, periods: number): GlickoRating {
  if (!(periods > 0)) return player;
  const phi = player.deviation / GLICKO_SCALE;
  const next = Math.sqrt(phi * phi + periods * player.volatility * player.volatility) * GLICKO_SCALE;
  return { ...player, deviation: Math.min(MAX_DEVIATION, next) };
}

/**
 * One Glicko-2 update.
 * `inflate` adds the standard pre-period volatility step; the live service inflates by elapsed
 * time instead and passes false.
 */
export function updateGlicko(
  player: GlickoRating,
  outcomes: readonly GlickoOutcome[],
  opts: { tau?: number; inflate?: boolean; updateVolatility?: boolean } = {},
): GlickoRating {
  const tau = opts.tau ?? TAU;
  const mu = (player.rating - DEFAULT_RATING) / GLICKO_SCALE;
  const phi = player.deviation / GLICKO_SCALE;

  let info = 0;
  let improvement = 0;
  for (const o of outcomes) {
    const w = o.weight ?? 1;
    if (!(w > 0)) continue;
    const muJ = (o.opponent.rating - DEFAULT_RATING) / GLICKO_SCALE;
    const gJ = g(o.opponent.deviation / GLICKO_SCALE);
    const e = expected(mu, muJ, gJ);
    info += w * gJ * gJ * e * (1 - e);
    improvement += w * gJ * (o.score - e);
  }
  if (!(info > 0)) return player;

  const v = 1 / info;
  const delta = v * improvement;
  const sigma =
    opts.updateVolatility === false ? player.volatility : nextVolatility(phi, player.volatility, v, delta, tau);
  const phiStar = opts.inflate === false ? phi : Math.sqrt(phi * phi + sigma * sigma);
  const phiNext = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muNext = mu + phiNext * phiNext * improvement;
  return {
    rating: muNext * GLICKO_SCALE + DEFAULT_RATING,
    deviation: phiNext * GLICKO_SCALE,
    volatility: sigma,
  };
}

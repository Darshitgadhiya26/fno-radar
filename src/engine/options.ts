import { DAY } from './core';

const RATE = 0.065;
export const yearsTo = (expiry: string, now: number) => Math.max((Date.parse(expiry + 'T15:30:00Z') - now) / DAY / 365, 1e-5);
export function cdf(x: number) { const t = 1 / (1 + 0.2316419 * Math.abs(x)), p = 0.3989423 * Math.exp((-x * x) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }

/** Black-Scholes price, delta and one day of time decay. */
export function value(s: number, k: number, t: number, iv: number, call: boolean) {
  const sq = iv * Math.sqrt(t), d1 = (Math.log(s / k) + (RATE + (iv * iv) / 2) * t) / sq, d2 = d1 - sq, df = Math.exp(-RATE * t), f = call ? 1 : -1;
  return { vega: (s * Math.exp((-d1 * d1) / 2) * Math.sqrt(t)) / Math.sqrt(2 * Math.PI) / 100, px: f * (s * cdf(f * d1) - k * df * cdf(f * d2)), delta: call ? cdf(d1) : cdf(d1) - 1, theta: ((-s * Math.exp((-d1 * d1) / 2) * iv) / (2 * Math.sqrt(2 * Math.PI * t)) - f * RATE * k * df * cdf(f * d2)) / 365 };
}
/** The volatility that explains a traded price, or 0 when none does. */
export function impliedVol(px: number, s: number, k: number, t: number, call: boolean) {
  let lo = 0.01, hi = 4; if (!(px > 0) || px <= value(s, k, t, lo, call).px || px >= value(s, k, t, hi, call).px) return 0;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (value(s, k, t, m, call).px < px) lo = m; else hi = m; } return (lo + hi) / 2;
}
/** The price at which option buyers together would lose the most. */
export function maxPain(rows: { strike: number; callOi: number; putOi: number }[]) {
  let best = 0, low = Infinity; for (const p of rows) { let sum = 0; for (const r of rows) sum += r.callOi * Math.max(0, p.strike - r.strike) + r.putOi * Math.max(0, r.strike - p.strike); if (sum < low) { low = sum; best = p.strike; } } return best;
}

import { UserError, dayOf, iso, isoDay } from './core';
import { KINDS, Kind, Setup } from './signals';

/** [signals, % that made money, average result in R after costs] */
export type Line = [number, number, number];
export interface KindProof { all: Line; last: Line; low: number; high: number; months: number[] }
export interface Proof { ranAt: string; from: string; split: string; to: string; days: number; lastDays: number; stocks: number; firstMonth: string; kinds: Record<Kind, KindProof> }
export type Verdict = 'works' | 'unproven' | 'loses';

/** Real result of the built-in test: 5-minute NSE candles of the 80 most traded F&O stocks. Nothing here was tuned on the last four months. */
export const BAKED: Proof = {
  ranAt: '2026-12-24T09:59:00', from: '2025-06-23', split: '2026-08-23', to: '2026-12-23', days: 373, lastDays: 84, stocks: 80, firstMonth: '2025-06',
  kinds: {
    leaders: { all: [3710, 46.7, -0.029], last: [830, 48.3, 0.012], low: -0.036, high: 0.061, months: [-14, -10, -6, -3, -9, -5, -2, -5, -3, -13, -5, 1, 2, 3, 3, 1, 4, 8, -9] },
    opening: { all: [3482, 45.2, -0.056], last: [807, 48.0, 0.031], low: -0.058, high: 0.12, months: [-20, -11, -15, -6, -11, 1, -24, -1, -9, -23, 12, -13, -10, -6, 4, -3, 1, 23, -13] },
    level: { all: [7295, 42.3, -0.109], last: [1702, 43.7, -0.078], low: -0.153, high: 0.002, months: [-21, -26, -18, -15, -5, -15, -20, -6, -4, -6, 1, -8, -17, -4, -16, -26, 5, 12, -20] },
    trend: { all: [38778, 42.5, -0.142], last: [8756, 43.5, -0.12], low: -0.168, high: -0.07, months: [-20, -19, -16, -16, -16, -14, -14, -16, -15, -4, -11, -15, -13, -16, -21, -17, -2, -7, -20] },
    pullback: { all: [10798, 39.0, -0.205], last: [2392, 41.8, -0.15], low: -0.226, high: -0.079, months: [-26, -32, -13, -20, -27, -29, -26, -8, -21, 0, -25, -24, -21, -28, -37, -6, 2, -23, -28] },
    snapback: { all: [8036, 30.9, -0.422], last: [1923, 31.8, -0.395], low: -0.523, high: -0.258, months: [-34, -42, -37, -43, -40, -50, -64, -32, -36, -32, -34, -49, -47, -44, -54, -48, -45, -39, -18] },
  },
};

/** Works: even the unlucky end of the range made money. Unproven: ahead lately, but luck can explain it. */
export const verdictOf = (k: KindProof): Verdict => (k.low > 0 && k.last[0] >= 100 ? 'works' : k.last[2] > 0 ? 'unproven' : 'loses');

const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0), r3 = (v: number) => Math.round(v * 1000) / 1000;
export const line = (t: { netR: number | null }[]): Line => [t.length, Math.round(mean(t.map((s) => (s.netR! > 0 ? 100 : 0))) * 10) / 10, r3(mean(t.map((s) => s.netR!)))];

/** Where the true average probably sits. Signals on one day move together, so whole days are resampled, not single trades. */
export function range(t: { time: number; netR: number | null }[]): [number, number] {
  const by = new Map<number, [number, number]>(); for (const s of t) { const g = by.get(dayOf(s.time)) ?? [0, 0]; g[0] += s.netR!; g[1]++; by.set(dayOf(s.time), g); }
  const d = [...by.values()], rnd = random(7), m = new Float64Array(1000); if (!d.length) return [0, 0];
  for (let b = 0; b < 1000; b++) { let a = 0, n = 0; for (let k = 0; k < d.length; k++) { const x = d[Math.floor(rnd() * d.length)]; a += x[0]; n += x[1]; } m[b] = a / n; } m.sort(); return [r3(m[25]), r3(m[974])];
}

export function runProof(setups: Setup[], now: number, stocks: number): Proof {
  const done = setups.filter((s) => s.netR !== null), days = [...new Set(done.map((s) => dayOf(s.time)))].sort((a, b) => a - b); if (days.length < 30) throw new UserError(`Only ${days.length} days of history came back. The test needs 30.`);
  const cut = days[Math.floor(days.length * 0.7)], months = [...new Set(days.map((d) => isoDay(d).slice(0, 7)))];
  const kinds = Object.fromEntries(KINDS.map((k) => { const q = done.filter((s) => s.kind === k), last = q.filter((s) => dayOf(s.time) >= cut), [low, high] = range(last); return [k, { all: line(q), last: line(last), low, high, months: months.map((m) => Math.round(mean(q.filter((s) => isoDay(dayOf(s.time)).slice(0, 7) === m).map((s) => s.netR!)) * 100)) }]; })) as Proof['kinds'];
  return { ranAt: iso(now), from: isoDay(days[0]), split: isoDay(cut), to: isoDay(days.at(-1)!), days: days.length, lastDays: days.filter((d) => d >= cut).length, stocks, firstMonth: months[0], kinds };
}

export function random(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

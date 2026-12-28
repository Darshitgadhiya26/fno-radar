/** Times are IST wall-clock milliseconds: read them with UTC methods and you get the Indian clock. */
export const MIN = 60_000, DAY = 86_400_000, BAR = 5 * MIN;
export const OPEN = 555, CLOSE = 930, LAST_ENTRY = 885, SQUARE_OFF = 915; // minutes after midnight
/** Futures and options trade ten minutes longer than shares, since 3 August 2026. */
export const FO_CLOSE = 940;
export const istNow = () => Date.now() + 330 * MIN;
export const dayOf = (t: number) => Math.floor(t / DAY);
export const minuteOf = (t: number) => (t % DAY) / MIN;
export const barStart = (t: number) => Math.floor(t / BAR) * BAR;
export const iso = (t: number) => new Date(t).toISOString().slice(0, 23);
export const isoDay = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
export const isOpen = (t: number) => { const w = new Date(t).getUTCDay(), m = minuteOf(t); return w > 0 && w < 6 && m >= OPEN && m < CLOSE; };
export const r2 = (v: number) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 0);
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export class UserError extends Error {}

/** 5-minute candles, one array per column. */
export interface Bars { t: Float64Array; o: Float64Array; h: Float64Array; l: Float64Array; c: Float64Array; v: Float64Array }
export const COLS = ['t', 'o', 'h', 'l', 'c', 'v'] as const;
export const emptyBars = (n = 0) => Object.fromEntries(COLS.map((k) => [k, new Float64Array(n)])) as unknown as Bars;
export function pack(rows: number[][]): Bars {
  const seen = new Set<number>(), ok: number[][] = [];
  for (const r of [...rows].sort((a, b) => a[0] - b[0])) {
    const m = minuteOf(r[0]), last = ok.at(-1); if (m < OPEN || seen.has(r[0])) continue; seen.add(r[0]);
    // From 15:30 there is only the closing auction. It sets the official close, but nobody could trade on the way there.
    if (m < CLOSE) ok.push([...r]); else if (last && dayOf(last[0]) === dayOf(r[0])) last[4] = r[4];
  }
  const b = emptyBars(ok.length); ok.forEach((r, i) => COLS.forEach((k, j) => (b[k][i] = r[j]))); return b;
}
export const slice = (b: Bars, from: number, to: number) => Object.fromEntries(COLS.map((k) => [k, b[k].slice(from, to)])) as unknown as Bars;
export function lower(a: Float64Array, x: number) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; } return lo; }
export const days = (b: Bars, from: number, to: number) => slice(b, lower(b.t, from * DAY), lower(b.t, (to + 1) * DAY));
/** b must start after a ends. */
export function join(a: Bars, b: Bars): Bars {
  const r = emptyBars(a.t.length + b.t.length); for (const k of COLS) { r[k].set(a[k]); r[k].set(b[k], a.t.length); } return r;
}

export interface Stock { symbol: string; name: string; key: string; futKey: string | null; /** Last day of that future, and next month's contract. */ futEnds?: string; futNext?: string; futNextEnds?: string; lot: number; /** Lot size of each expiry. It can change from one month to the next. */ lots?: Record<string, number>; isIndex: boolean; expiries: string[] }
export const lotOf = (s: Stock, expiry?: string) => (expiry && s.lots?.[expiry]) || s.lot;
export interface Quote { ltp: number; prev: number; oi: number }

export interface Rules {
  token: string; capital: number; riskPct: number; dailyLossPct: number; maxTradesPerDay: number; /** Trades open at the same time. */ maxOpen: number; costPct: number; optionCostPct: number; minScore: number;
  testDays: number; testStocks: number; sound: boolean; signalAlerts: boolean; voice: boolean; brokerage: number;
}
/** Capital 0 means the person has not typed one yet. Nobody else can know it, so no amount is assumed. */
export const DEFAULTS: Rules = { token: '', capital: 0, riskPct: 0.5, dailyLossPct: 1.5, maxTradesPerDay: 3, maxOpen: 2, costPct: 0.12, optionCostPct: 0.6, minScore: 60, testDays: 180, testStocks: 60, sound: true, signalAlerts: true, voice: false, brokerage: 20 };
export function validate(s: Rules): string | null {
  const bad = (v: number, lo: number, hi: number) => !(typeof v === 'number' && v >= lo && v <= hi);
  if (s.capital !== 0 && bad(s.capital, 1000, 1e12)) return 'Capital must be at least ₹1,000.';
  if (bad(s.riskPct, 0.01, 5)) return 'Risk per trade must be between 0.01 and 5%.';
  if (bad(s.dailyLossPct, 0.01, 20)) return 'Daily loss limit must be between 0.01 and 20%.';
  if (bad(s.maxTradesPerDay, 1, 50) || !Number.isInteger(s.maxTradesPerDay)) return 'Trades per day must be 1 to 50.';
  if (bad(s.maxOpen, 1, 20) || !Number.isInteger(s.maxOpen)) return 'Open trades at a time must be 1 to 20.';
  if (bad(s.costPct, 0, 2) || bad(s.optionCostPct, 0, 10)) return 'Costs look wrong.';
  if (bad(s.brokerage, 0, 1000)) return 'Brokerage must be 0 to ₹1,000 an order.';
  if (bad(s.testDays, 60, 700)) return 'Test period must be 60 to 700 days.';
  if (bad(s.testStocks, 50, 100)) return 'Test stocks must be 50 to 100.';
  return null;
}

export async function pool<T>(items: T[], size: number, fn: (x: T) => Promise<void>) {
  let i = 0; await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

import { BAR, Bars, LAST_ENTRY, SQUARE_OFF, dayOf, iso, minuteOf } from './core';

/**
 * Indicators for one stock. Every value at index i uses candles 0..i only, so the live scanner
 * and the proof test share exactly the same numbers and nothing can look into the future.
 */
export class Series {
  readonly n: number;
  readonly ema9: Float64Array; readonly ema21: Float64Array; readonly ema50: Float64Array; readonly rsi: Float64Array; readonly atr: Float64Array; readonly adx: Float64Array;
  readonly vwap: Float64Array; readonly rvol: Float64Array; readonly dvol: Float64Array; readonly orHigh: Float64Array; readonly orLow: Float64Array; readonly dayRet: Float64Array; readonly barOfDay: Int32Array;
  /** Previous day's high, low and close, today's open, average daily range, and close five sessions ago. */
  readonly pdh: Float64Array; readonly pdl: Float64Array; readonly pdc: Float64Array; readonly dopen: Float64Array; readonly adr: Float64Array; readonly c5: Float64Array; readonly dhi: Float64Array; readonly dlo: Float64Array;
  /** Share of today's candles that closed above VWAP. */
  readonly above: Float64Array;
  private at = new Map<number, number>();

  constructor(readonly b: Bars) {
    const { t, o, h, l, c, v } = b, n = (this.n = t.length), F = () => new Float64Array(n);
    const ema = (len: number) => { const r = F(), k = 2 / (len + 1); for (let i = 0; i < n; i++) r[i] = i ? r[i - 1] + k * (c[i] - r[i - 1]) : c[i]; return r; };
    this.ema9 = ema(9); this.ema21 = ema(21); this.ema50 = ema(50);
    this.rsi = F(); this.atr = F(); this.adx = F(); this.vwap = F(); this.rvol = F(); this.dvol = F(); this.orHigh = F(); this.orLow = F(); this.dayRet = F(); this.barOfDay = new Int32Array(n);
    this.pdh = F(); this.pdl = F(); this.pdc = F(); this.dopen = F(); this.adr = F(); this.c5 = F(); this.dhi = F(); this.dlo = F(); this.above = F();
    let up = 0, dn = 0, atr = 0, pdm = 0, mdm = 0, adx = 0, pv = 0, vol = 0, tpSum = 0, orH = 0, orL = 0, pdc = n ? o[0] : 0, pdh = n ? h[0] : 0, pdl = n ? l[0] : 0, dhi = 0, dlo = 0, dop = 0, abv = 0;
    const slots = new Map<number, number[]>(), cums = new Map<number, number[]>(), ranges: number[] = [], closes: number[] = [];
    const ratio = (m: Map<number, number[]>, slot: number, x: number) => { let q = m.get(slot); if (!q) m.set(slot, (q = [])); const a = q.length >= 3 ? q.reduce((s, y) => s + y, 0) / q.length : 0; q.push(x); if (q.length > 10) q.shift(); return a > 0 ? x / a : 1; };
    for (let i = 0; i < n; i++) {
      this.at.set(t[i], i);
      const first = i === 0 || dayOf(t[i - 1]) !== dayOf(t[i]);
      if (first) {
        if (i) { pdc = c[i - 1]; pdh = dhi; pdl = dlo; closes.push(pdc); if (closes.length > 6) closes.shift(); ranges.push((dhi - dlo) / pdc); if (ranges.length > 10) ranges.shift(); }
        pv = vol = tpSum = abv = 0; orH = dhi = h[i]; orL = dlo = l[i]; dop = o[i];
      } else this.barOfDay[i] = this.barOfDay[i - 1] + 1;
      const k = this.barOfDay[i]; dhi = Math.max(dhi, h[i]); dlo = Math.min(dlo, l[i]);
      if (k < 3) { orH = Math.max(orH, h[i]); orL = Math.min(orL, l[i]); } // opening range = first 15 minutes
      this.orHigh[i] = orH; this.orLow[i] = orL; this.dayRet[i] = pdc > 0 ? c[i] / pdc - 1 : 0; this.pdh[i] = pdh; this.pdl[i] = pdl; this.pdc[i] = pdc; this.dopen[i] = dop; this.dhi[i] = dhi; this.dlo[i] = dlo;
      this.adr[i] = ranges.length ? ranges.reduce((a, x) => a + x, 0) / ranges.length : 0.02; this.c5[i] = closes[0] ?? pdc;
      // An index has no volume, so its VWAP falls back to a plain average
      const tp = (h[i] + l[i] + c[i]) / 3; pv += tp * v[i]; vol += v[i]; tpSum += tp; this.vwap[i] = vol > 0 ? pv / vol : tpSum / (k + 1); if (c[i] > this.vwap[i]) abv++; this.above[i] = abv / (k + 1);
      // Volume against the same time of day over the previous 10 sessions: this candle, and the day so far
      const slot = minuteOf(t[i]); this.rvol[i] = ratio(slots, slot, v[i]); this.dvol[i] = ratio(cums, slot, vol);
      if (!i) { this.atr[0] = atr = h[0] - l[0]; this.rsi[0] = 50; continue; }
      const ch = c[i] - c[i - 1]; up += (Math.max(ch, 0) - up) / 14; dn += (Math.max(-ch, 0) - dn) / 14; this.rsi[i] = up + dn > 0 ? (100 * up) / (up + dn) : 50;
      // The overnight gap is left out, otherwise it blows up the morning stop distance
      const tr = first ? h[i] - l[i] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])); atr += (tr - atr) / 14; this.atr[i] = atr;
      const u = first ? 0 : h[i] - h[i - 1], d = first ? 0 : l[i - 1] - l[i];
      pdm += ((u > d && u > 0 ? u : 0) - pdm) / 14; mdm += ((d > u && d > 0 ? d : 0) - mdm) / 14;
      adx += ((pdm + mdm > 0 ? (100 * Math.abs(pdm - mdm)) / (pdm + mdm) : 0) - adx) / 14; this.adx[i] = adx;
    }
  }
  indexOf(t: number) { return this.at.get(t) ?? -1; }
}

export const KINDS = ['leaders', 'opening', 'level', 'trend', 'pullback', 'snapback'] as const;
export const NAMES: Record<Kind, string> = { leaders: 'Morning leader', opening: 'Opening breakout', level: 'Level break', trend: 'Trend', pullback: 'Pullback', snapback: 'Snapback' };
export type Kind = (typeof KINDS)[number];
export interface Setup {
  id: string; symbol: string; kind: Kind; time: number; dir: number; score: number; entry: number; stop: number; target: number;
  status: 'Open' | 'Stop' | 'Target' | 'Time'; exitTime: number | null; netR: number | null;
}
export interface Cfg { costPct: number; minScore: number }

const WEIGHTS = [20, 15, 15, 10, 15, 10, 10, 5], WARMUP = 80;
/** Stops slip in real markets. Charged on every stop, as a part of the risk. */
const STOP_SLIP = 0.05;
const clamp = (v: number, lo = -1, hi = 1) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0);

/** Eight pieces of evidence, each from -1 (points down) to +1 (points up). */
export function parts(s: Series, i: number, m: Series): number[] {
  const c = s.b.c[i], atr = Math.max(s.atr[i], c * 1e-5), j = m.indexOf(s.b.t[i]);
  const mkt = j >= 0 ? clamp((m.b.c[j] - m.vwap[j]) / Math.max(m.atr[j], 1e-9)) : 0;
  const p = [
    0.5 * Math.sign(s.ema9[i] - s.ema21[i]) + 0.5 * Math.sign(c - s.ema50[i]), clamp((c - s.vwap[i]) / atr),
    s.barOfDay[i] < 3 ? 0 : c > s.orHigh[i] ? 1 : c < s.orLow[i] ? -1 : 0, clamp((s.rsi[i] - 50) / 20), clamp((s.dayRet[i] - (j >= 0 ? m.dayRet[j] : 0)) / 0.01), mkt,
  ];
  const lean = Math.sign(p.reduce((a, v, k) => a + v * WEIGHTS[k], 0));
  p.push(lean * clamp((s.rvol[i] - 1) / 1.5, -0.5), lean * clamp((s.adx[i] - 20) / 20, -0.5));
  return p;
}
export const scoreOf = (p: number[]) => p.reduce((a, v, k) => a + v * WEIGHTS[k], 0);

/** Which strategies fire on candle i. Each gives a direction, a stop distance and a target distance. */
function fire(s: Series, i: number, score: number, prev: number, cfg: Cfg, seen: Set<string>): { kind: Kind; d: number; stop: number; target: number }[] {
  const { o, h, l, c } = s.b, a = s.atr[i], k = s.barOfDay[i], close = minuteOf(s.b.t[i]) + 5, out: { kind: Kind; d: number; stop: number; target: number }[] = [], px = c[i];
  const once = (id: string) => !seen.has(id) && !!seen.add(id);

  const d0 = Math.sign(score); // Trend: most of the evidence starts to agree
  if (Math.abs(score) >= cfg.minScore && !(Math.abs(prev) >= cfg.minScore && Math.sign(prev) === d0)) out.push({ kind: 'trend', d: d0, stop: 3 * a, target: 4.5 * a });

  if (k >= 3 && close <= 660) for (const d of [1, -1]) { // Opening breakout: first close outside the 15-minute range, on a busy day
    if (d > 0 ? px > s.orHigh[i] : px < s.orLow[i]) if (once('o' + d) && s.dvol[i] >= 1.5) { const r = Math.min(Math.max(d > 0 ? px - s.orLow[i] : s.orHigh[i] - px, px * 0.004), px * 0.015); out.push({ kind: 'opening', d, stop: r, target: 3 * r }); }
  }
  if (k >= 3 && close <= 810) for (const d of [1, -1]) { // Level break: first close beyond yesterday's high or low, with volume
    if (d > 0 ? px > s.pdh[i] && s.dopen[i] <= s.pdh[i] : px < s.pdl[i] && s.dopen[i] >= s.pdl[i]) if (once('l' + d) && s.rvol[i] >= 1.3) out.push({ kind: 'level', d, stop: 3 * a, target: 6 * a });
  }
  if (k >= 9 && i > 0) for (const d of [1, -1]) { // Snapback: stretched far from VWAP, then the first candle that turns back
    const gap = d > 0 ? s.vwap[i] - px : px - s.vwap[i], ext = d > 0 ? Math.min(l[i], l[i - 1]) : Math.max(h[i], h[i - 1]);
    if (gap >= 3 * a && (d > 0 ? s.rsi[i - 1] < 25 : s.rsi[i - 1] > 75) && d * (px - o[i]) > 0 && (d > 0 ? px > (h[i - 1] + l[i - 1]) / 2 : px < (h[i - 1] + l[i - 1]) / 2)) out.push({ kind: 'snapback', d, stop: Math.max(Math.abs(px - ext) + 0.5 * a, 1.5 * a), target: gap });
  }
  if (k >= 12) for (const d of [1, -1]) { // Pullback: a one-sided day comes back to VWAP and holds
    const side = d > 0 ? s.above[i] : 1 - s.above[i], touch = d > 0 ? l[i] <= s.vwap[i] + 0.2 * a : h[i] >= s.vwap[i] - 0.2 * a;
    if (side >= 0.8 && touch && d * (px - s.vwap[i]) > 0 && d * (px - o[i]) > 0 && d * s.dayRet[i] > 0.003) out.push({ kind: 'pullback', d, stop: 2.5 * a, target: 5 * a });
  }
  return out;
}

/** Entry is the open of the NEXT candle. Until that candle exists the entry is provisional. One open trade per strategy and stock. */
export function find(symbol: string, s: Series, m: Series, cfg: Cfg, onlyDay?: number): Setup[] {
  const { t, o, c } = s.b, out: Setup[] = [], busy = new Map<Kind, number>(); let prev = 0, seen = new Set<string>();
  for (let i = WARMUP; i < s.n; i++) {
    if (onlyDay !== undefined && dayOf(t[i]) !== onlyDay) continue;
    if (s.barOfDay[i] === 0) seen = new Set(); if (s.barOfDay[i] < 2) { prev = 0; continue; }
    const p = parts(s, i, m), score = scoreOf(p), closed = t[i] + BAR, hits = fire(s, i, score, prev, cfg, seen); prev = score;
    if (!hits.length || minuteOf(closed) > LAST_ENTRY) continue;
    const next = i + 1 < s.n && dayOf(t[i + 1]) === dayOf(t[i]); if (!next && i + 1 < s.n) continue; // half day or missing data
    for (const f of hits) {
      if (t[i] < (busy.get(f.kind) ?? -Infinity)) continue;
      const entry = next ? o[i + 1] : c[i], dist = Math.max(f.stop, entry * 0.0025);
      const u: Setup = { id: `${symbol}-${f.kind}-${iso(closed).slice(0, 16).replace(/[-T:]/g, '')}`, symbol, kind: f.kind, time: closed, dir: f.d, score: Math.round(score), entry, stop: entry - f.d * dist, target: entry + f.d * Math.max(f.target, dist), status: 'Open', exitTime: null, netR: null };
      resolve(u, s, i + 1, cfg); busy.set(f.kind, u.exitTime ?? Infinity); out.push(u);
    }
  }
  return out;
}

/**
 * Morning leaders: at 10:15, the five of the most traded F&O stocks that rose hardest from their open on heavy volume, and the five that fell hardest.
 * Held until 15:15 with a stop at three quarters of the stock's usual daily range, and no target.
 */
export function leaders(list: { symbol: string; s: Series }[], cfg: Cfg, onlyDay?: number): Setup[] {
  const by = new Map<number, { symbol: string; s: Series; i: number; v: number }[]>(), out: Setup[] = [];
  for (const { symbol, s } of list) {
    const from = onlyDay === undefined ? WARMUP : Math.max(WARMUP, s.n - 80);
    for (let i = from; i < s.n; i++) { if (minuteOf(s.b.t[i]) !== 610) continue; const d = dayOf(s.b.t[i]); if (onlyDay !== undefined && d !== onlyDay) continue; let q = by.get(d); if (!q) by.set(d, (q = [])); q.push({ symbol, s, i, v: ((s.b.c[i] / s.dopen[i] - 1) / Math.max(s.adr[i], 0.003)) * Math.min(5, s.dvol[i]) }); }
  }
  for (const q of by.values()) {
    if (q.length < 50) continue; q.sort((a, b) => b.v - a.v);
    for (const [part, d] of [[q.slice(0, 5), 1], [q.slice(-5), -1]] as const) for (const { symbol, s, i, v } of part) {
      const next = i + 1 < s.n && dayOf(s.b.t[i + 1]) === dayOf(s.b.t[i]); if (!next && i + 1 < s.n) continue;
      const time = s.b.t[i] + BAR, entry = next ? s.b.o[i + 1] : s.b.c[i], dist = Math.max(0.75 * s.adr[i] * entry, entry * 0.004);
      const u: Setup = { id: `${symbol}-leaders-${iso(time).slice(0, 16).replace(/[-T:]/g, '')}`, symbol, kind: 'leaders', time, dir: d, score: Math.round(v * 100), entry, stop: entry - d * dist, target: d * Infinity, status: 'Open', exitTime: null, netR: null };
      resolve(u, s, i + 1, cfg); out.push(u);
    }
  }
  return out;
}

/** Pessimistic fills: a gap fills at the open, and if one candle touches both levels the stop wins. */
function resolve(x: Setup, s: Series, from: number, cfg: Cfg) {
  const { t, o, h, l, c } = s.b, risk = Math.abs(x.entry - x.stop), d = x.dir, day = dayOf(x.time);
  const done = (status: Setup['status'], time: number, px: number) => { x.status = status; x.exitTime = time; x.netR = (d * (px - x.entry) - (x.entry * cfg.costPct) / 100) / risk; };
  for (let k = from; k < s.n && dayOf(t[k]) === day; k++) {
    if (minuteOf(t[k]) >= SQUARE_OFF) return done('Time', t[k], o[k]);
    const end = t[k] + BAR;
    if (d > 0 ? l[k] <= x.stop : h[k] >= x.stop) return done('Stop', end, (d > 0 ? Math.min(o[k], x.stop) : Math.max(o[k], x.stop)) - d * STOP_SLIP * risk);
    if (d > 0 ? h[k] >= x.target : l[k] <= x.target) return done('Target', end, x.target);
    if (k + 1 < s.n && dayOf(t[k + 1]) !== day) return done('Time', end, c[k]);
  }
}

export function reasons(s: Series, i: number, m: Series, p: number[], d: number) {
  const c = s.b.c[i], j = m.indexOf(s.b.t[i]), rel = (s.dayRet[i] - (j >= 0 ? m.dayRet[j] : 0)) * 100, f = (v: number) => v.toFixed(2);
  const text = [
    s.ema9[i] > s.ema21[i] ? 'Short-term trend is up (EMA 9 over 21)' : 'Short-term trend is down (EMA 9 under 21)', `Price is ${c >= s.vwap[i] ? 'above' : 'below'} VWAP ${f(s.vwap[i])}`,
    c > s.orHigh[i] ? `Broke above the 15-minute range high ${f(s.orHigh[i])}` : c < s.orLow[i] ? `Broke below the 15-minute range low ${f(s.orLow[i])}` : 'Still inside the 15-minute opening range',
    `RSI is ${s.rsi[i].toFixed(0)}`, `${Math.abs(rel).toFixed(1)}% ${rel >= 0 ? 'stronger' : 'weaker'} than Nifty today`, p[5] >= 0 ? 'Nifty is above its day average' : 'Nifty is below its day average',
    `Volume is ${s.rvol[i].toFixed(1)} times normal for this time`, `Trend strength (ADX) is ${s.adx[i].toFixed(0)}`,
  ];
  return text.map((x, k) => ({ text: x, side: p[k] * d > 0.15 ? 1 : p[k] * d < -0.15 ? -1 : 0 }));
}

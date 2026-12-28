import { Bars, DAY, dayOf, emptyBars, isoDay } from './core';
import type { Fresh } from './health';
import { random } from './proof';
import { poor } from './quality';

/**
 * Trades that last days or months, from daily candles. Every rule looks only at finished days, and a signal is acted on at the next
 * open. The rules are common textbook ones. They were written down before the first test and not changed after it.
 */
export const RULES = ['breakout', 'pullback', 'dip', 'leader', 'squeeze', 'hold'] as const;
export type Rule = (typeof RULES)[number];
/** `hold` belongs to the Long term page, the others to the Swing page. */
export const SWING = RULES.filter((r) => r !== 'hold');

export interface Plan {
  /** Distances from the last close, in average daily moves (ATR). */
  stop: number;
  x1: number;
  x2: number;
  /** Longest holding time in trading days. */
  days: number;
}
export const PLAN: Record<Rule, Plan> = {
  breakout: { stop: 2.5, x1: 2.5, x2: 6, days: 30 },
  pullback: { stop: 2, x1: 2, x2: 4.5, days: 20 },
  dip: { stop: 3, x1: 1, x2: 2, days: 8 },
  leader: { stop: 3, x1: 3, x2: 8, days: 30 },
  squeeze: { stop: 2, x1: 2, x2: 5, days: 20 },
  hold: { stop: 6, x1: 8, x2: 16, days: 250 },
};
/** In the test this rule came closest to break-even, buying and selling. The person can ask to see it, to practise with paper trades. */
export const SWING_PRACTICE: Rule[] = ['dip'];
/** Round trip in percent of the value: taxes, charges and slippage. A sale that lasts overnight is only possible with futures. */
export const COST = { buy: 0.4, sell: 0.15 };
/** How far from the last close the next open may be, in ATR. Beyond that the price has run away. */
export const ZONE = { good: 0.75, bad: 0.5 };
const STOP_SLIP = 0.05;
/** Days of history a rule needs before its first signal. */
export const WARM = 260;

/** Average, spread and extremes of daily candles. The value at i uses days 0 to i only. */
export class Daily {
  readonly n: number;
  readonly sma20: Float64Array;
  readonly sma50: Float64Array;
  readonly sma200: Float64Array;
  readonly ema20: Float64Array;
  readonly atr: Float64Array;
  readonly rsi3: Float64Array;
  readonly rsi14: Float64Array;
  readonly vol20: Float64Array;
  /** Bollinger band width against the price, and the bands. */
  readonly width: Float64Array;
  readonly top: Float64Array;
  readonly low: Float64Array;
  private at = new Map<number, number>();

  constructor(readonly b: Bars) {
    const { t, h, l, c, v } = b;
    const n = (this.n = t.length);
    const F = () => new Float64Array(n);
    const mean = (a: Float64Array, len: number) => {
      const r = F();
      let s = 0;
      for (let i = 0; i < n; i++) {
        s += a[i] - (i >= len ? a[i - len] : 0);
        r[i] = s / Math.min(i + 1, len);
      }
      return r;
    };
    const rsi = (len: number) => {
      const r = F();
      let up = 0;
      let dn = 0;
      for (let i = 0; i < n; i++) {
        const d = i ? c[i] - c[i - 1] : 0;
        up += (Math.max(d, 0) - up) / len;
        dn += (Math.max(-d, 0) - dn) / len;
        r[i] = up + dn > 0 ? (100 * up) / (up + dn) : 50;
      }
      return r;
    };
    this.sma20 = mean(c, 20);
    this.sma50 = mean(c, 50);
    this.sma200 = mean(c, 200);
    this.vol20 = mean(v, 20);
    this.rsi3 = rsi(3);
    this.rsi14 = rsi(14);
    this.ema20 = F();
    this.atr = F();
    this.width = F();
    this.top = F();
    this.low = F();
    for (let i = 0; i < n; i++) {
      this.at.set(dayOf(t[i]), i);
      this.ema20[i] = i ? this.ema20[i - 1] + (2 / 21) * (c[i] - this.ema20[i - 1]) : c[i];
      const tr = i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i];
      this.atr[i] = i ? this.atr[i - 1] + (tr - this.atr[i - 1]) / 14 : tr;
      let q = 0;
      const from = Math.max(0, i - 19);
      for (let k = from; k <= i; k++) q += (c[k] - this.sma20[i]) ** 2;
      const sd = Math.sqrt(q / (i - from + 1));
      this.top[i] = this.sma20[i] + 2 * sd;
      this.low[i] = this.sma20[i] - 2 * sd;
      this.width[i] = (4 * sd) / this.sma20[i];
    }
  }
  /** Where this day is, or the last trading day before it. -1 when there is none. */
  indexOf(day: number) {
    for (let d = day; d > day - 10; d--) {
      const i = this.at.get(d);
      if (i !== undefined) return i;
    }
    return -1;
  }
}

/** Daily rows [time, open, high, low, close, volume]. Prices before a split that was not corrected are dropped. */
export function toDaily(rows: number[][]): Bars {
  const ok = rows.filter((r) => r[4] > 0 && r[3] > 0 && r[2] >= r[3]);
  let from = 0;
  for (let i = 1; i < ok.length; i++) if (Math.abs(Math.log(ok[i][1] / ok[i - 1][4])) > 0.4) from = i;
  const use = ok.slice(from);
  const b = emptyBars(use.length);
  use.forEach((r, i) => (['t', 'o', 'h', 'l', 'c', 'v'] as const).forEach((k, j) => (b[k][i] = k === 't' ? dayOf(r[0]) * DAY : r[j])));
  return b;
}

/** What to do with a new call at the price of this moment. It never says to enter on a price that is old or was not read today. */
export function enterStep(x: { dir: number; lo: number; hi: number }, q: { ltp: number; seen: { fresh: Fresh } } | null) {
  if (!q) return 'No price' as const;
  if (q.seen.fresh === 'none') return 'No price' as const;
  if (poor(q.seen.fresh)) return 'Old price' as const;
  if (q.ltp >= x.lo && q.ltp <= x.hi) return 'Enter now' as const;
  return x.dir * (q.ltp - (x.dir > 0 ? x.hi : x.lo)) > 0 ? ('Missed' as const) : ('Wait' as const);
}

export interface Swing {
  id: string;
  symbol: string;
  rule: Rule;
  dir: 1 | -1;
  /** The finished day the signal comes from. Entry is on the next trading day. */
  day: number;
  close: number;
  atr: number;
  lo: number;
  hi: number;
  stop: number;
  x1: number;
  x2: number;
  /** 0 until it was entered. */
  entry: number;
  entryDay: number;
  /** Half was sold at the first exit price, and the stop moved to the entry price. */
  half: boolean;
  status: 'New' | 'Skipped' | 'Open' | 'Stop' | 'Exit 2' | 'Entry' | 'Time';
  exitDay: number | null;
  netR: number | null;
  netPct: number | null;
}

const max = (a: Float64Array, from: number, to: number) => {
  let m = -Infinity;
  for (let i = Math.max(0, from); i < to; i++) if (a[i] > m) m = a[i];
  return m;
};
const min = (a: Float64Array, from: number, to: number) => {
  let m = Infinity;
  for (let i = Math.max(0, from); i < to; i++) if (a[i] < m) m = a[i];
  return m;
};
/** Monday is the first day of the week, day 0 was a Thursday. */
const week = (day: number) => Math.floor((day + 3) / 7);
const month = (day: number) => isoDay(day).slice(0, 7);

/** Which rules fire on day i for this one stock. `leader` compares stocks with each other and is found in leadersOf(). */
export function fires(s: Daily, i: number, m: Daily, next: number): { rule: Rule; dir: 1 | -1 }[] {
  const { o, h, l, c, v } = s.b;
  const out: { rule: Rule; dir: 1 | -1 }[] = [];
  const j = m.indexOf(dayOf(s.b.t[i]));
  if (i < WARM || j < WARM || !(s.atr[i] > 0)) return out;
  const px = c[i];
  for (const d of [1, -1] as const) {
    const over = (a: number, b: number) => d * (a - b) > 0;
    const trend = over(px, s.sma200[i]) && over(s.sma50[i], s.sma200[i]);
    const market = over(m.b.c[j], m.sma50[j]);
    // Breakout: a close beyond the last 55 days on heavy volume, with the long trend and the market
    const edge = d > 0 ? max(h, i - 55, i) : min(l, i - 55, i);
    if (over(px, edge) && v[i] >= 1.5 * s.vol20[i - 1] && over(px, s.sma200[i]) && market) out.push({ rule: 'breakout', dir: d });
    // Pullback: in a trend the price comes back to its 20-day average and turns there
    const touch = d > 0 ? l[i] <= s.ema20[i] : h[i] >= s.ema20[i];
    const turn = over(px, o[i]) && (d > 0 ? px > h[i - 1] : px < l[i - 1]);
    if (trend && over(s.sma50[i], s.sma50[i - 10]) && touch && turn && over(px, s.ema20[i])) out.push({ rule: 'pullback', dir: d });
    // Dip: a sharp move of a few days against a long trend
    const r = d > 0 ? s.rsi3[i] : 100 - s.rsi3[i];
    if (trend && r < 15 && !((d > 0 ? s.rsi3[i - 1] : 100 - s.rsi3[i - 1]) < 15)) out.push({ rule: 'dip', dir: d });
    // Squeeze: the calmest weeks in half a year, then a close outside the band
    const calm = min(s.width, i - 5, i) <= min(s.width, i - 125, i) * 1.1;
    if (calm && over(px, d > 0 ? s.top[i] : s.low[i]) && v[i] >= 1.3 * s.vol20[i - 1]) out.push({ rule: 'squeeze', dir: d });
    // Hold: checked once a month. A rising long trend that is stronger than the Nifty and near its year high
    if (d > 0 && month(next) !== month(dayOf(s.b.t[i]))) {
      const own = px / c[i - 126] - 1;
      const all = m.b.c[j] / m.b.c[j - 126] - 1;
      if (trend && own > all && px >= 0.8 * max(h, i - 250, i + 1)) out.push({ rule: 'hold', dir: d });
    }
  }
  return out;
}

export function plan(symbol: string, s: Daily, i: number, rule: Rule, dir: 1 | -1): Swing {
  const p = PLAN[rule];
  const c = s.b.c[i];
  const a = s.atr[i];
  const day = dayOf(s.b.t[i]);
  return {
    id: `${symbol}-${rule}-${dir > 0 ? 'b' : 's'}-${isoDay(day)}`,
    symbol,
    rule,
    dir,
    day,
    close: c,
    atr: a,
    lo: c - a * (dir > 0 ? ZONE.good : ZONE.bad),
    hi: c + a * (dir > 0 ? ZONE.bad : ZONE.good),
    stop: c - dir * p.stop * a,
    x1: c + dir * p.x1 * a,
    x2: c + dir * p.x2 * a,
    entry: 0,
    entryDay: 0,
    half: false,
    status: 'New',
    exitDay: null,
    netR: null,
    netPct: null,
  };
}

/**
 * What happened after the signal on day i. Careful fills: a gap fills at the open, and when one day touches both the stop and an exit,
 * the stop counts. After the first exit half is sold and the stop moves to the entry price, from the next day on.
 */
export function follow(x: Swing, s: Daily, i: number): Swing {
  const { t, o, h, l, c } = s.b;
  const d = x.dir;
  if (i + 1 >= s.n) return x;
  if (o[i + 1] < x.lo || o[i + 1] > x.hi) return { ...x, status: 'Skipped' };
  const r: Swing = { ...x, entry: o[i + 1], entryDay: dayOf(t[i + 1]), status: 'Open' };
  const risk = Math.abs(r.entry - r.stop);
  const cost = ((d > 0 ? COST.buy : COST.sell) / 100) * r.entry;
  let first = 0;
  let stop = r.stop;
  const done = (k: number, px: number, status: Swing['status']) => {
    const gain = (r.half ? (first + d * (px - r.entry)) / 2 : d * (px - r.entry)) - cost;
    return Object.assign(r, { status, exitDay: dayOf(t[k]), netR: gain / risk, netPct: (gain / r.entry) * 100 });
  };
  const last = i + PLAN[x.rule].days;
  for (let k = i + 1; k < s.n; k++) {
    if (d * (o[k] - stop) <= 0) return done(k, o[k], r.half ? 'Entry' : 'Stop');
    if (d > 0 ? l[k] <= stop : h[k] >= stop) return done(k, stop - d * STOP_SLIP * risk, r.half ? 'Entry' : 'Stop');
    const best = d > 0 ? h[k] : l[k];
    let booked = false;
    if (!r.half && d * (best - x.x1) >= 0) {
      first = d * ((d * (o[k] - x.x1) > 0 ? o[k] : x.x1) - r.entry);
      r.half = booked = true;
    }
    if (r.half && d * (best - x.x2) >= 0) return done(k, d * (o[k] - x.x2) > 0 ? o[k] : x.x2, 'Exit 2');
    if (k >= last) return done(k, c[k], 'Time');
    if (booked) stop = r.entry;
  }
  return r;
}

/** The trading day after day i: the next candle, or for the newest candle the calendar's answer. */
type Next = (day: number) => number;
const nextOf = (s: Daily, i: number, ahead: Next) => (i + 1 < s.n ? dayOf(s.b.t[i + 1]) : ahead(dayOf(s.b.t[i])));

/** Every signal of one stock, one open trade per rule and direction. */
export function findSwing(symbol: string, s: Daily, m: Daily, ahead: Next, from = WARM): Swing[] {
  const out: Swing[] = [];
  const busy = new Map<string, number>();
  for (let i = Math.max(WARM, from); i < s.n; i++) {
    const day = dayOf(s.b.t[i]);
    for (const f of fires(s, i, m, nextOf(s, i, ahead))) {
      const k = f.rule + f.dir;
      if (day < (busy.get(k) ?? 0)) continue;
      const x = follow(plan(symbol, s, i, f.rule, f.dir), s, i);
      out.push(x);
      if (x.status === 'Open') busy.set(k, Infinity);
      else if (x.exitDay) busy.set(k, x.exitDay);
    }
  }
  return out;
}

/** Rise of the past six months without the last week, measured in average daily moves. */
const strength = (s: Daily, i: number) => (s.b.c[i - 5] / s.b.c[i - 131] - 1) / (s.atr[i] / s.b.c[i]);
/** Shares in a clear trend, the strongest first. For a sale the weakest first. */
const ranked = <T extends { s: Daily; i: number; v: number }>(all: T[], d: number) =>
  all.filter(({ s, i }) => d * (s.b.c[i] - s.sma50[i]) > 0 && d * (s.sma50[i] - s.sma200[i]) > 0).sort((a, b) => d * (b.v - a.v));

/** Leaders: on the last trading day of a week, the 5 strongest and 5 weakest stocks of the past six months, the last week left out. */
export function leadersOf(list: { symbol: string; s: Daily }[], m: Daily, ahead: Next, from = 0): Swing[] {
  const by = new Map<number, { symbol: string; s: Daily; i: number; v: number }[]>();
  for (const { symbol, s } of list)
    for (let i = WARM; i < s.n; i++) {
      const day = dayOf(s.b.t[i]);
      if (day < from || week(nextOf(s, i, ahead)) === week(day)) continue;
      by.set(day, [...(by.get(day) ?? []), { symbol, s, i, v: strength(s, i) }]);
    }
  const out: Swing[] = [];
  const busy = new Map<string, number>();
  for (const [day, all] of [...by].sort((a, b) => a[0] - b[0])) {
    const j = m.indexOf(day);
    if (all.length < 50 || j < 200) continue;
    for (const d of [1, -1] as const) {
      if (d * (m.b.c[j] - m.sma200[j]) <= 0) continue;
      for (const { symbol, s, i } of ranked(all, d).slice(0, 5)) {
        const k = symbol + d;
        if (day < (busy.get(k) ?? 0)) continue;
        const x = follow(plan(symbol, s, i, 'leader', d), s, i);
        out.push(x);
        if (x.status === 'Open') busy.set(k, Infinity);
        else if (x.exitDay) busy.set(k, x.exitDay);
      }
    }
  }
  return out;
}

export interface Coming {
  symbol: string;
  rule: Rule;
  dir: 1 | -1;
  /** Place among the strongest shares, or the 3-day RSI of a dip. */
  at: number;
}
/** Shares that are close to a signal, but have none yet. A signal can still fail to come. */
export function comingUp(list: { symbol: string; s: Daily }[], m: Daily, day: number): Coming[] {
  const j = m.indexOf(day);
  const all = list.flatMap(({ symbol, s }) => {
    const i = s.n - 1;
    return i >= WARM && dayOf(s.b.t[i]) === day && s.atr[i] > 0 ? [{ symbol, s, i, v: strength(s, i) }] : [];
  });
  if (j < 200) return [];
  const out: Coming[] = [];
  for (const d of [1, -1] as const) {
    if (all.length >= 50 && d * (m.b.c[j] - m.sma200[j]) > 0)
      ranked(all, d)
        .slice(0, 10)
        .forEach((x, k) => out.push({ symbol: x.symbol, rule: 'leader', dir: d, at: k + 1 }));
    for (const { symbol, s, i } of all) {
      const r = d > 0 ? s.rsi3[i] : 100 - s.rsi3[i];
      const trend = d * (s.b.c[i] - s.sma200[i]) > 0 && d * (s.sma50[i] - s.sma200[i]) > 0;
      if (trend && r >= 15 && r < 30) out.push({ symbol, rule: 'dip', dir: d, at: Math.round(r) });
    }
  }
  return out;
}

/** The same stops and exits, but entered every tenth day without any reason. A rule is only worth something if it beats this. */
export function blind(symbol: string, s: Daily, rule: Rule, dir: 1 | -1): Swing[] {
  const out: Swing[] = [];
  for (let i = WARM + (symbol.length % 10); i < s.n - 1; i += rule === 'hold' ? 40 : 10)
    out.push(follow(plan(symbol, s, i, rule, dir), s, i));
  return out;
}

// ---------- How good is a rule?
/** [trades, % that made money, average result in R after costs, average result in % after costs] */
export type SwingLine = [number, number, number, number];
export interface RuleProof {
  all: SwingLine;
  last: SwingLine;
  /** Where the true average R of the held-back years probably sits. */
  low: number;
  high: number;
  /** Average R of blind entries: all years, held-back years. */
  blind: [number, number];
  years: Record<string, number>;
  /** Average holding time in calendar days. */
  held: number;
}
export type Side = 'buy' | 'sell';
export interface SwingProof {
  ranAt: string;
  from: string;
  split: string;
  to: string;
  stocks: number;
  rules: Partial<Record<`${Rule}-${Side}`, RuleProof>>;
}
export type SwingVerdict = 'works' | 'unproven' | 'loses';

/**
 * Written down before the test. Works: at least 300 held-back trades, the whole likely range above zero, better than blind entries in
 * both periods, and a profit in at least 6 of 10 years. Loses: no profit after costs, or no better than blind entries.
 */
export function verdictOfRule(p: RuleProof | undefined): SwingVerdict {
  if (!p || p.all[0] < 50) return 'loses';
  if (p.last[2] <= 0 || p.all[2] <= 0 || p.last[2] <= p.blind[1]) return 'loses';
  const y = Object.values(p.years);
  const good = y.filter((v) => v > 0).length >= y.length * 0.6;
  return p.last[0] >= 300 && p.low > 0 && p.all[2] > p.blind[0] && good ? 'works' : 'unproven';
}

const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const lineOf = (t: Swing[]): SwingLine => [
  t.length,
  Math.round(mean(t.map((x) => (x.netR! > 0 ? 100 : 0))) * 10) / 10,
  r3(mean(t.map((x) => x.netR!))),
  r3(mean(t.map((x) => x.netPct!))),
];
/** Trades of one month share the same market, so whole months are drawn, not single trades. */
function rangeOf(t: Swing[]): [number, number] {
  const by = new Map<string, [number, number]>();
  for (const x of t) {
    const g = by.get(month(x.entryDay)) ?? [0, 0];
    by.set(month(x.entryDay), [g[0] + x.netR!, g[1] + 1]);
  }
  const g = [...by.values()];
  if (g.length < 6) return [-1, 1];
  const rnd = random(11);
  const m = Array.from({ length: 2000 }, () => {
    let a = 0;
    let n = 0;
    for (let k = 0; k < g.length; k++) {
      const x = g[Math.floor(rnd() * g.length)];
      a += x[0];
      n += x[1];
    }
    return a / n;
  }).sort((a, b) => a - b);
  return [r3(m[50]), r3(m[1949])];
}

export function proveSwing(found: Swing[], base: Record<string, Swing[]>, stocks: number, now: string): SwingProof {
  const done = found.filter((x) => x.netR !== null);
  const days = [...new Set(done.map((x) => x.entryDay))].sort((a, b) => a - b);
  const cut = days[Math.floor(days.length * 0.7)] ?? 0;
  const rules: SwingProof['rules'] = {};
  for (const rule of RULES)
    for (const [side, dir] of [
      ['buy', 1],
      ['sell', -1],
    ] as const) {
      const q = done.filter((x) => x.rule === rule && x.dir === dir);
      if (!q.length) continue;
      const last = q.filter((x) => x.entryDay >= cut);
      const [low, high] = rangeOf(last);
      const b = (base[`${rule}-${side}`] ?? []).filter((x) => x.netR !== null);
      const years = [...new Set(q.map((x) => isoDay(x.entryDay).slice(0, 4)))].sort();
      rules[`${rule}-${side}`] = {
        all: lineOf(q),
        last: lineOf(last),
        low,
        high,
        blind: [r3(mean(b.map((x) => x.netR!))), r3(mean(b.filter((x) => x.entryDay >= cut).map((x) => x.netR!)))],
        years: Object.fromEntries(years.map((y) => [y, r3(mean(q.filter((x) => isoDay(x.entryDay).startsWith(y)).map((x) => x.netR!)))])),
        held: Math.round(mean(q.map((x) => x.exitDay! - x.entryDay))),
      };
    }
  return { ranAt: now, from: isoDay(days[0] ?? 0), split: isoDay(cut), to: isoDay(days.at(-1) ?? 0), stocks, rules };
}

export function runSwing(list: { symbol: string; s: Daily }[], m: Daily, now: string): SwingProof {
  const ahead = (d: number) => d + 1;
  const found = [...list.flatMap(({ symbol, s }) => findSwing(symbol, s, m, ahead)), ...leadersOf(list, m, ahead)];
  const base: Record<string, Swing[]> = {};
  for (const rule of RULES)
    for (const [side, dir] of [
      ['buy', 1],
      ['sell', -1],
    ] as const)
      if (rule !== 'hold' || dir > 0) base[`${rule}-${side}`] = list.flatMap(({ symbol, s }) => blind(symbol, s, rule, dir));
  return proveSwing(found, base, list.length, now);
}

import { BAR, MIN, SQUARE_OFF, dayOf, minuteOf } from './core';
import { Cfg, Kind, Series, Setup, parts } from './signals';

/**
 * The Today page: intraday signals turned into plain suggestions with an entry range, two exit prices and a stop loss.
 * The signals themselves come from signals.ts and are not changed here.
 */
export interface Exits {
  x1: number;
  x2: number;
}
/** Exit 1 is as far away as the stop. Exit 2 is the tested target, or twice the risk for the type that has no target. */
export function exitsOf(u: Pick<Setup, 'entry' | 'stop' | 'target' | 'dir'>): Exits {
  const risk = Math.abs(u.entry - u.stop);
  return { x1: u.entry + u.dir * risk, x2: Number.isFinite(u.target) ? u.target : u.entry + u.dir * 2 * risk };
}

/** NSE only takes prices in fixed steps, larger ones for dearer shares (circular NSE/CMTR/67133, since 15 April 2025). `up` rounds up, `-up` down. */
export function onTick(v: number, up = 0) {
  if (!Number.isFinite(v)) return v;
  const step = v < 250 ? 0.01 : v <= 1000 ? 0.05 : v <= 5000 ? 0.1 : v <= 10000 ? 0.5 : v <= 20000 ? 1 : 5;
  const n = v / step;
  const k = up > 0 ? Math.ceil(n - 1e-6) : up < 0 ? Math.floor(n + 1e-6) : Math.round(n);
  return Math.round(k * step * 100) / 100;
}

export type End = 'Open' | 'Stop' | 'Entry' | 'Exit 2' | 'Time';
export interface Outcome {
  end: End;
  half: boolean;
  at: number | null;
  /** After costs. Null while it runs. */
  netR: number | null;
  netPct: number | null;
}
/** Half is sold at exit 1, then the stop moves to the entry price. The rest ends at exit 2, at the stop or at 15:15. Careful fills, as in signals.ts. */
export function outcome(u: Setup, s: Series, cfg: Pick<Cfg, 'costPct'>): Outcome {
  const { t, o, h, l, c } = s.b;
  const { x1, x2 } = exitsOf(u);
  const d = u.dir;
  const risk = Math.abs(u.entry - u.stop);
  const day = dayOf(u.time);
  let half = false;
  let first = 0;
  let stop = u.stop;
  const done = (end: End, at: number, px: number): Outcome => {
    const gain = (half ? (first + d * (px - u.entry)) / 2 : d * (px - u.entry)) - (u.entry * cfg.costPct) / 100;
    return { end, half, at, netR: gain / risk, netPct: (gain / u.entry) * 100 };
  };
  const from = s.indexOf(u.time);
  if (from < 0) return { end: 'Open', half, at: null, netR: null, netPct: null };
  for (let k = from; k < s.n && dayOf(t[k]) === day; k++) {
    if (minuteOf(t[k]) >= SQUARE_OFF) return done('Time', t[k], o[k]);
    const end = t[k] + BAR;
    if (d > 0 ? l[k] <= stop : h[k] >= stop)
      return done(half ? 'Entry' : 'Stop', end, (d > 0 ? Math.min(o[k], stop) : Math.max(o[k], stop)) - d * 0.05 * risk);
    const best = d > 0 ? h[k] : l[k];
    let booked = false;
    if (!half && d * (best - x1) >= 0) {
      first = d * (x1 - u.entry);
      half = booked = true;
    }
    if (half && d * (best - x2) >= 0) return done('Exit 2', end, x2);
    if (k + 1 < s.n && dayOf(t[k + 1]) !== day) return done('Time', end, c[k]);
    if (booked) stop = u.entry;
  }
  return { end: 'Open', half, at: null, netR: null, netPct: null };
}

/** Where the price may be when the trade is opened: up to 0.3 of the risk away from the signal price. */
export const NEAR = 0.3;
/** Minutes after the signal in which it may still be opened. */
export const FRESH_FOR = 15;
export type Step = 'Enter now' | 'Wait' | 'Running' | 'Missed' | 'Stop' | 'Entry' | 'Exit 1' | 'Exit 2' | 'Time' | 'Old price';
export function stepOf(u: Setup, r: Outcome, ltp: number, now: number, hold: string | null, taken: boolean): Step {
  if (r.end !== 'Open') return r.end;
  const risk = Math.abs(u.entry - u.stop);
  const away = (u.dir * (ltp - u.entry)) / risk;
  const { x2 } = exitsOf(u);
  if (away <= -1) return 'Stop';
  if (u.dir * (ltp - x2) >= 0) return 'Exit 2';
  if (taken) return r.half ? 'Exit 1' : 'Running';
  if (hold) return 'Old price';
  if (now - u.time > FRESH_FOR * MIN || r.half) return 'Missed';
  return Math.abs(away) <= NEAR ? 'Enter now' : 'Wait';
}

export interface Fact {
  name: string;
  side: 1 | 0 | -1;
  text: string;
}
/** Seven checks. Each kind of evidence counts once, however many indicators say the same. */
export function factsOf(s: Series, m: Series, dir: number, sector: { name: string; chg: number } | null): Fact[] {
  const i = s.n - 1;
  const p = parts(s, i, m);
  const c = s.b.c[i];
  const j = m.indexOf(s.b.t[i]);
  const rel = (s.dayRet[i] - (j >= 0 ? m.dayRet[j] : 0)) * 100;
  const side = (v: number) => (v * dir > 0.15 ? 1 : v * dir < -0.15 ? -1 : 0) as Fact['side'];
  const out: Fact[] = [
    { name: 'Trend', side: side(p[0]), text: s.ema9[i] > s.ema21[i] ? 'Short trend is up' : 'Short trend is down' },
    {
      name: 'Price level',
      side: side((p[1] + p[2]) / 2),
      text: `Price is ${c >= s.vwap[i] ? 'above' : 'below'} the day’s average (VWAP) ${s.vwap[i].toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    },
    { name: 'Momentum', side: side(p[3]), text: `RSI is ${s.rsi[i].toFixed(0)}` },
    {
      name: 'Against the Nifty',
      side: side(p[4]),
      text: `${Math.abs(rel).toFixed(1)}% ${rel >= 0 ? 'stronger' : 'weaker'} than the Nifty today`,
    },
    { name: 'Market', side: side(p[5]), text: p[5] >= 0 ? 'Nifty is above its day average' : 'Nifty is below its day average' },
    {
      name: 'Volume',
      side: s.dvol[i] >= 1.3 ? 1 : s.dvol[i] < 0.8 ? -1 : 0,
      text: `Volume today is ${s.dvol[i].toFixed(1)} times the usual`,
    },
  ];
  if (sector)
    out.push({
      name: 'Sector',
      side: side(sector.chg / 0.5),
      text: `${sector.name} is ${sector.chg >= 0 ? 'up' : 'down'} ${Math.abs(sector.chg).toFixed(1)}% today`,
    });
  return out;
}
/** 0 to 100: how many checks point the same way. A check that says nothing counts half. */
export const ratingOf = (f: Fact[]) => (f.length ? Math.round((f.reduce((a, x) => a + (x.side + 1) / 2, 0) / f.length) * 100) : 0);

/** The types that may appear on the page: those that did not lose money in testing. */
export const shownKinds = (verdict: (k: Kind) => string, kinds: readonly Kind[]) => kinds.filter((k) => verdict(k) !== 'loses');

// ---------- How good is the plan with two exits?
/** [trades, % that made money, average result in R after costs] */
type Line3 = [number, number, number];
export interface PlanProof {
  ranAt: string;
  from: string;
  split: string;
  to: string;
  stocks: number;
  kinds: Partial<Record<Kind, { all: Line3; last: Line3; low: number; high: number; pct: number }>>;
}
type Measured = { u: Setup; r: Outcome };
/** Uses the same split, the same line and the same range as the Track record page. */
export function provePlan(
  list: Measured[],
  stocks: number,
  now: string,
  tools: {
    line: (t: { netR: number | null }[]) => Line3;
    range: (t: { time: number; netR: number | null }[]) => [number, number];
    day: (d: number) => string;
  },
): PlanProof {
  const done = list.filter((x) => x.r.netR !== null);
  const days = [...new Set(done.map((x) => dayOf(x.u.time)))].sort((a, b) => a - b);
  const cut = days[Math.floor(days.length * 0.7)] ?? 0;
  const flat = (a: Measured[]) => a.map((x) => ({ time: x.u.time, netR: x.r.netR }));
  const kinds: PlanProof['kinds'] = {};
  for (const k of new Set(done.map((x) => x.u.kind))) {
    const q = done.filter((x) => x.u.kind === k);
    const last = q.filter((x) => dayOf(x.u.time) >= cut);
    const [low, high] = tools.range(flat(last));
    kinds[k] = {
      all: tools.line(flat(q)),
      last: tools.line(flat(last)),
      low,
      high,
      pct: Math.round((last.reduce((a, x) => a + x.r.netPct!, 0) / Math.max(1, last.length)) * 1000) / 1000,
    };
  }
  return { ranAt: now, from: tools.day(days[0] ?? 0), split: tools.day(cut), to: tools.day(days.at(-1) ?? 0), stocks, kinds };
}
/** The two types that came closest to break-even. When no type passes, the person can still ask to see these, for practice. */
export const PRACTICE: Kind[] = ['leaders', 'opening'];
export const planVerdict = (p: PlanProof | null, k: Kind): 'works' | 'unproven' | 'loses' => {
  const v = p?.kinds[k];
  return !v ? 'loses' : v.low > 0 && v.last[0] >= 300 ? 'works' : v.last[2] > 0 ? 'unproven' : 'loses';
};

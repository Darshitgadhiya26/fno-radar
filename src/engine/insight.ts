import { Bars, DAY, OPEN, dayOf, isoDay, lower, minuteOf, r2 } from './core';
import { Series } from './signals';

/** How many F&O stocks were up and down at each five-minute step of the session. */
export function breadth(list: Series[], day: number) {
  const up: number[] = [], down: number[] = [], move: number[] = [];
  for (const s of list) for (let i = lower(s.b.t, day * DAY); i < s.n; i++) { const k = (minuteOf(s.b.t[i]) - OPEN) / 5, r = s.b.c[i] / s.pdc[i] - 1; up[k] = (up[k] ?? 0) + (r > 0 ? 1 : 0); down[k] = (down[k] ?? 0) + (r < 0 ? 1 : 0); move[k] = (move[k] ?? 0) + r; }
  const n = up.map((u, k) => u + down[k]), full = Math.max(0, ...n), keep = n.filter((x) => x >= full * 0.8).length; // the newest candle has not arrived for every stock yet
  return { up: up.slice(0, keep), down: down.slice(0, keep), move: move.slice(0, keep).map((m, k) => r2((m / Math.max(1, n[k])) * 100)) };
}

const closes = (b: Bars, ltp: number, today: number) => { const m = new Map<number, number>(); for (let i = 0; i < b.t.length; i++) m.set(dayOf(b.t[i]), b.c[i]); if (ltp && m.has(today)) m.set(today, ltp); return m; };
/** Sector strength against the Nifty: x is how strong it is against its own 8-day average, y is whether that is improving. The trail is the last five sessions. */
export function rotation(groups: Map<string, { b: Bars; ltp: number }[]>, nifty: { b: Bars; ltp: number }, today: number) {
  const n = closes(nifty.b, nifty.ltp, today), days = [...n.keys()].sort((a, b) => a - b), out: { name: string; n: number; d5: number; path: { x: number; y: number }[] }[] = [];
  for (const [name, list] of groups) {
    const all = list.map((s) => closes(s.b, s.ltp, today)).filter((m) => days.every((d) => m.has(d))); if (all.length < 3 || days.length < 14) continue;
    const idx = days.map((d) => all.reduce((a, m) => a + m.get(d)! / m.get(days[0])!, 0) / all.length), rs = idx.map((v, i) => v / (n.get(days[i])! / n.get(days[0])!));
    const x = rs.map((v, i) => (i < 7 ? 0 : (v / (rs.slice(i - 7, i + 1).reduce((a, q) => a + q, 0) / 8) - 1) * 100)), y = x.map((v, i) => (i < 10 ? 0 : v - x[i - 3])); const at = idx.length - 1;
    out.push({ name, n: all.length, d5: r2((idx[at] / idx[at - 5] - 1) * 100), path: x.slice(-5).map((v, i) => ({ x: r2(v), y: r2(y[y.length - 5 + i]) })) });
  }
  return out;
}

/** What this stock has usually done, from about a year of daily candles [t, o, h, l, c, v]. Counts are kept so small samples are visible. */
export function habits(d: number[][]) {
  const g = { up: [0, 0], down: [0, 0] }, brk = { high: 0, low: 0, both: 0, inside: 0 }, week = Array.from({ length: 5 }, () => [0, 0]), after = { up: [0, 0], down: [0, 0] }; let n = 0;
  for (let i = 1; i < d.length; i++) {
    const [t, o, h, l, c] = d[i], [, , ph, pl, pc] = d[i - 1]; if (!(pc > 0) || !(l > 0)) continue; n++; const gap = o / pc - 1, w = new Date(t).getUTCDay() - 1;
    if (gap >= 0.003) { g.up[1]++; if (l <= pc) g.up[0]++; } else if (gap <= -0.003) { g.down[1]++; if (h >= pc) g.down[0]++; }
    const a = h > ph, b = l < pl; brk[a && b ? 'both' : a ? 'high' : b ? 'low' : 'inside']++; if (w >= 0 && w < 5) { week[w][0] += (h - l) / pc; week[w][1]++; }
    if (i > 1) { const y = pc / d[i - 2][4] - 1; if (y >= 0.02) { after.up[1]++; if (c > pc) after.up[0]++; } else if (y <= -0.02) { after.down[1]++; if (c > pc) after.down[0]++; } }
  }
  return { days: n, gapUp: g.up, gapDown: g.down, brk, week: week.map(([s, k]) => r2((s / Math.max(1, k)) * 100)), afterUp: after.up, afterDown: after.down };
}

/** The live feed sends open interest as a 32-bit number, so a very large count wraps round, even below zero. Yesterday's count shows how often. */
export const unwrap = (oi: number, before: number) => oi + Math.max(oi < 0 ? 1 : 0, Math.round((before - oi) / 2 ** 32)) * 2 ** 32;

/** Change in open positions between the last two finished sessions, this and next month's futures together. Only final counts are used: the live
 *  count ran above the final one 119 times out of 120, and often pointed the other way. `oi` is null right after expiry, when a contract has just gone, and on a split or bonus day. */
export function positions(near: number[][], next: number[][], ends = ''): { day: string; oi: number | null; chg: number } | null {
  const y = near.at(-1), p = near.at(-2); if (!y || !p) return null; const on = (t: number) => next.find((c) => dayOf(c[0]) === dayOf(t))?.[6] ?? 0, now = y[6] + on(y[0]), was = p[6] + on(p[0]), day = isoDay(dayOf(y[0]));
  const d = new Date(day + 'T00:00:00Z'), last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)); last.setUTCDate(last.getUTCDate() - ((last.getUTCDay() + 5) % 7)); const left = (+last - +d) / 864e5;
  return { day, oi: (left >= 0 && left <= 1 && ends.slice(0, 7) > day.slice(0, 7)) || !(now > 0 && was > 0) || Math.abs(y[4] / p[4] - 1) > 0.35 ? null : (now / was - 1) * 100, chg: (y[4] / p[4] - 1) * 100 };
}

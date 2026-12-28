import { MIN } from './core';
import { Fresh, freshness } from './health';

/**
 * Can this price be trusted? Every number the app shows or acts on goes through here first.
 * A price that is refused is never replaced by a guess: the last good one stays, and its label says that something is wrong.
 */

/** What the app calls each state on the screen. The short names in the code are older than the words. */
export const QUALITY: Record<Fresh, string> = {
  live: 'Live',
  delayed: 'Delayed',
  old: 'Stale',
  closed: 'Closed',
  off: 'Disconnected',
  bad: 'Invalid',
  none: 'No data',
};
/** Nothing new may start on such a price: no signal, no paper trade. */
export const poor = (f: Fresh) => f === 'old' || f === 'off' || f === 'bad' || f === 'none';

export interface Look {
  now: number;
  open: boolean;
  /** When its last trade happened, 0 when it has not traded today. */
  at: number;
  ltp: number;
  /** A strange price came in and waits for a second one. */
  odd: boolean;
  /** The price service does not answer. */
  down: boolean;
  /** It comes from a one-minute candle, which Upstox hands out half a minute after its end. Such a price is never called live. */
  byMinute?: boolean;
}
/** The first thing that is wrong decides. A price of the last minute stays live for a moment after the connection breaks. */
export function qualityOf(x: Look): Fresh {
  if (!(x.ltp > 0)) return 'none';
  if (!x.open) return 'closed';
  if (x.odd) return 'bad';
  const f = freshness(x.now, true, x.at);
  return x.down && f !== 'live' ? 'off' : f === 'live' && x.byMinute ? 'delayed' : f;
}

/** A tick from the future would block every real one after it. Ten seconds are allowed, because clocks differ a little. */
export const AHEAD = 10_000;
export const fromFuture = (at: number, now: number, skew: number | null) => at > now - (skew ?? 0) + AHEAD;

export type Sort = 'index' | 'share' | 'contract';
/**
 * Is this price too far from the last good one to be believed at once? Real jumps happen, for example at the opening or on news,
 * so it is only held back until a second, later trade says the same.
 */
export function leap(prev: { ltp: number; at: number }, next: { ltp: number; at: number }, sort: Sort): boolean {
  if (!(prev.ltp > 0)) return false;
  const gap = next.at - prev.at;
  const move = Math.abs(next.ltp / prev.ltp - 1);
  // An option can double within minutes. Below one rupee a single step is already a large part of the price
  if (sort === 'contract')
    return Math.max(prev.ltp, next.ltp) > 1 && gap < 15 * MIN && (next.ltp > prev.ltp * 3 || next.ltp < prev.ltp / 3);
  const cap = sort === 'index' ? 0.03 : 0.08;
  return move > (gap < 15 * MIN ? cap : cap * 2.5);
}
const near = (sort: Sort) => (sort === 'index' ? 0.01 : sort === 'share' ? 0.02 : 0.3);
/**
 * The second price that makes a strange one believable: a later trade, close to it. A candle does not say when its last trade was, so the
 * same number read again within a minute may still be the same trade, and proves nothing.
 */
export const confirms = (odd: { ltp: number; at: number }, next: { ltp: number; at: number }, sort: Sort, exact = false) =>
  next.at > odd.at && Math.abs(next.ltp / odd.ltp - 1) < near(sort) && (exact || next.ltp !== odd.ltp || next.at - odd.at >= MIN);
/** What to remember while a strange price waits: the first of its kind, so that its minute can pass. */
export const hold = (odd: { ltp: number; at: number } | null | undefined, next: { ltp: number; at: number }) =>
  odd && next.ltp === odd.ltp ? odd : next;

/** Outside the limits that NSE set for today no trade can happen. */
export const outside = (px: number, band: [number, number] | null) => !!band && (px < band[0] * 0.999 || px > band[1] * 1.001);

/** A candle whose numbers contradict each other, or with a spike to half or double its own price, is damaged. */
export function goodCandle(o: number, h: number, l: number, c: number) {
  if (![o, h, l, c].every((v) => Number.isFinite(v) && v > 0)) return false;
  const top = Math.max(o, c);
  const low = Math.min(o, c);
  return h >= top * 0.999 && l <= low * 1.001 && h >= l && h <= top * 2 && l >= low * 0.5;
}

/** Best buyer and best seller. */
export interface Depth {
  bid: number;
  ask: number;
  bidQty: number;
  askQty: number;
  /** When this was read, Indian clock. */
  at: number;
}
/** Difference between buyer and seller, in rupees and as a part of the price. Null when one side is missing or they cross. */
export function spreadOf(d: Depth | null | undefined) {
  if (!d || !(d.bid > 0) || !(d.ask > 0) || d.ask < d.bid) return null;
  return { rs: d.ask - d.bid, pct: ((d.ask - d.bid) / ((d.ask + d.bid) / 2)) * 100 };
}

/** The day on which an Upstox token ends, read from the token itself. Null when it does not say. Nothing is sent anywhere. */
export function tokenEnds(token: string): number | null {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const exp = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '='))).exp;
    return Number.isFinite(exp) && exp > 1e9 ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/** Typical and slowest of the last answers, in milliseconds. */
export function speed(ms: number[]) {
  if (!ms.length) return null;
  const a = [...ms].sort((x, y) => x - y);
  return { usual: a[Math.floor((a.length - 1) / 2)], slow: a[Math.floor((a.length - 1) * 0.95)], n: a.length };
}

export type LogKind = 'connection' | 'price' | 'token' | 'storage';
export interface LogLine {
  at: number;
  kind: LogKind;
  text: string;
  /** How often the same thing happened in a row. */
  n: number;
}
/** What went wrong and what came back, for Data Health. It holds no token, no amounts and no trades. */
export class Diary {
  lines: LogLine[] = [];
  dirty = false;
  add(kind: LogKind, text: string, at: number) {
    const last = this.lines[this.lines.length - 1];
    if (last && last.kind === kind && last.text === text && at - last.at < 30 * MIN) {
      last.n++;
      last.at = at;
    } else this.lines.push({ at, kind, text, n: 1 });
    if (this.lines.length > 200) this.lines.splice(0, this.lines.length - 200);
    this.dirty = true;
  }
}

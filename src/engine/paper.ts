import { Bars, DAY, MIN, SQUARE_OFF, dayOf, iso, isoDay, lower } from './core';
import { Seen } from './health';
import { Trade, marginOf, result, riskOf } from './trades';

/** Turns a paper trade and the newest prices into everything the Paper trades page shows. Nothing here reads prices or changes a trade. */

/** What the scanner knows about the share behind a trade at this moment. */
export interface Share {
  name: string;
  /** 5-minute candles, oldest first. */
  bars: Bars | null;
  ltp: number;
  /** Yesterday's close, and today's volume. */
  prev: number;
  vol: number;
  seen: Seen;
}
const r2 = (v: number) => Math.round(v * 100) / 100;
/** At most this many points in the small chart. */
const POINTS = 90;

/** Prices since the opening of the trade, or since this morning for a trade of today. `open` is the place in the line where the trade starts. */
function path(t: Trade, s: Share, now: number) {
  const b = s.bars;
  if (!b || !b.t.length) return { line: [], open: 0 };
  const from = lower(b.t, Math.min(dayOf(t.opened), dayOf(now)) * DAY);
  const all: { at: number; px: number }[] = [];
  for (let i = from; i < b.t.length; i++) all.push({ at: b.t[i], px: b.c[i] });
  const step = Math.max(1, Math.ceil(all.length / POINTS));
  // The newest candles stay, so the line always ends at the present
  const few = all.filter((_, i) => (all.length - 1 - i) % step === 0);
  const open = few.findIndex((p) => p.at + 5 * MIN > t.opened);
  if (s.ltp > 0) few.push({ at: now, px: s.ltp });
  return { line: few.map((p) => r2(p.px)), open: open < 0 ? few.length - 1 : open };
}
/** Highest and lowest price since the trade was opened. The candle in which it was opened also holds earlier prices, so it is left out. */
function reach(t: Trade, s: Share, start: number) {
  let hi = Math.max(start, s.ltp || start);
  let lo = Math.min(start, s.ltp || start);
  const b = s.bars;
  if (b)
    for (let i = lower(b.t, t.opened); i < b.t.length; i++) {
      hi = Math.max(hi, b.h[i]);
      lo = Math.min(lo, b.l[i]);
    }
  return { hi: r2(hi), lo: r2(lo) };
}
/** First, highest and lowest price of the newest day in the candles. */
function session(s: Share) {
  const b = s.bars;
  if (!b || !b.t.length) return null;
  const from = lower(b.t, dayOf(b.t[b.t.length - 1]) * DAY);
  let hi = s.ltp || -Infinity;
  let lo = s.ltp || Infinity;
  for (let i = from; i < b.t.length; i++) {
    hi = Math.max(hi, b.h[i]);
    lo = Math.min(lo, b.l[i]);
  }
  return { open: r2(b.o[from]), high: r2(hi), low: r2(lo) };
}
/** The result in rupees if the share goes to a price now, with all charges. Null for options, whose price cannot be foretold from the share. */
export function resultAt(t: Trade, under: number, level: number, per: number): number | null {
  if (t.legs || t.kind === 'OPT' || !Number.isFinite(level)) return null;
  const at = (px: number) => (t.kind === 'STOCK' ? px : t.ltp + (px - under));
  const half = !t.half && !t.moved && t.x1 && t.kind === 'STOCK' && t.dir * (level - t.x1) >= 0 ? Math.floor(t.qty / 2) : 0;
  return result({ ...t, ltp: at(level), ...(half ? { half: { qty: half, px: t.x1! } } : {}) }, per).pnl;
}

/** Everything about one running trade. `own` says when the price of the future or option itself was read. */
export function detail(t: Trade, s: Share, own: Seen | null, now: number, per: number, waiting: boolean) {
  const sum = result(t, per);
  // For a future or an option the levels are prices of the share, so the share's price at the opening is the honest starting point
  const from = t.swing?.from ?? (t.kind === 'STOCK' ? t.entry : null);
  const under = s.ltp || t.ltp;
  const start = from ?? under;
  const away = (px: number) => (Number.isFinite(px) && under > 0 ? r2((px / under - 1) * 100) : null);
  const many = !!t.legs;
  // A strategy without a target has 0 there
  const target = Number.isFinite(t.target) && (!many || t.target > 0) ? t.target : null;
  const p = path(t, s, now);
  return {
    id: t.id,
    setupId: t.setupId,
    symbol: t.symbol,
    name: s.name,
    label: t.label,
    kind: t.kind,
    dir: t.dir,
    qty: t.qty,
    setup: t.setup ?? 'Your own idea',
    /** Trades of the day end at 15:15. Swing trades and strategies end on the day given here. */
    style: (t.swing ? 'swing' : many ? 'strategy' : 'day') as 'swing' | 'strategy' | 'day',
    until: t.swing ? isoDay(t.swing.until) : t.expiry ? isoDay(t.expiry) : null,
    opened: iso(t.opened),
    age: now - t.opened,
    left: t.swing || many ? null : Math.max(0, dayOf(now) * DAY + SQUARE_OFF * MIN - now),
    entry: r2(t.entry),
    from: from === null ? null : r2(from),
    ltp: r2(t.ltp),
    under: r2(under),
    /** Change since the opening, in the direction of the trade. */
    move: t.entry > 0 ? r2(t.dir * (t.ltp / t.entry - 1) * 100) : null,
    stop: r2(t.stop),
    x1: t.x1 ? r2(t.x1) : null,
    target: target === null ? null : r2(target),
    toStop: many ? null : away(t.stop),
    toX1: many || !t.x1 || t.moved ? null : away(t.x1),
    toTarget: many || target === null ? null : away(target),
    atStop: many ? (t.stop > 0 ? -t.stop : null) : resultAt(t, under, t.stop, per),
    atTarget: many ? (t.target > 0 ? t.target : null) : target === null ? null : resultAt(t, under, target, per),
    half: t.half ? { qty: t.half.qty, px: r2(t.half.px), at: t.moved ? iso(t.moved) : null } : null,
    /** Exit 1 was reached: from then on the stop stands at the entry price. */
    safe: !!t.moved,
    value: r2(t.entry * t.qty),
    used: r2(marginOf(t)),
    risk: r2(riskOf(t)),
    ...sum,
    legs: (t.legs ?? []).map((l) => ({ strike: l.strike, call: l.call, dir: l.dir, qty: l.qty, entry: r2(l.entry), ltp: r2(l.ltp) })),
    ...(many ? { hi: null, lo: null } : reach(t, s, start)),
    ...p,
    day: session(s),
    prev: r2(s.prev),
    chg: s.prev > 0 ? r2((under / s.prev - 1) * 100) : 0,
    vol: s.vol,
    /** The price in the result is that of the future or option when there is one. */
    seen: own ?? s.seen,
    shareSeen: s.seen,
    /** Prices from the time the site was closed are still being read. Until then the result may be old. */
    waiting,
  };
}
export type PaperTrade = ReturnType<typeof detail>;

/** One trade that ended, in short. */
export function ended(t: Trade, per: number) {
  return {
    id: t.id,
    symbol: t.symbol,
    label: t.label,
    kind: t.kind,
    dir: t.dir,
    qty: t.qty,
    setup: t.setup ?? 'Your own idea',
    swing: !!t.swing,
    status: t.status,
    entry: r2(t.entry),
    exit: r2(t.ltp),
    move: t.entry > 0 ? r2(t.dir * (t.ltp / t.entry - 1) * 100) : null,
    half: t.half ? { qty: t.half.qty, px: r2(t.half.px) } : null,
    safe: !!t.moved,
    opened: iso(t.opened),
    closed: iso(t.closed!),
    lasted: t.closed! - t.opened,
    ...result(t, per),
  };
}
export type PaperEnd = ReturnType<typeof ended>;
/** Seconds between two readings of the open trades. Upstox allows 2000 requests in 30 minutes, so many trades have to share. */
export const paceOf = (requests: number) => Math.max(10, Math.ceil(requests * 3.4));

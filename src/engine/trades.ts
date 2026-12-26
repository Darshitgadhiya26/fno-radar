import { BAR, Bars, DAY, Rules, SQUARE_OFF, dayOf, isOpen, iso, join, lower, minuteOf } from './core';
import { Segment, bill, slippage } from './charges';
import { Check, MARGIN, Order, Standing, bounds, check, leftToday, sharesFor, stops } from './risk';
import { Setup } from './signals';
import { load, save } from './store';

/** What catch-up needs to know about past prices. */
export interface Past { readonly now: number; history(key: string, from: number, to: number): Promise<Bars>; today(key: string): Promise<Bars> }
export interface TradeLeg { key: string; strike: number; call: boolean; dir: 1 | -1; qty: number; entry: number; ltp: number }
export interface Trade {
  id: string; setupId: string; symbol: string; kind: Segment | 'MULTI'; label: string; key: string; underKey: string; dir: number; qty: number;
  /** For a strategy, stop and target are rupees of loss and profit, and it may run until its expiry day. */
  entry: number; stop: number; target: number; ltp: number; opened: number; closed: number | null; status: 'Open' | 'Stop' | 'Target' | 'Time' | 'Closed';
  setup?: string; note?: string; legs?: TradeLeg[]; expiry?: number;
  /** Rupees it was planned to lose at most, and the money it ties up. Trades saved before version 5 have neither. */
  risk?: number; margin?: number;
  /** Trades from the Today page: at the price x1 half is sold and the stop moves to the entry price. `half` holds how many shares went, and at what price. */
  x1?: number; half?: { qty: number; px: number };
}
/** Stops new paper trades. `until` is the first day that trading may start again, or null until the person unlocks it. */
export interface Lock { at: number; until: number | null }
/** What was bought and sold. A trade that sold half first counts as two round trips, which charges one order too many rather than one too few. */
const sides = (t: Trade): [Segment, number, number][] => (t.half ? [[t.half.qty, t.half.px], [t.qty - t.half.qty, t.ltp]].map(([q, px]) => [t.kind as Segment, (t.dir > 0 ? t.entry : px) * q, (t.dir > 0 ? px : t.entry) * q]) : t.legs ? t.legs.map((l) => ['OPT', (l.dir > 0 ? l.entry : l.ltp) * l.qty, (l.dir > 0 ? l.ltp : l.entry) * l.qty]) : t.kind === 'OPT' || t.dir > 0 ? [[t.kind as Segment, t.entry * t.qty, t.ltp * t.qty]] : [[t.kind as Segment, t.ltp * t.qty, t.entry * t.qty]]);
const cents = (v: number) => Math.round(v * 100) / 100;
/** Profit before and after the real charges of a round trip. */
export function result(t: Trade, perOrder = 20) { let gross = 0, charges = 0, slip = 0; for (const [seg, buy, sell] of sides(t)) { gross += sell - buy; charges += bill(seg, buy, sell, perOrder).total; slip += slippage(seg, buy, sell); } return { gross: cents(gross), charges: cents(charges), slip: cents(slip), pnl: cents(gross - charges - slip) }; }
export const stockQty = (s: Rules, entry: number, risk: number, used = 0) => sharesFor((s.capital * s.riskPct) / 100, s.capital - used, s.brokerage, entry, risk);
/** What an open trade can still lose by plan. For trades saved by an older version it is worked out from their stop. */
const riskOf = (t: Trade) => t.risk ?? (t.legs ? (t.stop > 0 ? t.stop : Math.max(0, -(bounds(t.legs).worst ?? -1e9))) : t.kind === 'OPT' ? t.entry * t.qty : Math.abs(t.entry - t.stop) * t.qty);
const marginOf = (t: Trade) => t.margin ?? (t.legs ? 0 : t.kind === 'OPT' ? t.entry * t.qty : t.entry * t.qty * MARGIN.share);
const sameLegs = (a: { strike: number; call: boolean; dir: number }[], b: typeof a) => { const k = (l: typeof a) => l.map((x) => [x.strike, x.call, x.dir].join()).sort().join(';'); return k(a) === k(b); };

/** Exit 1 of a trade with two exits. A single share cannot be halved, so then only the stop moves. */
function bookHalf(t: Trade) { const qty = Math.floor(t.qty / 2); if (qty) t.half = { qty, px: t.x1! }; t.risk = 0; t.stop = t.entry; }
const atHalf = (t: Trade, best: number) => !!t.x1 && t.stop !== t.entry && t.dir * (best - t.x1) >= 0;

/** Paper trades only. There is no code in this site that can send an order to a broker. */
export class TradeBook {
  list: Trade[] = []; perOrder = 20;
  async load() { this.list = (await load<Trade[]>('trades2')) ?? []; }
  private save() { void save('trades2', this.list); }
  get open() { return this.list.filter((t) => t.status === 'Open'); }
  pnl(t: Trade) { return result(t, this.perOrder).pnl; }

  // ---- The emergency lock ----
  lock: Lock | null = null;
  async loadLock() { this.lock = (await load<Lock>('lock')) ?? null; }
  async setLock(l: Lock | null) { this.lock = l; await save('lock', l); }
  locked(now: number) {
    const l = this.lock; if (!l || (l.until !== null && dayOf(now) >= l.until)) return null;
    return l.until === null ? 'You locked trading. Unlock it in Risk Manager when you feel calm.' : 'You locked trading for today. It opens again tomorrow.';
  }

  /** What the open and finished trades mean for the next one. */
  standing(now: number, s: Rules): Omit<Standing, 'same'> {
    this.perOrder = s.brokerage; const today = dayOf(now), d = this.list.filter((t) => dayOf(t.opened) === today), over = this.list.filter((t) => t.closed !== null).sort((a, b) => b.closed! - a.closed!);
    const first = over.findIndex((t) => this.pnl(t) >= 0), streak = first < 0 ? over.length : first, taken = over.filter((t) => dayOf(t.closed!) === today).reduce((a, t) => a + this.pnl(t), 0);
    return { pnl: d.reduce((a, t) => a + this.pnl(t), 0), trades: d.length, open: this.open.length, openRisk: this.open.reduce((a, t) => a + riskOf(t), 0), used: this.open.reduce((a, t) => a + marginOf(t), 0), streak, lastRisk: streak ? riskOf(over[0]) : 0, lost: Math.max(0, -taken), locked: this.locked(now) };
  }
  day(now: number, s: Rules) {
    const w = this.standing(now, s), limit = (s.capital * s.dailyLossPct) / 100;
    return { pnl: w.pnl, limit, trades: w.trades, max: s.maxTradesPerDay, block: stops(s, w)[0] ?? null, open: w.open, maxOpen: s.maxOpen, openRisk: w.openRisk, left: leftToday(s, w), used: w.used, streak: w.streak, locked: w.locked, canUnlock: this.lock?.until === null };
  }
  /** Judges a trade before it is opened. */
  check(o: Order, now: number, s: Rules): Check {
    const same = this.open.some((t) => t.symbol === o.symbol && (o.kind === 'MULTI' ? !!t.legs && sameLegs(t.legs, o.legs ?? []) : !t.legs && t.dir === o.dir));
    return check(o, s, { ...this.standing(now, s), same });
  }
  /** The only way into the book: every trade passes the check here, whatever screen it came from. Returns why not, or null when it is open. */
  put(o: Order, m: { id?: string; key: string; underKey: string; setup: string; legs?: TradeLeg[]; expiry?: number; x1?: number }, now: number, s: Rules): string | null {
    if (!isOpen(now) || (o.kind !== 'MULTI' && minuteOf(now) >= SQUARE_OFF)) return 'The market is closed for new intraday trades.';
    const c = this.check(o, now, s); if (c.blocks.length) return c.blocks[0]; if (!(o.entry > 0) && !m.legs) return 'There is no price right now.'; const i = id(), base = { id: i, setupId: m.id ?? i, symbol: o.symbol, label: o.label, key: m.key, underKey: m.underKey, dir: o.dir, qty: o.qty, stop: o.stop, target: o.target, opened: now, closed: null, status: 'Open' as const, setup: m.setup, risk: c.loss ?? 0, margin: c.margin, ...(m.x1 ? { x1: m.x1 } : {}) };
    this.list.push(m.legs ? { ...base, kind: 'MULTI', entry: 0, ltp: 0, legs: m.legs, expiry: m.expiry } : { ...base, kind: o.kind, entry: o.entry, ltp: o.entry }); this.save(); return null;
  }
  /** Why a signal cannot be traded any more, or null. */
  past(u: Setup, ltp: number): string | null {
    if (this.list.some((t) => t.setupId === u.id)) return 'You already took this signal.';
    if (u.netR !== null) return 'This signal is already finished.';
    return u.dir * (ltp - u.stop) <= 0 || u.dir * (u.target - ltp) <= 0 ? 'Price is already past the stop or target.' : null;
  }

  tick(price: (key: string) => number | undefined, now: number) {
    let changed = false;
    for (const t of this.open) {
      let why: Trade['status'] | null = null;
      if (t.legs) {
        for (const l of t.legs) l.ltp = price(l.key) ?? l.ltp; const p = this.pnl(t), over = dayOf(now) > t.expiry! || (dayOf(now) === t.expiry && minuteOf(now) >= SQUARE_OFF); if (dayOf(now) > t.expiry!) continue; // catchUp settles it
        why = over ? 'Time' : t.stop > 0 && p <= -t.stop ? 'Stop' : t.target > 0 && p >= t.target ? 'Target' : null;
      } else {
        t.ltp = price(t.key) ?? t.ltp; const u = price(t.underKey);
        if (u !== undefined && dayOf(now) === dayOf(t.opened) && minuteOf(now) < SQUARE_OFF && atHalf(t, u)) { bookHalf(t); changed = true; }
        why = dayOf(now) > dayOf(t.opened) || minuteOf(now) >= SQUARE_OFF ? 'Time' : u === undefined ? null : t.dir * (u - t.stop) <= 0 ? 'Stop' : t.dir * (u - t.target) >= 0 ? 'Target' : null;
      }
      if (why) { t.status = why; t.closed = now; changed = true; }
    }
    if (changed) this.save();
  }

  /** `px` gives the fresh price of each part of the trade. */
  close(id: string, now: number, px: (key: string) => number) { const t = this.open.find((x) => x.id === id); if (!t) return false; if (t.legs) for (const l of t.legs) l.ltp = px(l.key); else t.ltp = px(t.key); t.status = 'Closed'; t.closed = now; this.save(); return true; }
  note(id: string, text: string) { const t = this.list.find((x) => x.id === id); if (t) { t.note = text.slice(0, 500); this.save(); } }

  /** The page may have been closed while a trade was running: replay the candles it missed. */
  async catchUp(data: Past) {
    const now = data.now, today = dayOf(now), read = async (key: string, day: number) => { const past = await data.history(key, day, Math.min(day, today - 1)); return day === today ? join(past, await data.today(key)) : past; };
    for (const t of this.open) {
      try {
        if (t.legs) { // Past its expiry, each option is worth what the stock's close makes it worth
          if (today <= t.expiry!) continue; const b = await read(t.underKey, t.expiry!), px = b.c.at(-1); if (!px) continue; for (const l of t.legs) l.ltp = Math.max(0, l.call ? px - l.strike : l.strike - px); t.status = 'Time'; t.closed = t.expiry! * DAY + SQUARE_OFF * 60000; continue;
        }
        const day = dayOf(t.opened), b = await read(t.underKey, day); let why: Trade['status'] | null = null, at = 0;
        for (let i = 0; i < b.t.length && !why; i++) {
          at = b.t[i]; if (at < t.opened || at + BAR > now) continue; // the candle in which the trade opened is left out: it also holds earlier prices
          if (minuteOf(at) >= SQUARE_OFF) why = 'Time'; else if (t.dir > 0 ? b.l[i] <= t.stop : b.h[i] >= t.stop) why = 'Stop'; else { if (atHalf(t, t.dir > 0 ? b.h[i] : b.l[i])) bookHalf(t); if (t.dir > 0 ? b.h[i] >= t.target : b.l[i] <= t.target) why = 'Target'; }
        }
        if (!why && day < today) { why = 'Time'; at = b.t.at(-1) ?? t.opened; }
        if (!why) continue;
        const own = t.key === t.underKey ? b : await read(t.key, day), j = lower(own.t, at + 1) - 1;
        t.ltp = t.kind === 'STOCK' && why !== 'Time' ? (why === 'Stop' ? t.stop : t.target) : j >= 0 ? (why === 'Time' ? own.o[j] : own.c[j]) : t.ltp;
        t.status = why; t.closed = why === 'Time' ? at : at + BAR;
      } catch { /* tried again the next time the page opens */ }
    }
    this.save();
  }
  view() { return [...this.list].sort((a, b) => b.opened - a.opened).map((t) => ({ ...t, ...result(t, this.perOrder), openedAt: iso(t.opened), closedAt: t.closed && iso(t.closed) })); }
}
const id = () => Math.random().toString(36).slice(2, 10);

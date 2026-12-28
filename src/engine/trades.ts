import { BAR, Bars, DAY, Rules, SQUARE_OFF, dayOf, isOpen, iso, isoDay, join, lower, minuteOf } from './core';
import { Segment, bill, deliveryBill, slippage } from './charges';
import { Check, MARGIN, Order, Standing, bounds, check, leftToday, sharesFor, stops } from './risk';
import { Setup } from './signals';
import { load, save } from './store';
import { leap } from './quality';

/** What catch-up needs to know about past prices. */
export interface Past { readonly now: number; history(key: string, from: number, to: number): Promise<Bars>; today(key: string): Promise<Bars> }
export interface TradeLeg { key: string; strike: number; call: boolean; dir: 1 | -1; qty: number; entry: number; ltp: number }
export interface Trade {
  id: string; setupId: string; symbol: string; kind: Segment | 'MULTI'; label: string; key: string; underKey: string; dir: number; qty: number;
  /** For a strategy, stop and target are rupees of loss and profit, and it may run until its expiry day. */
  entry: number; stop: number; target: number; ltp: number; opened: number; closed: number | null; status: 'Open' | 'Stop' | 'Target' | 'Time' | 'Closed' | 'Split';
  setup?: string; note?: string; legs?: TradeLeg[]; expiry?: number;
  /** Rupees it was planned to lose at most, and the money it ties up. Trades saved before version 5 have neither. */
  risk?: number; margin?: number;
  /** Trades from the Today page: at the price x1 half is sold and the stop moves to the entry price. `half` holds how many shares went, and at what price. */
  x1?: number; half?: { qty: number; px: number };
  /** When exit 1 was reached. Candles before that moment must not be compared with the moved stop. */
  moved?: number;
  /** Trades from the Swing page stay open overnight, at most until the day `until`. `from` is the price of the share when it was opened, `last` the newest one seen. */
  swing?: { until: number; from: number; last: number };
}
/** Stops new paper trades. `until` is the first day that trading may start again, or null until the person unlocks it. */
export interface Lock { at: number; until: number | null }
/** What was bought and sold. A trade that sold half first counts as two round trips, which charges one order too many rather than one too few. */
const sides = (t: Trade): [Segment, number, number][] => (t.half ? [[t.half.qty, t.half.px], [t.qty - t.half.qty, t.ltp]].map(([q, px]) => [t.kind as Segment, (t.dir > 0 ? t.entry : px) * q, (t.dir > 0 ? px : t.entry) * q]) : t.legs ? t.legs.map((l) => ['OPT', (l.dir > 0 ? l.entry : l.ltp) * l.qty, (l.dir > 0 ? l.ltp : l.entry) * l.qty]) : t.kind === 'OPT' || t.dir > 0 ? [[t.kind as Segment, t.entry * t.qty, t.ltp * t.qty]] : [[t.kind as Segment, t.ltp * t.qty, t.entry * t.qty]]);
const cents = (v: number) => Math.round(v * 100) / 100;
/** Profit before and after the real charges of a round trip. Shares kept overnight cost delivery charges, which are higher. */
export function result(t: Trade, perOrder = 20) { let gross = 0, charges = 0, slip = 0; for (const [seg, buy, sell] of sides(t)) { gross += sell - buy; charges += t.swing && seg === 'STOCK' ? deliveryBill(buy, sell, perOrder) : bill(seg, buy, sell, perOrder).total; slip += slippage(seg, buy, sell); } return { gross: cents(gross), charges: cents(charges), slip: cents(slip), pnl: cents(gross - charges - slip) }; }
export const stockQty = (s: Rules, entry: number, risk: number, used = 0) => sharesFor((s.capital * s.riskPct) / 100, s.capital - used, s.brokerage, entry, risk);
/** What an open trade can still lose by plan. For trades saved by an older version it is worked out from their stop. */
export const riskOf = (t: Trade) => t.risk ?? (t.legs ? (t.stop > 0 ? t.stop : Math.max(0, -(bounds(t.legs).worst ?? -1e9))) : t.kind === 'OPT' ? t.entry * t.qty : Math.abs(t.entry - t.stop) * t.qty);
export const marginOf = (t: Trade) => t.margin ?? (t.legs ? 0 : t.kind === 'OPT' ? t.entry * t.qty : t.entry * t.qty * MARGIN.share);
const sameLegs = (a: { strike: number; call: boolean; dir: number }[], b: typeof a) => { const k = (l: typeof a) => l.map((x) => [x.strike, x.call, x.dir].join()).sort().join(';'); return k(a) === k(b); };

/** Exit 1 of a trade with two exits. A single share or one lot cannot be halved, so then only the stop moves. */
function bookHalf(t: Trade, at: number) { const qty = t.kind === 'STOCK' ? Math.floor(t.qty / 2) : 0; if (qty) t.half = { qty, px: t.x1! }; t.risk = 0; t.moved = at; t.stop = even(t); }
/** The price of the share at which the trade was opened. For a future this is not the price of the contract. */
const even = (t: Trade) => t.swing?.from ?? t.entry;
const atHalf = (t: Trade, best: number) => !!t.x1 && t.stop !== even(t) && t.dir * (best - t.x1) >= 0;
/** A price that is suddenly a third lower or half as high again comes from a split or a bonus share, not from trading. */
const jumped = (a: number, b: number) => a > 0 && b > 0 && Math.abs(Math.log(b / a)) > 0.4;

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
    const first = over.findIndex((t) => this.pnl(t) >= 0), streak = first < 0 ? over.length : first, ended = over.filter((t) => dayOf(t.closed!) === today), taken = ended.reduce((a, t) => a + this.pnl(t), 0);
    // A swing trade from an earlier day that ended today counts for today's loss limit too
    return { pnl: [...d, ...ended.filter((t) => dayOf(t.opened) < today)].reduce((a, t) => a + this.pnl(t), 0), trades: d.length, open: this.open.length, openRisk: this.open.reduce((a, t) => a + riskOf(t), 0), used: this.open.reduce((a, t) => a + marginOf(t), 0), streak, lastRisk: streak ? riskOf(over[0]) : 0, lost: Math.max(0, -taken), locked: this.locked(now) };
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
  put(o: Order, m: { id?: string; key: string; underKey: string; setup: string; legs?: TradeLeg[]; expiry?: number; x1?: number; until?: number }, now: number, s: Rules): string | null {
    if (!isOpen(now) || (o.kind !== 'MULTI' && !o.overnight && minuteOf(now) >= SQUARE_OFF)) return o.overnight ? 'The market is closed.' : 'The market is closed for new intraday trades.';
    const c = this.check(o, now, s); if (c.blocks.length) return c.blocks[0]; if (!(o.entry > 0) && !m.legs) return 'There is no price right now.'; const i = id(), base = { id: i, setupId: m.id ?? i, symbol: o.symbol, label: o.label, key: m.key, underKey: m.underKey, dir: o.dir, qty: o.qty, stop: o.stop, target: o.target, opened: now, closed: null, status: 'Open' as const, setup: m.setup, risk: c.loss ?? 0, margin: c.margin, ...(m.x1 ? { x1: m.x1 } : {}), ...(o.overnight ? { swing: { until: m.until!, from: o.under, last: o.under } } : {}) };
    this.list.push(m.legs ? { ...base, kind: 'MULTI', entry: 0, ltp: 0, legs: m.legs, expiry: m.expiry } : { ...base, kind: o.kind, entry: o.entry, ltp: o.entry }); this.save(); return null;
  }
  /** Why a signal cannot be traded any more, or null. */
  past(u: Setup, ltp: number): string | null {
    if (this.list.some((t) => t.setupId === u.id)) return 'You already took this signal.';
    if (u.netR !== null) return 'This signal is already finished.';
    return u.dir * (ltp - u.stop) <= 0 || u.dir * (u.target - ltp) <= 0 ? 'Price is already past the stop or target.' : null;
  }

  /** Trades whose missed candles are not read yet. Until then the newest price must not decide anything: the stop may have been hit before it. */
  private behind = new Set<string>(); private busy = false;
  get waiting() { return this.behind.size > 0; } isBehind(id: string) { return this.behind.has(id); }
  /** `trading` is false on holidays and outside market hours. Then nothing happens to a swing trade. */
  /** Returns what happened: trades that ended, and trades that reached exit 1. */
  tick(price: (key: string) => number | undefined, now: number, trading = isOpen(now)): { t: Trade; what: 'half' | Trade['status'] }[] {
    let changed = false; const news: { t: Trade; what: 'half' | Trade['status'] }[] = [];
    for (const t of this.open) {
      let why: Trade['status'] | null = null; if (this.behind.has(t.id)) continue;
      if (t.swing) {
        const u = price(t.underKey), w = t.swing; if (!trading || u === undefined || dayOf(now) > w.until) continue; // catchUp settles what is over
        if (jumped(w.last, u)) why = 'Split'; else {
          t.ltp = price(t.key) ?? t.ltp; w.last = u; if (atHalf(t, u)) { bookHalf(t, now); changed = true; news.push({ t, what: 'half' }); }
          why = dayOf(now) === w.until && minuteOf(now) >= SQUARE_OFF ? 'Time' : t.dir * (u - t.stop) <= 0 ? 'Stop' : t.dir * (u - t.target) >= 0 ? 'Target' : null;
        }
      } else if (t.legs) {
        for (const l of t.legs) l.ltp = price(l.key) ?? l.ltp; const p = this.pnl(t), over = dayOf(now) > t.expiry! || (dayOf(now) === t.expiry && minuteOf(now) >= SQUARE_OFF); if (dayOf(now) > t.expiry!) continue; // catchUp settles it
        why = over ? 'Time' : t.stop > 0 && p <= -t.stop ? 'Stop' : t.target > 0 && p >= t.target ? 'Target' : null;
      } else {
        t.ltp = price(t.key) ?? t.ltp; const u = price(t.underKey);
        if (u !== undefined && dayOf(now) === dayOf(t.opened) && minuteOf(now) < SQUARE_OFF && atHalf(t, u)) { bookHalf(t, now); changed = true; news.push({ t, what: 'half' }); }
        why = dayOf(now) > dayOf(t.opened) || minuteOf(now) >= SQUARE_OFF ? 'Time' : u === undefined ? null : t.dir * (u - t.stop) <= 0 ? 'Stop' : t.dir * (u - t.target) >= 0 ? 'Target' : null;
      }
      if (why) { t.status = why; t.closed = now; changed = true; news.push({ t, what: why }); }
    }
    if (changed) this.save(); return news;
  }

  /**
   * Without the token one price a minute comes in, so a stop loss that was touched and left within the minute would stay unseen until the page is
   * opened again. The highest and lowest price of each finished minute close that gap, by the rules of the replay below: the minute in which the trade
   * opened is left out, a gap fills at the first price after it, and the stop counts before an exit.
   */
  minutes(key: string, b: Bars, isIndex: boolean): { t: Trade; what: 'half' | Trade['status'] }[] {
    const news: { t: Trade; what: 'half' | Trade['status'] }[] = [];
    for (const t of this.open) {
      if (t.underKey !== key || t.legs || this.behind.has(t.id)) continue; const d = t.dir, day = dayOf(b.t[b.t.length - 1] ?? 0);
      if (t.swing ? day > t.swing.until : day !== dayOf(t.opened)) continue;
      for (let i = lower(b.t, Math.max(t.moved ?? t.opened, this.looked.get(t.id) ?? 0)); i < b.t.length; i++) {
        const at = b.t[i], best = d > 0 ? b.h[i] : b.l[i], worst = d > 0 ? b.l[i] : b.h[i], far = (px: number) => leap({ ltp: b.c[i], at }, { ltp: px, at }, isIndex ? 'index' : 'share'); this.looked.set(t.id, at + 60000);
        if (minuteOf(at) >= SQUARE_OFF && (!t.swing || day === t.swing.until)) break; if (far(best) || far(worst) || (t.swing && jumped(t.swing.last, b.o[i]))) continue;
        let why: Trade['status'] | null = null, px = 0;
        if (d * (b.o[i] - t.stop) <= 0) [why, px] = ['Stop', b.o[i]]; else if (d * (worst - t.stop) <= 0) [why, px] = ['Stop', t.stop];
        else { if (atHalf(t, best)) { bookHalf(t, at + 60000); news.push({ t, what: 'half' }); } if (d * (best - t.target) >= 0) [why, px] = ['Target', d * (b.o[i] - t.target) > 0 ? b.o[i] : t.target]; }
        if (why) { if (t.kind === 'STOCK') t.ltp = px; t.status = why; t.closed = at + 60000; news.push({ t, what: why }); break; }
      }
    }
    if (news.length) this.save(); return news;
  }
  private looked = new Map<string, number>();

  /** Keeps the newest prices of swing trades, for the next time the page opens. */
  keep() { if (this.open.some((t) => t.swing)) this.save(); }
  /** `px` gives the fresh price of each part of the trade. */
  close(id: string, now: number, px: (key: string) => number) { const t = this.open.find((x) => x.id === id); if (!t) return false; if (t.legs) for (const l of t.legs) l.ltp = px(l.key); else t.ltp = px(t.key); t.status = 'Closed'; t.closed = now; this.save(); return true; }
  note(id: string, text: string) { const t = this.list.find((x) => x.id === id); if (t) { t.note = text.slice(0, 500); this.save(); } }

  /** The page may have been closed while a trade was running: replay the candles it missed. */
  async catchUp(data: Past) {
    if (this.busy) return; this.busy = true; this.behind = new Set(this.open.map((t) => t.id)); try { await this.settle(data); } finally { this.busy = false; }
  }
  private async settle(data: Past) {
    const now = data.now, today = dayOf(now), read = async (key: string, day: number) => { const past = await data.history(key, day, Math.min(day, today - 1)); return day === today ? join(past, await data.today(key)) : past; };
    for (const t of this.open) {
      try {
        if (t.legs) { // Past its expiry, each option is worth what the stock's close makes it worth
          if (today <= t.expiry!) { this.behind.delete(t.id); continue; } const b = await read(t.underKey, t.expiry!), px = b.c.at(-1); if (!px) continue; for (const l of t.legs) l.ltp = Math.max(0, l.call ? px - l.strike : l.strike - px); t.status = 'Time'; t.closed = t.expiry! * DAY + SQUARE_OFF * 60000; this.behind.delete(t.id); continue;
        }
        if (t.swing) { await this.replay(t, data); this.behind.delete(t.id); continue; }
        const day = dayOf(t.opened), b = await read(t.underKey, day), since = t.moved ?? t.opened; let why: Trade['status'] | null = null, at = 0;
        for (let i = 0; i < b.t.length && !why; i++) {
          at = b.t[i]; if (at < since || at + BAR > now) continue; // the candle in which the trade opened is left out: it also holds earlier prices
          if (minuteOf(at) >= SQUARE_OFF) why = 'Time'; else if (t.dir > 0 ? b.l[i] <= t.stop : b.h[i] >= t.stop) why = 'Stop'; else { if (atHalf(t, t.dir > 0 ? b.h[i] : b.l[i])) bookHalf(t, at + BAR); if (t.dir > 0 ? b.h[i] >= t.target : b.l[i] <= t.target) why = 'Target'; }
        }
        if (!why && day < today) { why = 'Time'; at = b.t.at(-1) ?? t.opened; }
        if (!why || t.status !== 'Open') { this.behind.delete(t.id); continue; }
        const own = t.key === t.underKey ? b : await read(t.key, day), j = lower(own.t, at + 1) - 1;
        t.ltp = t.kind === 'STOCK' && why !== 'Time' ? (why === 'Stop' ? t.stop : t.target) : j >= 0 ? (why === 'Time' ? own.o[j] : own.c[j]) : t.ltp;
        t.status = why; t.closed = why === 'Time' ? at : at + BAR; this.behind.delete(t.id);
      } catch { /* the clock tries again in half a minute */ }
    }
    this.save();
  }
  /** Every five minutes of a swing trade since it was opened, or since exit 1. A gap fills at the first price after it, and the stop counts before an exit. */
  private async replay(t: Trade, data: Past) {
    const w = t.swing!, now = data.now, today = dayOf(now), since = t.moved ?? t.opened, day = dayOf(since), d = t.dir, end = Math.min(today, w.until);
    const span = async (key: string, a: number, z: number) => { const past = await data.history(key, a, Math.min(z, today - 1)); return z === today ? join(past, await data.today(key)) : past; };
    const b = await span(t.underKey, day, end); let why: Trade['status'] | null = null, at = 0, px = 0, seen = t.moved ? w.last : w.from;
    for (let i = 0; i < b.t.length && !why; i++) {
      at = b.t[i]; if (at < since || at + BAR > now) continue; const best = d > 0 ? b.h[i] : b.l[i];
      if (jumped(seen, b.o[i])) { why = 'Split'; break; }
      if (dayOf(at) === w.until && minuteOf(at) >= SQUARE_OFF) [why, px] = ['Time', b.o[i]];
      else if (d * (b.o[i] - t.stop) <= 0) [why, px] = ['Stop', b.o[i]]; else if (d > 0 ? b.l[i] <= t.stop : b.h[i] >= t.stop) [why, px] = ['Stop', t.stop];
      else { if (atHalf(t, best)) bookHalf(t, at + BAR); if (d * (best - t.target) >= 0) [why, px] = ['Target', d * (b.o[i] - t.target) > 0 ? b.o[i] : t.target]; }
      seen = b.c[i];
    }
    if (!why && today > w.until && b.t.length) { why = 'Time'; at = b.t[b.t.length - 1]; px = b.c[b.t.length - 1]; }
    if (why !== 'Split') w.last = seen;
    if (t.status !== 'Open') return;
    // It still runs: show the newest price, also in the evening when no new one comes in
    if (!why) { if (seen !== w.from && t.kind === 'STOCK') t.ltp = seen; else if (t.kind !== 'STOCK' && b.t.length) { const d2 = dayOf(b.t[b.t.length - 1]), own = await span(t.key, d2, d2); t.ltp = own.c[own.t.length - 1] ?? t.ltp; } return; }
    // A future ends at its own price. After a split the last price from before it is the only fair one
    if (why !== 'Split') { if (t.kind === 'STOCK') t.ltp = px; else { const own = await span(t.key, dayOf(at), dayOf(at)), j = lower(own.t, at + 1) - 1; if (j >= 0) t.ltp = own.c[j]; } }
    t.status = why; t.closed = why === 'Time' || why === 'Split' ? at : at + BAR;
  }
  view() { return [...this.list].sort((a, b) => b.opened - a.opened).map((t) => ({ ...t, ...result(t, this.perOrder), openedAt: iso(t.opened), closedAt: t.closed && iso(t.closed), until: t.swing ? isoDay(t.swing.until) : null })); }
}
const id = () => Math.random().toString(36).slice(2, 10);

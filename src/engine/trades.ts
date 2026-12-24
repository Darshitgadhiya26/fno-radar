import { BAR, Bars, DAY, Rules, SQUARE_OFF, Stock, dayOf, isOpen, iso, join, lower, minuteOf } from './core';
import { Segment, bill, slippage } from './charges';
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
}
const sides = (t: Trade): [Segment, number, number][] => (t.legs ? t.legs.map((l) => ['OPT', (l.dir > 0 ? l.entry : l.ltp) * l.qty, (l.dir > 0 ? l.ltp : l.entry) * l.qty]) : t.kind === 'OPT' || t.dir > 0 ? [[t.kind as Segment, t.entry * t.qty, t.ltp * t.qty]] : [[t.kind as Segment, t.ltp * t.qty, t.entry * t.qty]]);
const cents = (v: number) => Math.round(v * 100) / 100;
/** Profit before and after the real charges of a round trip. */
export function result(t: Trade, perOrder = 20) { let gross = 0, charges = 0, slip = 0; for (const [seg, buy, sell] of sides(t)) { gross += sell - buy; charges += bill(seg, buy, sell, perOrder).total; slip += slippage(seg, buy, sell); } return { gross: cents(gross), charges: cents(charges), slip: cents(slip), pnl: cents(gross - charges - slip) }; }
export const stockQty = (s: Rules, entry: number, risk: number) => (risk <= 0 ? 0 : Math.floor(Math.min((s.capital * s.riskPct) / 100 / risk, (s.capital * 5) / entry)));

/** Paper trades only. There is no code in this site that can send an order to a broker. */
export class TradeBook {
  list: Trade[] = []; perOrder = 20;
  async load() { this.list = (await load<Trade[]>('trades2')) ?? []; }
  private save() { void save('trades2', this.list); }
  get open() { return this.list.filter((t) => t.status === 'Open'); }
  pnl(t: Trade) { return result(t, this.perOrder).pnl; }

  day(now: number, s: Rules) {
    this.perOrder = s.brokerage; const d = this.list.filter((t) => dayOf(t.opened) === dayOf(now)), total = d.reduce((a, t) => a + this.pnl(t), 0), limit = (s.capital * s.dailyLossPct) / 100;
    const block = total <= -limit ? `Daily loss limit of ₹${Math.round(limit).toLocaleString('en-IN')} reached. No more trades today.` : d.length >= s.maxTradesPerDay ? `You set a limit of ${s.maxTradesPerDay} trades a day.` : null;
    return { pnl: total, limit, trades: d.length, max: s.maxTradesPerDay, block };
  }

  /** Returns an error message, or null when the trade was opened. */
  take(u: Setup, st: Stock, kind: string, opt: { key: string; px: number; strike: number } | null, ltp: number, fut: number, now: number, s: Rules, setup: string): string | null {
    if (!isOpen(now) || minuteOf(now) >= SQUARE_OFF) return 'The market is closed for new intraday trades.';
    const block = this.day(now, s).block; if (block) return block;
    if (this.list.some((t) => t.setupId === u.id)) return 'You already took this signal.';
    if (u.netR !== null) return 'This signal is already finished.';
    if (u.dir * (ltp - u.stop) <= 0 || u.dir * (u.target - ltp) <= 0) return 'Price is already past the stop or target.';
    const add = (kind: Segment, key: string, entry: number, qty: number, label: string) => { this.list.push({ id: id(), setupId: u.id, symbol: u.symbol, underKey: st.key, dir: u.dir, stop: u.stop, target: u.target, opened: now, closed: null, status: 'Open', kind, key, entry, ltp: entry, qty, label, setup }); this.save(); return null; };
    if (kind === 'STOCK' && !st.isIndex) { const q = stockQty(s, ltp, Math.abs(ltp - u.stop)); return q < 1 ? 'Your risk per trade is too small for even one share.' : add('STOCK', st.key, ltp, q, `${st.symbol} shares`); }
    if (kind === 'FUT' && st.futKey && fut > 0) return add('FUT', st.futKey, fut, st.lot, `${st.symbol} futures, 1 lot`);
    if (kind === 'OPT' && opt) return opt.px > 0 ? add('OPT', opt.key, opt.px, st.lot, `${st.symbol} ${opt.strike} ${u.dir > 0 ? 'CE' : 'PE'}, 1 lot`) : 'This option has no price right now.';
    return 'That trade type is not available here.';
  }
  /** An option strategy: all legs open together at their last prices. */
  takeMulti(st: Stock, name: string, legs: TradeLeg[], expiry: number, stop: number, target: number, now: number, s: Rules): string | null {
    if (!isOpen(now)) return 'The market is closed for new trades.'; const block = this.day(now, s).block; if (block) return block;
    if (!legs.length || legs.some((l) => !(l.entry > 0))) return 'One of the options has no price right now.'; const i = id();
    this.list.push({ id: i, setupId: i, symbol: st.symbol, underKey: st.key, kind: 'MULTI', key: legs[0].key, label: `${st.symbol} ${name}`, dir: 1, qty: st.lot, entry: 0, ltp: 0, stop, target, opened: now, closed: null, status: 'Open', setup: 'Strategy', legs, expiry }); this.save(); return null;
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
        why = dayOf(now) > dayOf(t.opened) || minuteOf(now) >= SQUARE_OFF ? 'Time' : u === undefined ? null : t.dir * (u - t.stop) <= 0 ? 'Stop' : t.dir * (u - t.target) >= 0 ? 'Target' : null;
      }
      if (why) { t.status = why; t.closed = now; changed = true; }
    }
    if (changed) this.save();
  }

  close(id: string, now: number) { const t = this.open.find((x) => x.id === id); if (!t) return false; t.status = 'Closed'; t.closed = now; this.save(); return true; }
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
          if (minuteOf(at) >= SQUARE_OFF) why = 'Time'; else if (t.dir > 0 ? b.l[i] <= t.stop : b.h[i] >= t.stop) why = 'Stop'; else if (t.dir > 0 ? b.h[i] >= t.target : b.l[i] <= t.target) why = 'Target';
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

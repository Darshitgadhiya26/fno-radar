import { Company, HOLD_FROM, Plan, PriceSide, Verdict, judge, keep, readCompany } from './company';
import { Bars, CLOSE, DAY, Rules, Stock, UserError, dayOf, iso, isoDay, join, lower, minuteOf, pool, slice, sleep } from './core';
import { Feed, TokenError } from './feed';
import { News, readNews } from './news';
import { Order, gainOf, lossOf, sharesFor } from './risk';
import { sectorOf } from './sectors';
import { load, save } from './store';
import {
  COST,
  Daily,
  PLAN,
  RULES,
  Rule,
  SWING_PRACTICE,
  Side,
  Swing,
  SwingProof,
  comingUp,
  enterStep,
  findSwing,
  leadersOf,
  runSwing,
  toDaily,
  verdictOfRule,
} from './swing';
import { SWING_PROOF } from './swing-proof';
import { Fact, onTick, ratingOf } from './today';
import type { Seen } from './health';
import type { Trade } from './trades';

/** What the desk needs from the scanner. */
export interface Host {
  feed: Feed;
  rules: () => Rules;
  /** Shares with futures and options, about 220 of the largest and busiest. */
  shares: () => Stock[];
  nifty: () => Stock | null;
  now: () => number;
  open: () => boolean;
  quote: (symbol: string) => { ltp: number; at: number; seen: Seen } | null;
  /** Today's finished candle as [time, open, high, low, close, volume], once the session is over. */
  finished: (symbol: string) => number[] | null;
  nextDay: (day: number) => number;
  tell: (title: string, text: string, symbol: string) => void;
}

export type Tab = 'today' | 'swing' | 'long';
/** One call as it was shown, and how it ended. Written once, never removed. */
export interface CallRecord {
  id: string;
  tab: Tab;
  symbol: string;
  dir: number;
  label: string;
  at: number;
  price: number;
  stop: number;
  x1: number;
  x2: number;
  nifty: number;
  /** When an intraday signal came, in Indian time. Needed to follow it later. */
  from?: number;
  end: { at: number; how: string; pct: number | null; nifty: number } | null;
}
export interface OwnShare {
  id: string;
  symbol: string;
  qty: number;
  price: number;
}
interface Saved {
  to: number;
  b: Bars;
}

const BACK = 960;
const YEARS = 3640;
const WEEK = 7 * DAY;
/** Most of the capital that one swing trade may use, in percent. */
const SWING_PART = 25;
const r2 = (v: number) => Math.round(v * 100) / 100;
const weekOf = (day: number) => Math.floor((day + 3) / 7);
/** Finance companies that do not lend: judged like any other company. */
const FEES = new Set(
  'BSE CDSL CAMS KFINTECH MCX IEX HDFCAMC NAM-INDIA ANGELONE MOTILALOFS PAYTM POLICYBZR 360ONE NUVAMA ANANDRATHI'.split(' '),
);
const bankLike = (symbol: string) => {
  const s = sectorOf(symbol);
  return s === 'Banks' || (s === 'Finance' && !FEES.has(symbol));
};
/** Prices the exchange would take. */
const steps = (p: Plan) => ({ lo: onTick(p.lo, 1), hi: onTick(p.hi, -1), stop: onTick(p.stop), x1: onTick(p.x1), x2: onTick(p.x2) });
export const RULE_NAME: Record<Rule, string> = {
  breakout: 'Breakout',
  pullback: 'Pullback',
  dip: 'Dip in a trend',
  leader: 'Leader',
  squeeze: 'Squeeze',
  hold: 'Long trend',
};

/** Daily prices, company data, news and the record of every call: everything behind the pages Swing and Long term. */
export class Desk {
  private days = new Map<string, Daily>();
  private nifty: Daily | null = null;
  private loaded = -1;
  private busy = false;
  private done = 0;
  private total = 0;
  private error: string | null = null;
  private found: Swing[] = [];
  private own: SwingProof | null = null;
  private testing: string | null = null;
  private testError: string | null = null;
  private companies = new Map<string, Company>();
  private news = new Map<string, News[]>();
  private newsAt = 0;
  private coBusy = false;
  private coText: string | null = null;
  private coOk = false;
  private calls = new Map<string, CallRecord>();
  private mine: OwnShare[] = [];
  private ready: Promise<void> | null = null;

  constructor(private h: Host) {}

  /** Reads what this browser saved. */
  start() {
    return (this.ready ??= (async () => {
      this.own = (await load<SwingProof>('swing1')) ?? null;
      this.mine = (await load<OwnShare[]>('own1')) ?? [];
      for (const c of (await load<CallRecord[]>('calls1')) ?? []) this.calls.set(c.id, c);
    })());
  }

  // ---------- Daily prices
  /** Saved candles plus the new days. When old days changed, for example after a split, everything is read again. */
  private async read(st: Stock, to: number, pri: number): Promise<Bars> {
    const id = 'd1:' + st.key;
    const old = await load<Saved>(id);
    if (old && old.to >= to) return old.b;
    const last = old?.b.t.length ? dayOf(old.b.t[old.b.t.length - 1]) : 0;
    if (old && last > to - 60) {
      const add = toDaily(await this.h.feed.dailyRows(st.key, last - 9, to, pri));
      const same = [...add.t].every((t, i) => {
        const k = lower(old.b.t, t);
        return old.b.t[k] !== t || Math.abs(old.b.c[k] / add.c[i] - 1) < 0.002;
      });
      if (same && add.t.length) {
        const b = join(old.b, slice(add, lower(add.t, last * DAY + 1), add.t.length));
        const keepFrom = lower(b.t, (to - BACK) * DAY);
        const cut = keepFrom > 60 ? slice(b, keepFrom, b.t.length) : b;
        await save(id, { to, b: cut });
        return cut;
      }
    }
    const b = toDaily(await this.h.feed.dailyRows(st.key, to - BACK, to, pri));
    await save(id, { to, b });
    return b;
  }
  private withToday(symbol: string, b: Bars): Bars {
    const row = this.h.finished(symbol);
    return row && b.t.length && dayOf(row[0]) > dayOf(b.t[b.t.length - 1]) ? join(b, toDaily([row])) : b;
  }

  /** Loads what is missing. Called whenever one of the pages is open, and does nothing when all is there. */
  async wake() {
    await this.start();
    const n = this.h.nifty();
    if (this.busy || !n || !this.h.shares().length) return;
    const today = dayOf(this.h.now());
    const row = this.h.finished(n.symbol);
    const stampNow = today * 2 + (row ? 1 : 0);
    if (this.loaded === stampNow) return;
    this.busy = true;
    this.error = null;
    try {
      const nifty = new Daily(this.withToday(n.symbol, await this.read(n, today - 1, 0)));
      if (nifty.n < 300) throw new UserError('The Nifty’s daily prices did not load.');
      const list = this.h.shares();
      const out = new Map<string, Daily>();
      this.done = 0;
      this.total = list.length;
      let failed = 0;
      await pool(list, 6, async (st) => {
        try {
          const b = this.withToday(st.symbol, await this.read(st, today - 1, 0.5));
          if (b.t.length > 60) out.set(st.symbol, new Daily(b));
        } catch (e) {
          if (!(e instanceof UserError)) console.error(e);
          failed++;
        }
        this.done++;
      });
      if (failed > list.length / 5) throw new UserError(`Daily prices of ${failed} shares did not load. Trying again soon.`);
      this.nifty = nifty;
      this.days = out;
      this.compute();
      this.loaded = stampNow;
    } catch (e) {
      this.error = e instanceof UserError ? e.message : 'Daily prices could not be read.';
      if (!(e instanceof UserError)) console.error(e);
      await sleep(15000);
    } finally {
      this.busy = false;
    }
  }

  private get list() {
    return [...this.days].map(([symbol, s]) => ({ symbol, s }));
  }
  /** The last day that every share is compared on. */
  private get day() {
    return this.nifty ? dayOf(this.nifty.b.t[this.nifty.n - 1]) : 0;
  }
  private get proof(): SwingProof | null {
    return this.own ?? SWING_PROOF;
  }
  private verdict(rule: Rule, dir: number) {
    const p = this.proof;
    return p ? verdictOfRule(p.rules[`${rule}-${(dir > 0 ? 'buy' : 'sell') as Side}`]) : 'unproven';
  }

  private compute() {
    const m = this.nifty!;
    const ahead = (d: number) => this.h.nextDay(d);
    const all = [...this.list.flatMap(({ symbol, s }) => findSwing(symbol, s, m, ahead)), ...leadersOf(this.list, m, ahead)];
    for (const x of all) {
      const c = this.calls.get('swing:' + x.id);
      if (c && !c.end && (x.exitDay || x.status === 'Skipped'))
        this.close(c, (x.exitDay ?? x.day) * DAY, x.status === 'Skipped' ? 'Not entered, the price had run away' : x.status, x.netPct);
    }
    this.found = all.filter(
      (x) =>
        x.status === 'New' ||
        x.status === 'Open' ||
        (x.exitDay ?? 0) > this.day - 10 ||
        (x.status === 'Skipped' && this.h.nextDay(x.day) === this.day),
    );
    for (const x of this.found) if (x.status === 'New' && x.day === this.day && this.listed(x, false)) this.logSwing(x);
  }
  /** May this call be shown? Rules that lost in the test only when the person asked to practise with them. */
  private listed(x: Swing, practice: boolean) {
    return (
      x.rule !== 'hold' &&
      this.days.has(x.symbol) &&
      (this.verdict(x.rule, x.dir) !== 'loses' || (practice && SWING_PRACTICE.includes(x.rule)))
    );
  }
  private logSwing(x: Swing) {
    this.log({
      id: 'swing:' + x.id,
      tab: 'swing',
      symbol: x.symbol,
      dir: x.dir,
      label: RULE_NAME[x.rule],
      price: x.close,
      stop: x.stop,
      x1: x.x1,
      x2: x.x2,
    });
  }

  // ---------- The record of calls
  private niftyNow() {
    return this.h.quote('NIFTY')?.ltp ?? (this.nifty ? this.nifty.b.c[this.nifty.n - 1] : 0);
  }
  private dirty = 0;
  private store() {
    if (this.dirty) return;
    this.dirty = 1;
    setTimeout(() => {
      this.dirty = 0;
      void save('calls1', [...this.calls.values()].slice(-5000));
    }, 1500);
  }
  log(c: Omit<CallRecord, 'at' | 'nifty' | 'end'>) {
    if (this.calls.has(c.id)) return;
    this.calls.set(c.id, {
      ...c,
      price: r2(c.price),
      stop: r2(c.stop),
      x1: r2(c.x1),
      x2: r2(c.x2),
      at: this.h.now(),
      nifty: r2(this.niftyNow()),
      end: null,
    });
    this.store();
  }
  close(c: CallRecord, at: number, how: string, pct: number | null) {
    c.end = { at, how, pct: pct === null ? null : r2(pct), nifty: r2(this.niftyNow()) };
    this.store();
  }
  openCalls(tab: Tab) {
    return [...this.calls.values()].filter((c) => c.tab === tab && !c.end);
  }
  /** Every call of a page, newest first, with totals. */
  record(tab: Tab) {
    const all = [...this.calls.values()].filter((c) => c.tab === tab).sort((a, b) => b.at - a.at);
    const over = all.filter((c) => c.end && c.end.pct !== null);
    const mean = (a: number[]) => (a.length ? a.reduce((q, v) => q + v, 0) / a.length : 0);
    return {
      count: all.length,
      finished: over.length,
      won: over.filter((c) => c.end!.pct! > 0).length,
      avg: r2(mean(over.map((c) => c.end!.pct!))),
      nifty: r2(mean(over.filter((c) => c.nifty > 0 && c.end!.nifty > 0).map((c) => (c.end!.nifty / c.nifty - 1) * 100 * c.dir))),
      rows: all.slice(0, 60).map((c) => ({ ...c, at: iso(c.at), end: c.end && { ...c.end, at: iso(c.end.at) } })),
    };
  }

  // ---------- Swing page
  private facts(s: Daily, dir: number, symbol: string): Fact[] {
    const i = s.n - 1;
    const m = this.nifty!;
    const j = m.n - 1;
    const c = s.b.c;
    const side = (v: number, small = 0) => (v * dir > small ? 1 : v * dir < -small ? -1 : 0) as Fact['side'];
    const rel = (c[i] / c[Math.max(0, i - 63)] - 1 - (m.b.c[j] / m.b.c[Math.max(0, j - 63)] - 1)) * 100;
    const vol = s.b.v[i] / Math.max(1, s.vol20[i]);
    const group = this.list
      .filter((x) => sectorOf(x.symbol) === sectorOf(symbol) && x.s.n > 21)
      .map(({ s: x }) => (x.b.c[x.n - 1] / x.b.c[x.n - 21] - 1) * 100);
    const sector = group.reduce((a, v) => a + v, 0) / Math.max(1, group.length);
    const edge = dir > 0 ? Math.max(...s.b.h.slice(Math.max(0, i - 249))) : Math.min(...s.b.l.slice(Math.max(0, i - 249)));
    const room = Math.abs(c[i] / edge - 1) * 100;
    return [
      {
        name: 'Long trend',
        side: side(c[i] - s.sma200[i]),
        text: `Price is ${c[i] > s.sma200[i] ? 'above' : 'below'} its 200-day average ${s.sma200[i].toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      },
      {
        name: 'Short trend',
        side: side(s.ema20[i] - s.sma50[i]),
        text: `The 20-day average is ${s.ema20[i] > s.sma50[i] ? 'above' : 'below'} the 50-day average`,
      },
      { name: 'Momentum', side: side(s.rsi14[i] - 50, 3), text: `RSI (14 days) is ${s.rsi14[i].toFixed(0)}` },
      {
        name: 'Against the Nifty',
        side: side(rel, 1),
        text: `${Math.abs(rel).toFixed(0)}% ${rel >= 0 ? 'better' : 'worse'} than the Nifty in 3 months`,
      },
      { name: 'Volume', side: vol >= 1.3 ? 1 : vol < 0.7 ? -1 : 0, text: `Volume on the last day was ${vol.toFixed(1)} times the usual` },
      {
        name: 'Market',
        side: side(m.b.c[j] - m.sma50[j]),
        text: `The Nifty is ${m.b.c[j] > m.sma50[j] ? 'above' : 'below'} its 50-day average`,
      },
      {
        name: 'Sector',
        side: side(sector, 0.5),
        text: `${sectorOf(symbol)} ${sector >= 0 ? 'rose' : 'fell'} ${Math.abs(sector).toFixed(1)}% in 20 days`,
      },
      {
        name: 'Year range',
        side: room < 10 ? 1 : room > 25 ? -1 : 0,
        text: `${room.toFixed(0)}% from its ${dir > 0 ? 'highest' : 'lowest'} price of the year`,
      },
    ];
  }

  /** How many shares fit: the loss at the stop with all charges stays inside the limit, and the money used stays inside a part of the capital. */
  private size(price: number, stop: number, x1: number, x2: number, riskPct: number, partPct: number) {
    const r = this.h.rules();
    const qty = sharesFor((r.capital * riskPct) / 100, (r.capital * partPct) / 100, r.brokerage, price, price - stop, true);
    if (!qty) return { qty: 0, loss: 0, gain: 0, money: 0 };
    const o: Order = {
      symbol: '',
      label: '',
      kind: 'STOCK',
      dir: 1,
      isIndex: false,
      lot: 1,
      qty,
      entry: price,
      under: price,
      stop,
      target: x2,
      x1,
      overnight: true,
    };
    return { qty, loss: r2(lossOf(o, r.brokerage)), gain: r2(gainOf(o, r.brokerage)), money: r2(qty * price) };
  }
  /** The same size for a paper trade, with the price of this moment and the money that is still free. */
  fits(price: number, stop: number, used: number) {
    const r = this.h.rules();
    const free = Math.min(r.capital - used, (r.capital * SWING_PART) / 100);
    return sharesFor((r.capital * r.riskPct) / 100, free, r.brokerage, price, price - stop, true);
  }
  /** A new call that can be traded, or null when it is not on the page any more. */
  pick(id: string) {
    const x = this.found.find((q) => q.id === id && q.status === 'New' && q.day === this.day && this.listed(q, true));
    const st = x && this.h.shares().find((s) => s.symbol === x.symbol);
    return x && st ? { x, st, lost: this.verdict(x.rule, x.dir) === 'loses' } : null;
  }

  private headline(st: string): News | null {
    const share = this.h.shares().find((x) => x.symbol === st);
    return (share && this.news.get(share.key)?.find((n) => n.tone !== 'neutral')) ?? null;
  }

  /** `practice` also shows the rule that came closest to break-even. `trades` are the person's own swing paper trades. */
  swing(practice = false, trades: (Trade & { pnl: number })[] = []) {
    void this.wake();
    const m = this.nifty;
    const now = this.h.now();
    const base = { ...this.progress(), proof: this.proofView(), record: this.record('swing') };
    if (!m || this.loaded < 0) return { ...base, ready: false as const };
    const names = new Map(this.h.shares().map((s) => [s.symbol, s]));
    const next = this.h.nextDay(this.day);
    const i = m.n - 1;
    const c = m.b.c[i];
    // After the session its calls are over, and new ones need the closing prices of every share
    const over = dayOf(now) > next || (dayOf(now) === next && minuteOf(now) >= CLOSE);
    const taken = new Set(trades.map((t) => t.setupId));
    const market = c > m.sma50[i] && m.sma50[i] > m.sma200[i] ? 'up' : c < m.sma50[i] && m.sma50[i] < m.sma200[i] ? 'down' : 'sideways';
    const card = (x: Swing) => {
      const s = this.days.get(x.symbol)!;
      const st = names.get(x.symbol);
      const q = this.h.quote(x.symbol);
      const newest = this.newest(x.symbol, s);
      const ltp = newest.ltp;
      const facts = this.facts(s, x.dir, x.symbol);
      const live = this.h.open() && dayOf(now) === next;
      const step =
        x.status === 'Open'
          ? x.half
            ? 'Exit 1'
            : 'Running'
          : x.exitDay
            ? x.status
            : !live
              ? over
                ? 'Missed'
                : 'Next open'
              : enterStep(x, q);
      const from = x.entry || x.close;
      const fit = x.dir > 0 ? this.size(step === 'Enter now' ? ltp : x.hi, x.stop, x.x1, x.x2, this.h.rules().riskPct, SWING_PART) : null;
      return {
        id: x.id,
        symbol: x.symbol,
        name: st?.name ?? x.symbol,
        sector: sectorOf(x.symbol),
        rule: x.rule,
        label: RULE_NAME[x.rule],
        dir: x.dir,
        day: isoDay(x.day),
        lo: onTick(x.lo, 1),
        hi: onTick(x.hi, -1),
        stop: onTick(x.half ? x.entry : x.stop),
        x1: onTick(x.x1),
        x2: onTick(x.x2),
        entry: x.entry ? r2(x.entry) : null,
        since: x.entryDay ? isoDay(x.entryDay) : null,
        until: PLAN[x.rule].days,
        ...newest,
        now: r2(x.dir * (ltp / from - 1) * 100),
        pct: x.netPct === null ? null : r2(x.netPct),
        step,
        taken: taken.has(x.id),
        verdict: this.verdict(x.rule, x.dir),
        risk: r2((Math.abs(x.close - x.stop) / x.close) * 100),
        facts,
        rating: ratingOf(facts),
        fit,
        lot: x.dir < 0 && st ? { size: st.lot, loss: r2(st.lot * Math.abs(x.lo - x.stop)) } : null,
        news: this.headline(x.symbol),
      };
    };
    const shown = this.found.filter((x) => this.listed(x, practice));
    const isNew = shown.filter((x) => x.status === 'New' && x.day === this.day);
    const lost = (v: string) => (v === 'loses' ? 1 : 0);
    const fresh = isNew.map(card).sort((a, b) => lost(a.verdict) - lost(b.verdict) || b.rating - a.rating);
    // The same share can fit two rules. It is shown once, with the better verdict first
    const once = fresh.filter((x, k) => fresh.findIndex((y) => y.symbol === x.symbol && y.dir === x.dir) === k);
    const ten = (d: number) => once.filter((x) => x.dir === d).slice(0, 10);
    const buys = ten(1);
    const sells = ten(-1);
    for (const x of isNew) if ([...buys, ...sells].some((y) => y.id === x.id)) this.logSwing(x);
    const own = trades.filter((t) => t.status === 'Open').map((t) => this.holding(t, names.get(t.symbol)));
    const seen = new Set([...once, ...own, ...shown.filter((x) => x.status === 'Open')].map((x) => x.symbol));
    const ends = shown.filter((x) => x.exitDay);
    return {
      ...base,
      ready: true as const,
      day: isoDay(this.day),
      next: isoDay(next),
      over,
      market,
      open: this.h.open(),
      practice,
      own,
      watch: this.coming(practice, seen),
      missed: shown.filter((x) => x.status === 'Skipped').map((x) => ({ symbol: x.symbol, dir: x.dir })),
      result: {
        n: ends.length,
        won: ends.filter((x) => x.netPct! > 0).length,
        avg: ends.length ? r2(ends.reduce((a, x) => a + x.netPct!, 0) / ends.length) : 0,
      },
      buys,
      sells,
      running: shown
        .filter((x) => x.status === 'Open')
        .map(card)
        .sort((a, b) => (a.since! < b.since! ? 1 : -1))
        .slice(0, 40),
      ended: ends
        .map(card)
        .sort((a, b) => (a.day < b.day ? 1 : -1))
        .slice(0, 30),
    };
  }
  /** One of the person's own swing paper trades, with the same facts as a call. */
  private holding(t: Trade & { pnl: number }, st?: Stock) {
    const s = this.days.get(t.symbol);
    const facts = s ? this.facts(s, t.dir, t.symbol) : [];
    const from = t.swing!.from;
    const ltp = this.h.quote(t.symbol)?.ltp || t.swing!.last;
    const rule = RULES.find((r) => t.setupId.startsWith(`${t.symbol}-${r}-`)) ?? 'leader';
    return {
      id: t.id,
      symbol: t.symbol,
      name: st?.name ?? t.symbol,
      label: RULE_NAME[rule],
      verdict: this.verdict(rule, t.dir),
      dir: t.dir,
      kind: t.kind,
      qty: t.qty,
      entry: r2(from),
      stop: onTick(t.stop),
      x1: onTick(t.x1!),
      x2: onTick(t.target),
      ltp: r2(ltp),
      now: r2(t.dir * (ltp / from - 1) * 100),
      pnl: t.pnl,
      half: !!t.moved,
      since: iso(t.opened),
      until: isoDay(t.swing!.until),
      facts,
      rating: ratingOf(facts),
      news: this.headline(t.symbol),
    };
  }
  /** Shares that are near a signal of the rules on the page, without those that are on it already. */
  private coming(practice: boolean, seen: Set<string>) {
    const month = (s: Daily) => r2((s.b.c[s.n - 1] / s.b.c[Math.max(0, s.n - 22)] - 1) * 100);
    const fit = comingUp(this.list, this.nifty!, this.day).filter(
      (x) => !seen.has(x.symbol) && (this.verdict(x.rule, x.dir) !== 'loses' || (practice && SWING_PRACTICE.includes(x.rule))),
    );
    const near = (x: { rule: Rule; at: number }) => (x.rule === 'leader' ? x.at : x.at + 100);
    return fit
      .sort((a, b) => near(a) - near(b))
      .filter((x, k, all) => all.findIndex((y) => y.symbol === x.symbol) === k)
      .slice(0, 10)
      .map((x) => {
        const s = this.days.get(x.symbol)!;
        return { ...x, close: r2(s.b.c[s.n - 1]), month: month(s) };
      });
  }
  private progress() {
    return { busy: this.busy, done: this.done, total: this.total, error: this.error, token: !!this.h.feed.token };
  }

  // ---------- Testing the rules
  proofView() {
    const p = this.proof;
    return {
      own: !!this.own,
      testing: this.testing,
      error: this.testError,
      cost: COST,
      proof: p,
      verdicts: p ? Object.fromEntries(Object.entries(p.rules).map(([k, v]) => [k, verdictOfRule(v)])) : {},
    };
  }
  /** About ten years of daily prices of every F&O share, read and tested in this browser. */
  async test() {
    if (this.testing) return;
    const n = this.h.nifty();
    const shares = this.h.shares();
    if (!n || !shares.length) throw new UserError('Prices are still loading.');
    this.testing = 'Reading ten years of prices';
    this.testError = null;
    try {
      const to = dayOf(this.h.now()) - 1;
      const nifty = new Daily(toDaily(await this.h.feed.dailyRows(n.key, to - YEARS, to, 0.5)));
      const list: { symbol: string; s: Daily }[] = [];
      let done = 0;
      await pool(shares, 4, async (st) => {
        const b = toDaily(await this.h.feed.dailyRows(st.key, to - YEARS, to, 0.5));
        if (b.t.length > 320) list.push({ symbol: st.symbol, s: new Daily(b) });
        this.testing = `Reading ten years of prices, ${++done} of ${shares.length} shares${this.h.feed.gate.left < 160 ? '. Waiting for Upstox’s request limit, this can take up to 30 minutes' : ''}`;
        await sleep(0);
      });
      this.testing = 'Testing the rules';
      await sleep(50);
      list.sort((a, b) => (a.symbol < b.symbol ? -1 : 1));
      this.own = runSwing(list, nifty, iso(this.h.now()));
      await save('swing1', this.own);
      if (this.nifty) this.compute();
    } catch (e) {
      this.testError = e instanceof UserError ? e.message : 'The test stopped with an unexpected error.';
      if (!(e instanceof UserError)) console.error(e);
    } finally {
      this.testing = null;
    }
  }
  async builtIn() {
    this.own = null;
    await save('swing1', null);
    if (this.nifty) this.compute();
  }

  // ---------- Company data and news, with the token
  /** Company data is read slowly in the background, so the live prices never wait for it. */
  private async loadCompanies() {
    if (this.coBusy || !this.h.feed.token) return;
    this.coBusy = true;
    const f = this.h.feed;
    try {
      await this.loadNews();
      const now = Date.now();
      const list = this.h.shares();
      for (const st of list)
        if (!this.companies.has(st.symbol)) {
          const c = await load<Company>('co1:' + st.key);
          if (c) this.companies.set(st.symbol, c);
        }
      const due = list
        .filter((st) => now - (this.companies.get(st.symbol)?.at ?? 0) > WEEK)
        .sort((a, b) => (this.companies.get(a.symbol)?.at ?? 0) - (this.companies.get(b.symbol)?.at ?? 0));
      let misses = 0;
      await pool(due, 2, async (st) => {
        if (misses > 6 || !f.token) return;
        while (f.gate.left < (this.h.open() ? 700 : 260)) await sleep(3000);
        const isin = st.key.split('|')[1];
        const ask = (part: string) =>
          f.company(isin, part).then(
            (v) => ({ v }),
            (e: unknown) => ({ e }),
          );
        const [year, quarter, ratios, balance, cash, owners, actions] = await Promise.all(
          [
            'income-statement?fs=true',
            'income-statement?time_period=quarterly',
            'key-ratios',
            'balance-sheet',
            'cash-flow',
            'share-holdings',
            'corporate-actions',
          ].map(ask),
        );
        const got = [year, quarter, ratios, balance, cash, owners, actions];
        const wrong = got.find((x) => 'e' in x && x.e instanceof TokenError);
        if (wrong) throw (wrong as { e: TokenError }).e;
        if (got.every((x) => 'e' in x)) {
          misses++;
          const e = (got[0] as { e: unknown }).e;
          this.coText = e instanceof UserError ? e.message : 'Company data could not be read.';
          return;
        }
        misses = 0;
        this.coOk = true;
        this.coText = null;
        const v = (x: object) => ('v' in x ? (x as { v: unknown }).v : undefined);
        const c = readCompany(
          {
            year: v(year),
            quarter: v(quarter),
            ratios: v(ratios),
            balance: v(balance),
            cash: v(cash),
            owners: v(owners),
            actions: v(actions),
          },
          Date.now(),
        );
        this.companies.set(st.symbol, c);
        await save('co1:' + st.key, c);
      });
    } catch (e) {
      this.coText = e instanceof UserError ? e.message : 'Company data could not be read.';
      if (!(e instanceof UserError)) console.error(e);
    } finally {
      await sleep(5000);
      this.coBusy = false;
    }
  }
  /** Headlines of the last seven days, at most once in 30 minutes. */
  async loadNews() {
    if (!this.h.feed.token || Date.now() - this.newsAt < 30 * 60000) return;
    this.newsAt = Date.now();
    const keys = this.h.shares().map((s) => s.key);
    for (let i = 0; i < keys.length; i += 30) {
      try {
        const part = keys.slice(i, i + 30);
        const got = readNews(await this.h.feed.news(part));
        for (const k of part) this.news.set(k, got.get(k) ?? []);
      } catch (e) {
        if (e instanceof TokenError) throw e;
        this.newsAt = Date.now() - 25 * 60000; // tried again in five minutes
        return;
      }
    }
  }
  newsOf(key: string) {
    return this.news.get(key) ?? null;
  }

  /** The newest price that was read, with its age. Before the first one of the day: the last close, with its day. */
  private newest(symbol: string, s: Daily) {
    const q = this.h.quote(symbol);
    return q
      ? { ltp: r2(q.ltp), seen: q.seen, close: null }
      : { ltp: r2(s.b.c[s.n - 1]), seen: null, close: isoDay(dayOf(s.b.t[s.n - 1])) };
  }

  private side(symbol: string): PriceSide | null {
    const s = this.days.get(symbol);
    const m = this.nifty;
    if (!s || !m || s.n < 200) return null;
    const i = s.n - 1;
    const back = (x: Daily, n: number) => x.b.c[Math.max(0, x.n - 1 - n)];
    return {
      ltp: this.h.quote(symbol)?.ltp || s.b.c[i],
      sma50: s.sma50[i],
      sma200: s.sma200[i],
      high52: Math.max(...s.b.h.slice(Math.max(0, i - 249))),
      low52: Math.min(...s.b.l.slice(Math.max(0, i - 249))),
      own6: (s.b.c[i] / back(s, 126) - 1) * 100,
      nifty6: (m.b.c[m.n - 1] / back(m, 126) - 1) * 100,
      atr: s.atr[i],
    };
  }
  /** Close of the last finished week. */
  private weekClose(symbol: string) {
    const s = this.days.get(symbol)!;
    for (let i = s.n - 1; i > 0; i--) {
      const d = dayOf(s.b.t[i]);
      if (weekOf(i + 1 < s.n ? dayOf(s.b.t[i + 1]) : this.h.nextDay(d)) !== weekOf(d)) return s.b.c[i];
    }
    return s.b.c[s.n - 1];
  }
  private judged(st: Stock): { v: Verdict; p: PriceSide } | null {
    const p = this.side(st.symbol);
    return p
      ? { p, v: judge(this.companies.get(st.symbol) ?? null, p, this.newsOf(st.key), bankLike(st.symbol) ? 'bank' : 'normal') }
      : null;
  }

  long() {
    void this.wake();
    if (this.h.feed.token) void this.loadCompanies();
    const base = {
      ...this.progress(),
      have: this.companies.size,
      of: this.h.shares().length,
      reading: this.coBusy,
      problem: this.coOk ? null : this.coText,
      record: this.record('long'),
      proof: this.proofView(),
    };
    if (!this.nifty || this.loaded < 0) return { ...base, ready: false as const };
    const rows = this.h.shares().flatMap((st) => {
      const j = this.judged(st);
      if (!j) return [];
      const { v, p } = j;
      const id = 'long:' + st.symbol;
      const open = [...this.calls.values()].find((c) => c.id.startsWith(id + ':') && !c.end);
      if (this.h.feed.token && v.call === 'BUY' && v.plan && !open)
        this.log({
          id: `${id}:${isoDay(this.day)}`,
          tab: 'long',
          symbol: st.symbol,
          dir: 1,
          label: 'BUY',
          price: p.ltp,
          stop: v.plan.stop,
          x1: v.plan.x1,
          x2: v.plan.x2,
        });
      if (open) this.watch(open, st, v, p);
      const s = this.days.get(st.symbol)!;
      const fit = v.plan ? this.size((v.plan.lo + v.plan.hi) / 2, v.plan.stop, v.plan.x1, v.plan.x2, 1, 10) : null;
      return [
        {
          symbol: st.symbol,
          name: st.name,
          sector: sectorOf(st.symbol),
          call: v.call,
          score: v.score,
          ...this.newest(st.symbol, s),
          chg6: r2(p.own6),
          turn: Math.round((s.vol20[s.n - 1] * s.b.c[s.n - 1]) / 1e7),
          parts: v.parts.map((x) => ({ name: x.name, got: r2(x.got), of: x.of })),
          blocks: v.blocks,
          fit,
          plan: v.plan && {
            ...steps(v.plan),
            how: v.plan.how,
            inside: p.ltp >= v.plan.lo && p.ltp <= v.plan.hi,
          },
        },
      ];
    });
    const mine = this.mine.map((o) => {
      const st = this.h.shares().find((x) => x.symbol === o.symbol);
      const j = st && this.judged(st);
      const k = j
        ? keep(j.v, j.p, o.price, this.weekClose(o.symbol))
        : { call: 'NO DATA' as const, why: 'Only the large F&O shares can be judged' };
      const ltp = j?.p.ltp ?? 0;
      return { ...o, ltp: r2(ltp), pct: ltp ? r2((ltp / o.price - 1) * 100) : 0, gain: ltp ? r2((ltp - o.price) * o.qty) : 0, ...k };
    });
    return {
      ...base,
      ready: true as const,
      day: isoDay(this.day),
      next: isoDay(this.h.nextDay(this.day)),
      rows: rows.sort((a, b) => b.score - a.score),
      mine,
    };
  }
  /** Follows an open long-term call. */
  private watch(c: CallRecord, st: Stock, v: Verdict, p: PriceSide) {
    const pct = (px: number) => (px / c.price - 1) * 100 - COST.buy;
    const s = this.days.get(st.symbol)!;
    const from = lower(s.b.t, dayOf(c.at) * DAY + 1);
    for (let i = from; i < s.n; i++) if (s.b.h[i] >= c.x2) return this.close(c, s.b.t[i], 'Exit 2', pct(c.x2));
    if (from < s.n && this.weekClose(st.symbol) < c.stop) return this.finish(c, 'Stop', pct(p.ltp), 'Weekly close below the stop loss');
    if (v.call !== 'NO DATA' && v.score < HOLD_FROM && from < s.n)
      this.finish(c, 'Call changed', pct(p.ltp), `Now only ${v.score} of 100 points`);
  }
  private finish(c: CallRecord, how: string, pct: number, why: string) {
    this.close(c, this.h.now(), how, pct);
    this.h.tell(`${c.symbol}: the long-term call ended`, why + '.', c.symbol);
  }

  /** Everything about one share for the Long term page. */
  share(symbol: string) {
    const st = this.h.shares().find((x) => x.symbol === symbol);
    const j = st && this.judged(st);
    if (!st || !j) throw new UserError('This share has no long-term view. Only the large F&O shares are judged.');
    const c = this.companies.get(symbol) ?? null;
    const s = this.days.get(symbol)!;
    const from = Math.max(0, s.n - 500);
    return {
      symbol,
      name: st.name,
      sector: sectorOf(symbol),
      ltp: r2(j.p.ltp),
      verdict: { ...j.v, plan: j.v.plan && { ...j.v.plan, ...steps(j.v.plan) }, parts: j.v.parts.map((x) => ({ ...x, got: r2(x.got) })) },
      read: c && iso(c.at + 330 * 60000),
      sales: c?.sales ?? [],
      profit: c?.profit ?? [],
      qSales: c?.qSales ?? [],
      qProfit: c?.qProfit ?? [],
      eps: c?.eps ?? [],
      owners: c?.owners ?? {},
      actions: c?.actions ?? [],
      ratios: c?.ratios ?? {},
      news: (this.newsOf(st.key) ?? []).slice(0, 12).map((x) => ({ ...x, at: iso(x.at) })),
      price: [...s.b.c.slice(from)].filter((_, i) => i % 5 === 0).map(r2),
    };
  }

  // ---------- Shares the person owns
  async addOwn(symbol: string, qty: number, price: number) {
    const s = symbol.trim().toUpperCase();
    if (!this.h.shares().some((x) => x.symbol === s))
      throw new UserError('Choose a share from the list. Only the large F&O shares can be judged.');
    if (!(qty > 0) || !(price > 0)) throw new UserError('Type how many shares you own and what you paid for one.');
    this.mine = [...this.mine.filter((x) => x.symbol !== s), { id: s, symbol: s, qty: Math.floor(qty), price }];
    await save('own1', this.mine);
  }
  async dropOwn(id: string) {
    this.mine = this.mine.filter((x) => x.id !== id);
    await save('own1', this.mine);
  }
  private reach: { company: number; news: number } | null = null;
  private asked = false;
  /** For Data Health. Without a token it only finds out whether this browser would be allowed to ask. */
  companyState() {
    const st = this.h.shares()[0];
    if (!this.asked && st) {
      this.asked = true;
      void Promise.all([
        this.h.feed.reach(`/v2/fundamentals/${st.key.split('|')[1]}/key-ratios`),
        this.h.feed.reach(`/v2/news?category=instrument_keys&instrument_keys=${encodeURIComponent(st.key)}`),
      ]).then(([company, news]) => (this.reach = { company, news }));
    }
    return {
      reach: this.reach,
      have: this.companies.size,
      of: this.h.shares().length,
      reading: this.coBusy,
      ok: this.coOk,
      text: this.coText,
      newsAt: this.newsAt ? iso(this.newsAt + 330 * 60000) : null,
    };
  }
}

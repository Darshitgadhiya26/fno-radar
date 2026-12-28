import { BAR, Bars, CLOSE, DAY, DEFAULTS, FO_CLOSE, MIN, OPEN, Rules, SQUARE_OFF, Stock, UserError, barStart, dayOf, emptyBars, iso, isoDay, join, lotOf, lower, minuteOf, pool, r2, slice, sleep, validate } from './core';
import { Feed, Stream, Tick, TokenError, damaged, lastDay } from './feed';
import { ENTRY_AGE, EXIT_AGE, Fresh, SETTLE, Seen, ago, gaps, tooMany, tradedBy } from './health';
import { Depth, Diary, LogLine, Sort, confirms, fromFuture, hold, leap, outside, qualityOf, speed, spreadOf, tokenEnds } from './quality';
import { LIQUID } from './liquid';
import { breadth, habits, positions, rotation, unwrap } from './insight';
import { impliedVol, maxPain, value, yearsTo } from './options';
import { BAKED, Proof, line, range, runProof, verdictOf } from './proof';
import { Check, Order } from './risk';
import { sectorOf } from './sectors';
import { KINDS, Kind, NAMES, Series, Setup, find, leaders, parts, reasons, scoreOf } from './signals';
import { load, save, storage } from './store';
import { Trade, TradeBook, TradeLeg, stockQty } from './trades';
import { bill, slippage } from './charges';
import { Desk, RULE_NAME } from './desk';
import { detail, ended, paceOf } from './paper';
import { PLAN } from './swing';
import { PlanProof, Step, exitsOf, factsOf, outcome, planVerdict, provePlan, ratingOf, stepOf, NEAR, PRACTICE, onTick } from './today';
import { TODAY_PROOF } from './today-proof';

interface Slot { st: Stock; hist: Bars | null; today: Bars; at: number; s: Series | null; score: number; setups: Setup[]; ltp: number; /** When the last trade happened, and the newest time the exchange itself gave for one. */ ltpAt: number; exact: number; /** When this site last got an answer with a price, whatever the price was. */ read: number; prev: number; vol: number; busy: boolean; bad: number; /** When reading it failed last. `at` stays the time of the last good read. */ failed?: number; /** Looked for the candles that this browser kept of it. */ tried?: boolean; /** The price comes from a one-minute candle, not from a trade that was sent at once. */ byMinute?: boolean; /** A strange price that waits for a second one, the best buyer and seller, and the limits of NSE for today. */ odd?: { ltp: number; at: number } | null; book?: Depth | null; band?: [number, number] | null }
/** Today's candles of one stock as they were read last, kept for a reload. */
interface Kept { day: number; at: number; bars: Bars; ltp: number; ltpAt: number; read: number }
interface Record_ { id: string; time: number; kind: Kind; netR: number }
export interface Alert { id: string; symbol: string; above: boolean; price: number; done: string | null }
/** `at` is when it was read, `t` when it last traded in Indian time. `today` is false when that was in an earlier session. */
interface Leg { ltp: number; vol: number; oi: number; prevOi: number; at: number; t: number; today: boolean; byMinute?: boolean; odd?: { ltp: number; at: number } | null; book?: Depth | null }
const EXTRA: [string, string, string][] = [['SENSEX', 'Sensex', 'BSE_INDEX|SENSEX'], ['VIX', 'India VIX', 'NSE_INDEX|India VIX']];

/** Requests in 30 minutes for stocks outside F&O, first loads of the day included. */
const OTHERS = 460;
const recent = (a: number[]) => { const n = Date.now(); while (a.length && n - a[0] >= 30 * MIN) a.shift(); return a.length; };
const each = <T>(f: (k: Kind) => T) => Object.fromEntries(KINDS.map((k) => [k, f(k)])) as Record<Kind, T>;
/** From the best state of a price to the worst. */
const ORDER: Fresh[] = ['live', 'closed', 'delayed', 'old', 'off', 'bad', 'none'];
const dateText = (day: number, more: Intl.DateTimeFormatOptions = {}) => new Date(day * DAY).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC', ...more });

export class Scanner {
  rules: Rules = DEFAULTS; feed = new Feed(''); hidden = false; events: { title: string; text: string; symbol: string; to?: 'paper' }[] = [];
  private slots = new Map<string, Slot>(); private all: Stock[] = []; private contracts: Record<string, [number, string | null, string | null][]> = {}; private closed: Record<string, string> = {};
  private phase: 'loading' | 'ready' | 'error' = 'loading'; private text = 'Loading the NSE stock list'; private warning: string | null = null; private tokenBad: string | null = null; private kick = false; private ticks = false; private stopStream: Stream | null = null;
  private book = new TradeBook(); private legs = new Map<string, Leg | null>(); private legBusy = new Set<string>(); private watch = new Set<string>(); private alerts: Alert[] = []; private told = new Set<string>();
  private own: Proof | null = null; private testing: string | null = null; private testError: string | null = null; private record = new Map<string, Record_>(); private day = 0; private started = 0;

  async start() {
    this.rules = { ...DEFAULTS, ...(await load<Rules>('rules2')) }; this.feed.token = this.rules.token; await this.book.load(); await this.book.loadLock(); this.started = Date.now();
    this.watch = new Set((await load<string[]>('watch')) ?? []); this.alerts = (await load<Alert[]>('alerts')) ?? []; this.own = (await load<Proof>('proof2')) ?? null; this.plan = (await load<PlanProof>('plan1')) ?? null; this.diary.lines = (await load<LogLine[]>('log1')) ?? []; this.feed.note = (k, t) => this.diary.add(k, t, this.feed.now); this.feed.back = () => this.reload(); void this.checkPrivate(); void this.desk.start(); for (const r of (await load<Record_[]>('record3')) ?? []) this.record.set(r.id, r);
    this.feed.gate.resume((await load<[number, number][]>('spent')) ?? []); setInterval(() => { if (!this.paused) void save('spent', this.feed.gate.used()); }, 3000); addEventListener('online', () => this.wake?.()); this.claim();
    for (let fails = 0; ; ) {
      if (this.paused) { this.phase = 'error'; this.trouble = 'tab'; this.text = 'FNO Radar is open in another tab. Only one tab reads prices at a time, so the request limit is not used up twice.'; await this.nap(864e5); continue; }
      try { this.trouble = this.feed.trouble = null; await this.session(() => (fails = 0)); }
      catch (e) { if (!(e instanceof UserError)) console.error(e); this.phase = 'error'; this.trouble = this.feed.trouble; this.text = e instanceof UserError ? e.message : 'The scanner stopped. Reload the page.'; await this.nap((this.trouble === 'refused' ? 60000 : 10000) * Math.min(++fails, 3)); }
    }
  }
  private trouble: 'offline' | 'refused' | 'unreachable' | 'tab' | null = null; private paused = false; private wake: (() => void) | null = null; private retryAt = 0;
  private nap(ms: number) { this.retryAt = Date.now() + ms; return new Promise<void>((ok) => { const done = () => { clearTimeout(t); this.wake = null; ok(); }, t = setTimeout(done, ms); this.wake = done; }); }
  /** The newest tab reads the prices. The tab that had them before stops and says so. */
  private claim() { this.paused = false; if (navigator.locks) navigator.locks.request('fno-radar', { steal: true }, () => new Promise<void>(() => {})).catch(() => { this.paused = true; this.wake?.(); }); }
  async retry() { if (this.paused) { this.claim(); this.feed.gate.resume((await load<[number, number][]>('spent')) ?? []); } this.wake?.(); }

  /** Runs one trading day, then returns so the next one starts clean. */
  private async session(ready: () => void) {
    const now = this.feed.now; this.day = dayOf(now); this.phase = 'loading'; this.text = 'Loading the NSE stock list';
    const [lists, closed] = await Promise.all([this.feed.lists(), this.feed.holidays()]); this.all = lists.stocks; this.contracts = lists.contracts; this.closed = closed; this.slots.clear(); this.legs.clear(); this.told.clear(); this.lead = []; this.late = this.twice = 0; void this.checkClock();
    const by = new Map(this.all.map((s) => [s.symbol, s])), add = (st?: Stock) => { if (st && !this.slots.has(st.symbol)) this.slots.set(st.symbol, { st, hist: null, today: emptyBars(), at: 0, s: null, score: 0, setups: [], ltp: 0, ltpAt: 0, exact: 0, read: 0, prev: 0, vol: 0, busy: false, bad: 0 }); };
    this.all.filter((s) => s.isIndex).forEach(add); for (const [symbol, name, key] of EXTRA) add({ symbol, name, key, futKey: null, lot: 1, isIndex: true, expiries: [] });
    this.watch.forEach((w) => add(by.get(w))); this.book.open.forEach((t) => add(by.get(t.symbol))); this.all.filter((s) => s.futKey).forEach(add); LIQUID.forEach((w) => add(by.get(w)));
    this.text = 'Reading the Nifty'; const n = this.slots.get('NIFTY')!; await this.refresh(n, 0); if (!n.s) throw new UserError('Nifty prices did not load. Check your internet and reload the page.');
    this.phase = 'ready'; this.text = ''; ready(); if (this.book.open.length) void this.catchUp();
    let alive = true; const same = () => alive && !this.paused && dayOf(this.feed.now) === this.day;
    const worker = async (_: unknown, n: number) => { while (same()) { const j = this.next(); if (j) { j.busy = true; if (!j.hist && !j.tried) { j.tried = true; await this.recall(j); j.busy = false; continue; } const f = !!j.st.futKey || j.st.isIndex; if (!f || !j.hist) for (let i = j.hist ? 1 : 0; i < 2; i++) (f ? this.spentLoad : this.spentOther).push(Date.now()); try { await this.refresh(j, this.onPage(j) ? 0.4 : 1); this.warning = null; } catch (e) { j.bad++; j.failed = this.feed.now; if (e instanceof UserError) this.warning = e.message; else console.error(e); j.busy = false; if (n && this.down) await sleep(12000); } j.busy = false; } else await sleep(250); } };
    this.useToken(); void save('lists2', null); try { await Promise.all([...Array.from({ length: 10 }, worker), this.clock(same), this.bulk(same)]); } finally { alive = false; this.stopStream?.(); this.stopStream = null; this.ticks = false; }
  }

  private catchUp() { return this.book.catchUp({ now: this.feed.now, history: (k, a, b) => this.feed.history(k, a, b, 0), today: (k) => this.feed.today(k, 0) }); }
  get marketDay() { const w = new Date(this.feed.now).getUTCDay(); return w > 0 && w < 6 && !this.closed[isoDay(dayOf(this.feed.now))]; }
  /** When trading starts next, or when it ends if it is running. */
  private get nextOpen() { const now = this.feed.now; if (this.open) return iso(dayOf(now) * DAY + CLOSE * MIN); for (let d = dayOf(now) + (minuteOf(now) >= OPEN ? 1 : 0); ; d++) { const w = new Date(d * DAY).getUTCDay(); if (w > 0 && w < 6 && !this.closed[isoDay(d)]) return iso(d * DAY + OPEN * MIN); } }
  get open() { const m = minuteOf(this.feed.now); return this.marketDay && m >= OPEN && m < CLOSE; }
  /** Futures and options run until 15:40. */
  get foOpen() { const m = minuteOf(this.feed.now); return this.marketDay && m >= OPEN && m < FO_CLOSE; }

  /** What to load next: the Nifty first, then whatever is most likely to move, then the rest. */
  private next(): Slot | null {
    const now = this.feed.now, m = minuteOf(now), nifty = this.slots.get('NIFTY')!;
    // A candle is complete half a minute after its end. After 15:30 one last read is enough.
    const due = !this.marketDay || m < OPEN ? 0 : Math.min(barStart(now - SETTLE), this.day * DAY + CLOSE * MIN) + SETTLE, stale = (x: Slot) => x.hist !== null && minuteOf(due) > OPEN && x.at < due - (this.pace(x, m) - 5) * MIN, room = !this.marketDay || m < OPEN - 45 || m >= CLOSE + 10 || (this.othersUsed < OTHERS && !(m >= 590 && m < 621)); // 9:50 to 10:20 is kept clear, so the morning leaders are found on time
    if (nifty.busy) return null; if (stale(nifty) && !(nifty.bad && now - (nifty.failed ?? 0) < 20000)) return nifty;
    let best: Slot | null = null, top = -Infinity;
    for (const x of this.slots.values()) {
      if (x.busy || (x.bad > 0 && now - (x.failed ?? 0) < (x.bad > 3 ? 10 * MIN : 20000))) continue; const f = x.st.futKey || x.st.isIndex || this.watch.has(x.st.symbol); let p: number;
      // What this browser kept comes first. It costs no request, so nothing that waits for the request limit may stand in its way
      if (!x.hist && !x.tried) { p = 20000 + (this.onPage(x) ? 2 : f ? 1 : 0); if (p > top) { top = p; best = x; } continue; }
      if (!f && !room) continue; if (!x.hist) { p = this.onPage(x) ? 6000 : f ? 5000 : 1000; }
      else if (stale(x)) { const h = this.heat(x); p = (h > 60 || (f && m >= 615 && m < 620) ? 9000 : f ? 4000 : 500) + h + (now - x.at) / MIN; }
      else continue;
      if (p > top) { top = p; best = x; }
    }
    return best;
  }
  /**
   * Upstox allows 2000 requests per 30 minutes. F&O stocks and indices take about 1020 of them: the 110 hottest are read every 5 minutes, the
   * rest every 10. 150 follow the most important prices, or 240 while a page
   * with buy and sell calls is open, and 240 stay free for the person and for open paper trades. The other stocks share what is left, and wait when
   * the open trades need more than that.
   */
  private get othersUsed() { return recent(this.spentLoad) + recent(this.spentOther) + Math.max(0, recent(this.spentTrades) - 200) + Math.max(0, recent(this.spentPeek) + recent(this.spentNifty) - 150); }
  /** Stocks outside F&O that wait for the request limit, and in how many minutes there is room again. */
  private get waits() {
    const n = [...this.slots.values()].filter((x) => !x.hist && !x.st.futKey && !x.st.isIndex && !this.watch.has(x.st.symbol)).length, over = this.othersUsed - OTHERS; if (!n || !this.open || over < 0) return null;
    const at = [...this.spentLoad, ...this.spentOther].sort((a, b) => a - b)[over]; return { n, minutes: at ? Math.max(1, Math.ceil((at + 30 * MIN - Date.now()) / MIN)) : null };
  }
  private spentNifty: number[] = []; private spentLoad: number[] = []; private spentOther: number[] = []; private spentPeek: number[] = []; private spentTrades: number[] = []; private hot = new Set<string>(); private hotAt = 0;
  private pace(x: Slot, m: number) {
    if (m >= CLOSE || (m >= 615 && m < 620) || x.st.isIndex || this.watch.has(x.st.symbol) || this.heat(x) === 100) return 5; if (!x.st.futKey) return 20;
    if (Date.now() - this.hotAt > 10000) {
      this.hotAt = Date.now(); const f = [...this.slots.values()].filter((y) => y.st.futKey && y.s), rest = f.filter((y) => this.heat(y) < 100);
      this.hot = new Set(rest.sort((a, b) => this.heat(b) - this.heat(a)).slice(0, Math.max(0, 110 - (f.length - rest.length))).map((y) => y.st.symbol));
    }
    return this.hot.has(x.st.symbol) ? 5 : 10;
  }
  /** Has a running signal of a type that did not lose in testing. */
  private live(x: Slot) { return this.signals(x).some((u) => u.netR === null && this.verdict(u.kind) !== 'loses'); }
  private heat(x: Slot) {
    if (this.book.open.some((t) => t.symbol === x.st.symbol) || this.live(x)) return 100; if (!x.s) return 0;
    const i = x.s.n - 1; return Math.min(100, Math.abs(x.score) * 0.7 + Math.min(30, x.s.dvol[i] * 8) + (this.watch.has(x.st.symbol) ? 40 : 0));
  }

  private async refresh(x: Slot, pri: number) {
    const now = this.feed.now, day = this.day, [hist, raw] = await Promise.all([x.hist ?? this.feed.history(x.st.key, day - 28, day - 1, pri), minuteOf(now) >= OPEN && this.marketDay ? this.feed.today(x.st.key, pri) : emptyBars()]);
    if (this.day !== day) return; x.hist = hist; x.bad = 0; x.at = now;
    // Signals use closed candles only. A half-finished one would make them appear and vanish.
    const t = slice(raw, lower(raw.t, day * DAY), raw.t.length); x.today = slice(t, 0, lower(t.t, now - SETTLE - BAR + 1)); if (t.t.length) this.price(x, t.c[t.t.length - 1], tradedBy(t.t[t.t.length - 1], 5, now));
    this.compute(x); if (this.marketDay && minuteOf(now) >= OPEN) void save('t1:' + x.st.key, { day, at: x.at, bars: x.today, ltp: x.ltp, ltpAt: x.ltpAt, read: x.read } satisfies Kept);
  }
  /**
   * After a reload: today's candles as this browser read them last, without a request. They keep the time when they were read, so the page shows
   * their real age, no signal comes from old ones, and `next` reads them again when they are due.
   */
  private async recall(x: Slot) {
    const day = this.day; if (!this.marketDay || minuteOf(this.feed.now) < OPEN) return false;
    const k = await load<Kept>('t1:' + x.st.key); if (k?.day !== day || k.at > this.feed.now) return false; const hist = await this.feed.saved(x.st.key, day - 28, day - 1); if (!hist || this.day !== day) return false;
    x.hist = hist; x.bad = 0; x.at = k.at; x.today = k.bars; if (k.ltp > 0 && k.ltpAt > x.ltpAt) { x.ltp = k.ltp; x.ltpAt = k.ltpAt; x.read = k.read; x.byMinute = true; }
    this.compute(x); return true;
  }
  /**
   * `at` is when the trade happened. A candle only gives an upper limit for that. Ticks and quotes carry the exchange's own time (exact),
   * so among them an older trade never replaces a newer one, in whatever order they arrive.
   */
  private price(x: Slot, ltp: number, at: number, exact = false, byMinute = !exact) {
    if (!(ltp > 0) || !(at > 0)) return; const now = this.feed.now; if (exact && fromFuture(at, now, this.feed.skew)) { this.refuse(x.st.symbol, ltp, x.ltp, 'its time lies in the future'); return; } x.read = now;
    if (exact) { if (at < x.exact) { this.late++; return; } if (at === x.exact && ltp === x.ltp) { this.twice++; return; } } else if (at < x.ltpAt) return;
    // The India VIX moves like a share, not like an index
    const next = { ltp, at }, sort: Sort = x.st.isIndex && x.st.symbol !== 'VIX' ? 'index' : 'share', out = outside(ltp, x.band ?? null);
    if (out || (leap({ ltp: x.ltp, at: x.ltpAt }, next, sort) && !(x.odd && confirms(x.odd, next, sort, exact)))) { if (!x.odd) this.refuse(x.st.symbol, ltp, x.ltp, out ? 'NSE does not allow this price today' : 'it is far from the last one'); x.odd = hold(x.odd, next); return; }
    if (x.odd) { if (confirms(x.odd, next, sort, exact)) this.diary.add('price', `${x.st.symbol}: the jump from ${x.ltp.toFixed(2)} to ${ltp.toFixed(2)} was real.`, now); x.odd = null; }
    if (exact) x.exact = at; x.ltp = ltp; x.ltpAt = at; x.byMinute = byMinute;
  }
  /** Prices that were not used today, newest first. The last good price stays. */
  private refused: { symbol: string; ltp: number; last: number; why: string; at: number }[] = []; private refusals = 0;
  private refuse(symbol: string, ltp: number, last: number, why: string) { const at = this.feed.now; this.refusals++; this.refused.unshift({ symbol, ltp, last, why, at }); this.refused.length = Math.min(30, this.refused.length); this.diary.add('price', `${symbol}: a price of ${ltp.toFixed(2)} was not used, because ${why}.`, at); }
  /** The same care for one future or option: a strange price waits until a later trade says the same. */
  private legNext(key: string, l: Leg, exact = false): Leg {
    const had = this.legs.get(key), next = { ltp: l.ltp, at: l.t }, now = { ...l, book: l.book ?? had?.book ?? null }; if (!had?.today || !l.today) return now; if (l.t < had.t) return { ...now, ltp: had.ltp, t: had.t, odd: had.odd };
    if (!leap({ ltp: had.ltp, at: had.t }, next, 'contract') || (had.odd && confirms(had.odd, next, 'contract', exact))) return now; if (!had.odd) this.refuse(this.nameOf(key), l.ltp, had.ltp, 'it is far from the last one'); return { ...had, at: l.at, odd: hold(had.odd, next) };
  }
  /** The option chain does not say when an option last traded. Only a new price or more volume since the last look proves a trade just now. Until then the time stays unknown. */
  private tradedAt(key: string, ltp: number, vol: number) { const had = this.legs.get(key); return !(vol > 0) ? 0 : had?.today && (had.vol !== vol || had.ltp !== ltp) ? this.feed.now : (had?.today ? had.t : 0); }
  private nameOf(key: string) { const t = this.book.open.find((q) => q.key === key || q.legs?.some((g) => g.key === key)); return t ? t.label : 'An option'; }
  readonly diary = new Diary();
  /** Ticks that came too late, and ticks that came twice, today. */
  private late = 0; private twice = 0;

  // ---- Can the prices be trusted? ----
  private fresh(x: Slot): Fresh { return qualityOf({ now: this.feed.now, open: this.open, at: x.ltpAt, ltp: x.ltp, odd: !!x.odd, down: this.down, byMinute: x.byMinute }); }
  private legFresh(l: Leg | null | undefined): Fresh { return qualityOf({ now: this.feed.now, open: this.foOpen, at: l?.today ? l.t : 0, ltp: l?.ltp ?? 0, odd: !!l?.odd, down: this.down, byMinute: l?.byMinute }); }
  /** No answer for half a minute, although the app asked. */
  private get down() { const f = this.feed; return navigator.onLine === false || (!!f.failed && f.failed.at > f.okAt && Date.now() - f.okAt > 30000 && f.link.state !== 'on'); }
  /** With the live connection every trade arrives by itself, so a quiet share is as up to date as the connection. */
  private seen(x: Slot): Seen { return { read: Math.max(x.read, this.ticks && x.read ? this.feed.link.heardAt + 330 * MIN : 0), traded: x.ltpAt, fresh: this.fresh(x), byMinute: x.byMinute }; }
  private holes(x: Slot) { return gaps(this.day, x.at, x.today.t.length); }
  /** Every signal is measured against the Nifty, so without good Nifty prices all of them wait. */
  private get holdAll() { const n = this.slots.get('NIFTY'); return this.open && n?.s && (this.feed.now - n.at > 12 * MIN || tooMany(this.holes(n)) || this.fresh(n) === 'bad') ? 'Nifty prices are old or incomplete, so new signals wait.' : null; }
  /** Why no new signal or paper trade may come from this stock right now, or null. */
  private hold(x: Slot): string | null {
    if (!this.open || !x.s) return null; const now = this.feed.now, g = this.holes(x), all = this.holdAll; if (all) return all;
    const f = this.fresh(x); if (f === 'bad') return `A price of ${x.odd!.ltp.toFixed(2)} came in, far from the last one. It is being checked.`; if (f === 'off') return 'The price service does not answer right now.'; if (tooMany(g)) return `${g.missing} of ${g.want} candles are missing today, so this signal cannot be trusted.`;
    if (now - x.at > (x.st.futKey || x.st.isIndex ? 14 : 24) * MIN) return `Its prices were last read ${ago(now - x.at)} ago.`;
    return f === 'old' || f === 'none' ? (x.ltpAt ? `Its last trade was ${ago(now - x.ltpAt)} ago.` : 'It has not traded today.') : null;
  }
  /** Compares this device's clock with the time the web server gives. Every market time in the site comes from this device. */
  private async checkClock() {
    try { const a = Date.now(), r = await fetch(new URL('../favicon.svg?' + a, self.location.href), { method: 'HEAD', cache: 'no-store' }), d = Date.parse(r.headers.get('date') ?? ''); if (d > 0) this.feed.skew = Math.round((a + Date.now()) / 2 - d); } catch { /* the one-file version has no server to ask */ }
  }
  private get clockWarning() { const s = this.feed.skew; return s !== null && Math.abs(s) > 60000 ? `This device’s clock is ${ago(Math.abs(s))} ${s > 0 ? 'ahead' : 'behind'}. Market times and signals will be wrong. Set the date and time to automatic.` : null; }
  /** The limit of one minute passes by itself. This is about the one of 30 minutes, which many reloads can use up. */
  private get limitWarning() { const w = this.open ? this.feed.gate.delay(1) : 0; return w > 1.5 * MIN ? `The price service allows 2,000 requests in 30 minutes, and most of them are used. Prices of other stocks refresh again in about ${Math.ceil(w / MIN)} minutes. Open paper trades come first.` : null; }
  /** A token lasts a year. Two weeks before its end the app says so. */
  private get tokenWarning() { const e = this.feed.token ? tokenEnds(this.feed.token) : null, left = e === null ? null : Math.floor((e - Date.now()) / DAY); return left !== null && left >= 0 && left < 14 ? `Your Upstox token ends in ${left} day${left === 1 ? '' : 's'}. Make a new Analytics Token and save it in Settings.` : null; }
  /** How much the browser lets this site save. */
  private room: { used: number | null; quota: number | null; kept: boolean | null } = { used: null, quota: null, kept: null };
  private async measure() { try { const e = await navigator.storage.estimate(); this.room = { used: e.usage ?? null, quota: e.quota ?? null, kept: (await navigator.storage.persisted?.()) ?? null }; } catch { /* an old browser does not say */ } }
  /** Tries again to read the stocks that did not load. */
  reload() { for (const x of this.slots.values()) x.bad = 0; }
  health() {
    const now = this.feed.now, xs = [...this.slots.values()], seen = xs.filter((x) => x.s), n = this.slots.get('NIFTY'), f = this.feed, count: Record<Fresh, number> = { live: 0, delayed: 0, old: 0, closed: 0, off: 0, bad: 0, none: 0 }; for (const x of seen) count[this.fresh(x)]++;
    const last = Math.max(0, ...seen.map((x) => x.ltpAt)), here = (t: number) => (t ? iso(t + 330 * MIN) : null);
    return {
      open: this.open, token: !!f.token, ticks: this.ticks, online: navigator.onLine !== false, okAt: here(f.okAt), failed: f.failed && { at: here(f.failed.at)!, text: f.failed.text },
      link: { state: f.link.state, tries: f.link.tries, restarts: f.link.restarts, retryIn: Math.max(0, Math.ceil((f.link.retryAt - Date.now()) / 1000)), heardAt: here(f.link.heardAt) }, late: this.late, twice: this.twice,
      last: last ? iso(last) : null, age: last ? now - last : null, nifty: n?.ltpAt ? iso(n.ltpAt) : null, count, loaded: seen.length, total: xs.length, hold: this.holdAll,
      failing: xs.filter((x) => x.bad > 0).map((x) => x.st.symbol), gaps: this.open ? seen.filter((x) => (x.st.futKey || x.st.isIndex) && tooMany(this.holes(x))).map((x) => ({ symbol: x.st.symbol, ...this.holes(x) })).sort((a, b) => b.missing - a.missing) : [],
      skew: f.skew, clock: this.clockWarning, used: 1900 - f.gate.left, limit: 2000,
      speed: speed(f.times), refusals: this.refusals, refused: this.refused.slice(0, 10).map((r) => ({ ...r, at: iso(r.at) })), odd: xs.filter((x) => x.odd).map((x) => x.st.symbol), damaged: damaged.n, status: f.status, near: this.nearCount, streamed: this.ticks ? xs.length : 0,
      diary: [...this.diary.lines].reverse().slice(0, 40).map((l) => ({ ...l, at: iso(l.at) })), tokenEnds: f.token ? tokenEnds(f.token) : null, storage: { text: storage.text, ...this.room }, waits: this.waits,
    };
  }

  private compute(x: Slot) {
    const b = join(x.hist ?? emptyBars(), x.today); if (b.t.length < 2) return; const s = (x.s = new Series(b)), n = this.slots.get('NIFTY')!.s ?? s, i = s.n - 1; if (!x.ltp) x.ltp = b.c[i];
    // Change is against yesterday's close. A stock that has not traded in this session yet shows no change, not the change of its last active day.
    const last = dayOf(b.t[i]), idle = last < lastDay(n.b); x.prev = last === this.day || (!x.ltpAt && !idle) ? s.pdc[i] : b.c[i]; x.vol = (idle ? emptyBars() : x.today).v.reduce((a, v) => a + v, 0);
    if (x.st.symbol === 'VIX' || x.st.symbol === 'SENSEX') return; x.score = scoreOf(parts(s, i, n)); x.setups = s.n > 200 ? find(x.st.symbol, s, n, this.rules, this.sessionDay) : [];
    this.file(x.setups, this.hold(x));
  }
  /** Writes down every finished signal, winners and losers alike, and announces fresh ones of the better types. */
  private file(list: Setup[], hold: string | null) {
    for (const u of list) {
      if (u.netR !== null) { if (!this.record.has(u.id)) { this.record.set(u.id, { id: u.id, time: u.time, kind: u.kind, netR: u.netR }); this.recordDirty = true; } }
      else if (!hold && !this.book.locked(this.feed.now) && this.rules.signalAlerts && u.kind !== 'leaders' && this.verdict(u.kind) !== 'loses' && !this.told.has(u.id) && this.feed.now - u.time < 10 * MIN) { this.told.add(u.id); this.events.push({ title: `${NAMES[u.kind]}: ${u.dir > 0 ? 'buy' : 'sell'} ${u.symbol}`, text: `Entry ${u.entry.toFixed(2)}, stop ${u.stop.toFixed(2)}. ${this.verdict(u.kind) === 'works' ? '' : 'Unproven, so paper trade it.'}`, symbol: u.symbol }); }
    }
  }
  /** Morning leaders compare stocks with each other, so they are picked once most of the 80 busiest F&O stocks have their 10:15 candle. */
  private lead: Setup[] = [];
  private pickLeaders() {
    const day = this.sessionDay, busy = [...this.slots.values()].filter((x) => x.st.futKey && !x.st.isIndex && x.s).map((x) => { const b = x.s!.b; let v = 0; for (let i = Math.max(0, b.t.length - 1500); i < b.t.length; i++) v += b.c[i] * b.v[i]; return { x, v }; }).sort((a, b) => b.v - a.v).slice(0, 80).map((q) => q.x);
    const ready = busy.filter((x) => { const s = x.s!; return dayOf(s.b.t[s.n - 1]) === day && minuteOf(s.b.t[s.n - 1]) >= 610; }); if (ready.length < 75) return;
    this.lead = leaders(ready.map((x) => ({ symbol: x.st.symbol, s: x.s! })), this.rules, day); this.file(this.lead, null);
    const id = 'leaders' + day, first = this.lead[0]; if (first && first.netR === null && this.rules.signalAlerts && !this.book.locked(this.feed.now) && !this.told.has(id) && this.feed.now - first.time < 10 * MIN) { this.told.add(id); const q = (d: number) => this.lead.filter((u) => u.dir === d).map((u) => u.symbol).join(', '); this.events.push({ title: 'Morning leaders are picked', text: `Buy ${q(1)}. Sell ${q(-1)}. Unproven, so paper trade them.`, symbol: '' }); }
  }
  private recordDirty = false;
  get sessionDay() { return lastDay(this.slots.get('NIFTY')!.s!.b); }

  /** Upstox may have a newer minute by now. Asking sooner costs a request and brings the same price again. */
  private more(x: Slot, now: number, again = 15000) { return now - x.ltpAt > MIN + 26000 && now - x.read > again; }
  /** Once a second: paper trades, price alerts, and fresh prices for what is on the screen. */
  private async clock(same: () => boolean) {
    let k = 0;
    while (same()) {
      const now = this.feed.now; for (const n of this.book.tick((key) => this.priceOf(key), now, this.open)) this.report(n.t, n.what); if (this.open && k % 60 === 59) this.book.keep(); if (this.book.waiting && k % 30 === 29) void this.catchUp();
      for (const a of this.alerts) { const x = this.slots.get(a.symbol); if (a.done || !x?.ltp || !this.open || now - x.ltpAt > 10 * MIN) continue; if (a.above ? x.ltp >= a.price : x.ltp <= a.price) { a.done = iso(now); void save('alerts', this.alerts); this.events.push({ title: `${a.symbol} is ${a.above ? 'above' : 'below'} ${a.price}`, text: `Price now ${x.ltp.toFixed(2)}`, symbol: a.symbol }); } }
      // The Nifty stands in the header and every check before a trade looks at it, so it has 50 reads of its own and never waits behind the others
      const top = this.slots.get('NIFTY'); if (this.open && !this.ticks && !this.hidden && top?.s && this.more(top, now, 8000) && !this.peeking.has('NIFTY') && recent(this.spentNifty) < 50) { this.spentNifty.push(Date.now()); void this.peek('NIFTY', 0.4); }
      // Spare requests go to the prices that matter most: indices, running signals and the watchlist
      const on = [...this.slots.values()].filter((x) => x.s && this.onPage(x)), cap = on.length ? 240 : 150;
      if (this.open && !this.ticks && !this.hidden && k % 3 === 0 && recent(this.spentPeek) < Math.max(20, ((Date.now() - this.started) / (30 * MIN)) * cap) && recent(this.spentPeek) < cap) {
        // Two of three go to the cards on the screen, so that their prices are never left behind
        const first = k % 9 ? on.filter((x) => this.more(x, now)).sort((a, b) => a.read - b.read)[0] : undefined, hot = first ?? [...this.slots.values()].filter((x) => x.s && x !== top && this.more(x, now) && (x.st.isIndex || this.watch.has(x.st.symbol) || this.live(x))).sort((a, b) => a.read - b.read)[0]; if (hot) { this.spentPeek.push(Date.now()); void this.peek(hot.st.symbol, 0.4); }
      }
      if ((this.open ? this.book.open.length : this.foOpen && this.book.open.some((t) => t.kind !== 'STOCK')) && Date.now() - this.tradesAt >= this.tradePace * 1000) void this.readTrades();
      if (k % 3 === 1) this.aim(); if (this.diary.dirty && k % 10 === 0) { this.diary.dirty = false; void save('log1', this.diary.lines); } if (k % 60 === 5) void this.measure();
      if (this.recordDirty && k % 30 === 0) { this.recordDirty = false; void save('record3', [...this.record.values()].slice(-6000)); }
      if (k % 5 === 0 && this.slots.get('NIFTY')?.s) this.pickLeaders();
      k++; await sleep(1000);
    }
  }
  /** Shares on the page that is open now, each until a moment of this device's clock. Their prices are read more often. */
  private shown = new Map<string, number>(); private show(symbols: string[]) { for (const x of symbols) this.shown.set(x, Date.now() + 8000); } private onPage(x: Slot) { return (this.shown.get(x.st.symbol) ?? 0) > Date.now(); }
  /** Contracts on the option page that is open now. */
  private chainKeys: string[] = []; private chainUntil = 0; private nearCount = 0;
  /**
   * Tells the live connection what matters now. Every known share sends its trades. What stands on the screen, and everything that belongs to an
   * open paper trade, also sends buyer, seller, volume and Greeks. A normal Upstox account may ask for 2,000 and 1,500 at the same time.
   */
  private aim() {
    if (!this.stopStream || !this.ticks) return; const near = new Set<string>(); for (const t of this.book.open) { near.add(t.underKey); near.add(t.key); for (const l of t.legs ?? []) near.add(l.key); }
    for (const x of this.slots.values()) if (this.onPage(x)) near.add(x.st.key); if (this.chainUntil > Date.now()) for (const k of this.chainKeys) near.add(k); const close = [...near].slice(0, 120); this.nearCount = close.length;
    this.stopStream.want([...this.slots.values()].map((x) => x.st.key).slice(0, 1850), close);
  }
  private byKey = new Map<string, Slot>();
  private onTick(t: Tick) {
    if (this.byKey.size !== this.slots.size) this.byKey = new Map([...this.slots.values()].map((x) => [x.st.key, x])); const x = this.byKey.get(t.key), now = this.feed.now, m = t.more, book: Depth | null = m && (m.bid > 0 || m.ask > 0) ? { bid: m.bid, ask: m.ask, bidQty: m.bidQty, askQty: m.askQty, at: now } : null;
    // Only an index has a price without a trade. A share without a trade time could be showing any old price
    if (x) { if (t.t > 0 || x.st.isIndex) this.price(x, t.ltp, t.t || now, t.t > 0, false); if (t.prev) x.prev = t.prev; if (book) x.book = book; if (m?.vol) x.vol = m.vol; return; }
    const had = this.legs.get(t.key); if (!had || !(t.t > 0) || dayOf(t.t) !== this.day || fromFuture(t.t, now, this.feed.skew)) return;
    this.legs.set(t.key, this.legNext(t.key, { ...had, ltp: t.ltp, t: t.t, at: Date.now(), today: true, byMinute: false, vol: m?.vol || had.vol, oi: m?.oi || had.oi, book, odd: null }, true));
  }
  private tradesAt = 0;
  /** Requests that one round over all open trades needs: one for each share, one more for each future or option. */
  private get tradeNeeds() { const o = this.book.open; return new Set(o.filter((t) => !t.legs).map((t) => t.symbol)).size + o.reduce((a, t) => a + (t.legs ? t.legs.length / 6 : t.kind === 'STOCK' ? 0 : 1), 0); }
  private get tradePace() { return paceOf(this.tradeNeeds); }
  /** Reads the price of every open trade. Option strategies are read once a minute. */
  private async readTrades(all = false) {
    const legs = all || Math.floor(this.tradesAt / MIN) !== Math.floor(Date.now() / MIN); this.tradesAt = Date.now(); const jobs: Promise<unknown>[] = [], did = new Set<string>(), spend = () => { if (!this.ticks) this.spentTrades.push(Date.now()); };
    for (const t of this.book.open) { if (t.legs) { if (legs) for (const l of t.legs) { spend(); jobs.push(this.leg(l.key, true)); } } else { if (t.kind !== 'STOCK') { spend(); jobs.push(this.leg(t.key, true)); } if (!did.has(t.symbol)) { did.add(t.symbol); spend(); jobs.push(this.peek(t.symbol)); } } }
    await Promise.all(jobs);
  }
  /** Tells the person what happened to a paper trade. */
  private report(t: Trade, what: 'half' | Trade['status']) {
    const p = this.book.pnl(t), rs = `${p < 0 ? '−' : ''}₹${Math.round(Math.abs(p)).toLocaleString('en-IN')}`, at = t.legs ? '' : ` at ${t.ltp.toFixed(2)}`;
    const title = { half: 'exit price 1 reached', Stop: t.moved ? 'closed at the entry price' : 'stop loss hit', Target: t.x1 ? 'exit price 2 reached' : 'target reached', Time: 'time is over', Split: 'ended before a split', Closed: 'closed', Open: '' }[what];
    this.events.push({ title: `${t.symbol}: ${title}`, text: what === 'half' ? `${t.half ? `Half was closed at ${t.half.px.toFixed(2)}. ` : ''}The stop loss is now at your entry price.` : `Paper trade closed${at}. Result ${rs} after charges.`, symbol: t.symbol, to: 'paper' });
  }
  /** The newest price of one stock, from its one-minute candle. */
  private peek(symbol: string, pri = 0) {
    // The same price is never asked for twice at the same time. Someone who waits does not join a request that stands further back in the line
    const id = pri > 0 ? symbol : symbol + '!', on = this.peeking.get(id); if (on) return on; const p = this.look(symbol, pri).finally(() => this.peeking.delete(id)); this.peeking.set(id, p); return p;
  }
  private peeking = new Map<string, Promise<void>>();
  private async look(symbol: string, pri: number) { const x = this.slots.get(symbol); if (!x || (this.ticks && this.feed.now - x.ltpAt < 5000)) return; try { const at = this.feed.now, b = await this.feed.today(x.st.key, pri, 1); if (b.t.length) { this.price(x, b.c[b.t.length - 1], tradedBy(b.t[b.t.length - 1], 1, at)); if (this.open) for (const n of this.book.minutes(x.st.key, b, x.st.isIndex)) this.report(n.t, n.what); } } catch (e) { if (!(e instanceof UserError)) console.error(e); /* the next look tries again */ } }
  private priceOf(key: string) { for (const x of this.slots.values()) if (x.st.key === key) return x.ltp || undefined; return this.legs.get(key)?.ltp; }

  /** With the token: every quote in one go, for all NSE stocks, and a live stream of trades. */
  private bulkRows = new Map<string, { ltp: number; prev: number; vol: number; avg: number; t: number }>();
  private async bulk(same: () => boolean) {
    while (same()) {
      if (this.feed.token && (this.open || !this.bulkRows.size)) try {
        const q = await this.feed.quotes([...new Set([...this.all.map((s) => s.key), ...[...this.slots.values()].map((x) => x.st.key)])]), at = this.feed.now;
        for (const x of this.slots.values()) { const y = q.get(x.st.key); if (y) { x.band = y.band; if (y.depth) x.book = y.depth; if (y.t > 0 || x.st.isIndex) this.price(x, y.ltp, y.t || at, y.t > 0, false); x.prev = y.prev || x.prev; x.vol = y.vol || x.vol; } } for (const s of this.all) { const y = q.get(s.key); if (y) this.bulkRows.set(s.symbol, y); }
        // Big movers outside the usual list join the scan
        for (const s of this.all) { const y = q.get(s.key); if (y && !this.slots.has(s.symbol) && y.prev > 20 && Math.abs(y.ltp / y.prev - 1) > 0.03 && y.ltp * y.vol > 1e8 && this.slots.size < 900) this.addSlot(s); }
      } catch (e) { if (e instanceof TokenError) this.dropToken(e); else if (e instanceof UserError) this.warning = e.message; else console.error(e); }
      this.kick = false; for (let i = 0; i < 60 && same() && !this.kick; i++) await sleep(1000);
    }
  }
  /** Tokens last a year. When one ends, the site goes on without it. */
  private dropToken(e: TokenError) { this.tokenBad = e.message; this.diary.add('token', 'Upstox did not accept the token. The app goes on without it.', this.feed.now); this.feed.token = ''; this.bulkRows.clear(); this.stopStream?.(); this.stopStream = null; this.ticks = false; }
  private addSlot(st: Stock) { const x: Slot = { st, hist: null, today: emptyBars(), at: 0, s: null, score: 0, setups: [], ltp: 0, ltpAt: 0, exact: 0, read: 0, prev: 0, vol: 0, busy: false, bad: 0 }; this.slots.set(st.symbol, x); return x; }
  private useToken() {
    this.stopStream?.(); this.stopStream = null; this.ticks = false; if (!this.feed.token || !this.marketDay) return;
    this.stopStream = this.feed.stream([...this.slots.values()].map((x) => x.st.key).slice(0, 1850), (t) => this.onTick(t), (on) => (this.ticks = on), () => this.open);
  }

  // ---- How good is a signal? ----
  private get active() { return this.own ?? BAKED; }
  private verdict(k: Kind) { return verdictOf(this.active.kinds[k]); }

  // ---- What the screens ask for ----
  settings() { const { token, ...s } = this.rules; return { ...s, hasToken: !!token }; }
  async saveSettings(x: Rules & { forget?: boolean }) {
    const err = validate(x); if (err) throw new UserError(err); const old = this.rules, token = x.forget ? '' : (x.token ?? '').trim() || old.token;
    if (token && !/^[\w.-]{20,}$/.test(token)) throw new UserError('That does not look like an Upstox token.');
    if (token && token !== old.token) await this.feed.tryToken(token);
    this.rules = { ...DEFAULTS, ...Object.fromEntries(Object.entries(x).filter(([k]) => k in DEFAULTS)), token } as Rules; await save('rules2', this.rules);
    if (token !== old.token) { this.feed.token = token; this.bulkRows.clear(); this.tokenBad = null; this.kick = true; this.useToken(); } if (old.costPct !== this.rules.costPct) for (const s of this.slots.values()) if (s.s) this.compute(s);
  }

  snapshot() {
    const now = this.feed.now, ready = this.phase === 'ready', xs = [...this.slots.values()], day = this.book.day(now, this.rules), scan = xs.filter((x) => !EXTRA.some((e) => e[0] === x.st.symbol)), ev = this.events.splice(0), w = this.closed[isoDay(dayOf(now))];
    return {
      phase: this.phase, text: this.text, trouble: this.trouble, retryIn: Math.max(0, Math.ceil((this.retryAt - Date.now()) / 1000)), warning: storage.text ?? this.tokenBad ?? this.clockWarning ?? this.warning ?? this.limitWarning ?? this.tokenWarning, full: !!this.limitWarning, fresh: this.slots.get('NIFTY')?.ltpAt ? this.fresh(this.slots.get('NIFTY')!) : null, brokerage: this.rules.brokerage, now: iso(now), open: this.open, fo: this.foOpen, why: w ?? (this.marketDay ? null : 'Weekend'), next: this.nextOpen, sound: this.rules.sound, voice: this.rules.voice, capital: this.rules.capital, maxRisk: r2((this.rules.capital * this.rules.riskPct) / 100), dailyLossPct: this.rules.dailyLossPct, session: ready ? isoDay(this.sessionDay) : null, ticks: this.ticks, token: !!this.feed.token, done: scan.filter((x) => x.s).length, total: scan.length, listed: this.all.filter((s) => !s.isIndex).length, age: this.age(now),
      indices: xs.filter((x) => x.st.isIndex && x.s).map((x) => ({ ...this.row(x), spark: this.spark(x) })), rows: xs.filter((x) => !x.st.isIndex && x.s).map((x) => this.row(x)),
      extra: this.feed.token ? this.all.filter((s) => !s.isIndex && !this.slots.get(s.symbol)?.s && this.bulkRows.has(s.symbol)).map((s) => { const q = this.bulkRows.get(s.symbol)!; return { symbol: s.symbol, name: s.name, fno: !!s.futKey, sector: sectorOf(s.symbol), ltp: r2(q.ltp), chg: r2((q.ltp / q.prev - 1) * 100), score: 0, vol: 0, turn: Math.round((q.ltp * q.vol) / 1e7), gap: 0, rng: 50, at: q.t ? iso(q.t) : null, fresh: qualityOf({ now, open: this.open, at: q.t, ltp: q.ltp, odd: false, down: this.down }), tag: [] as string[], full: false, rsi: 0, adx: 0, vw: 0, d5: 0, used: 0 }; }) : [],
      setups: ready ? xs.flatMap((x) => this.signals(x).map((u) => this.view(x, u))).sort((a, b) => (a.time < b.time ? 1 : -1)) : [], day: { ...day, pnl: r2(day.pnl), openRisk: r2(day.openRisk), left: r2(day.left) }, sparks: this.sparks(xs), expiry: this.slots.get('NIFTY')?.st.expiries[0] ?? null, watch: [...this.watch], alerts: this.alerts, events: ev, kinds: each((k) => { const v = this.active.kinds[k]; return { verdict: verdictOf(v), n: v.last[0], win: v.last[1], avg: v.last[2] }; }),
    };
  }
  private signals(x: Slot) { return [...this.lead.filter((u) => u.symbol === x.st.symbol), ...x.setups]; }
  /** Small charts for the side list: the watchlist, or the busiest stocks while it is empty. */
  private sparks(xs: Slot[]) { const w = xs.filter((x) => x.s && this.watch.has(x.st.symbol)), list = w.length ? w : xs.filter((x) => x.s && !x.st.isIndex).sort((a, b) => b.vol * b.ltp - a.vol * a.ltp).slice(0, 10); return Object.fromEntries(list.slice(0, 30).map((x) => [x.st.symbol, this.spark(x)])); }
  private get fno() { return [...this.slots.values()].filter((x) => x.st.futKey && !x.st.isIndex && x.s); }
  market() {
    const day = this.sessionDay, g = new Map<string, Slot[]>(); for (const x of this.fno) { const k = sectorOf(x.st.symbol); g.set(k, [...(g.get(k) ?? []), x]); } const n = this.slots.get('NIFTY')!;
    const all = [...this.slots.values()].filter((x) => x.st.futKey && !x.st.isIndex).length, most = this.fno.length >= all * 0.8; // the first few stocks to load say nothing about the market
    return { breadth: breadth(most ? this.fno.map((x) => x.s!) : [], day), rotation: rotation(new Map([...g].map(([k, v]) => [k, v.map((x) => ({ b: x.s!.b, ltp: x.ltp }))])), { b: n.s!.b, ltp: n.ltp }, day) };
  }
  async habits(symbol: string) { const x = await this.slot(symbol); return habits(await this.feed.daily(x.st.key, 370)); }

  /** Futures positions of the busiest stocks against yesterday. Two requests each the first time, one after that, so it runs only when asked. */
  private oiScan = { busy: false, done: 0, total: 50, at: null as string | null, day: '', rows: [] as { symbol: string; chg: number; oi: number; turn: number }[] };
  oiView() { return this.oiScan; }
  async scanOi() {
    if (this.oiScan.busy) return; this.oiScan = { ...this.oiScan, busy: true, done: 0 };
    for (let i = 0; i < 180 && this.fno.length < 150; i++) await sleep(500); // the busiest 50 are only known once most F&O stocks have loaded
    const top = this.fno.map((x) => ({ x, r: this.row(x) })).sort((a, b) => b.r.turn - a.r.turn).slice(0, 50); this.oiScan = { ...this.oiScan, busy: true, done: 0, total: top.length }; const rows: typeof this.oiScan.rows = []; let day = '';
    try { await pool(top, 6, async ({ x, r }) => { const l = await this.futures(x.st, 0.5); this.oiScan = { ...this.oiScan, done: this.oiScan.done + 1 }; if (l) { day = l.day; if (l.oi !== null) rows.push({ symbol: r.symbol, chg: r2(l.chg), oi: r2(l.oi), turn: r.turn }); } }); this.oiScan = { ...this.oiScan, at: iso(this.feed.now), day, rows }; } finally { this.oiScan = { ...this.oiScan, busy: false }; }
  }
  /** The at-the-money call and put bought together, minute by minute: what the option market pays for movement. */
  async straddle(symbol: string, expiry: string) {
    const x = await this.slot(symbol), spot = x.ltp, c = (this.contracts[symbol + '|' + expiry] ?? []).filter((q) => q[1] && q[2]).sort((a, b) => Math.abs(a[0] - spot) - Math.abs(b[0] - spot))[0]; if (!c) throw new UserError('No options for this expiry.');
    const [a, b, u] = await Promise.all([this.feed.today(c[1]!, 0, 1), this.feed.today(c[2]!, 0, 1), this.feed.today(x.st.key, 0, 1)]), at = [...new Set([...a.t, ...b.t])].sort((p, q) => p - q), pts: { t: number; v: number; avg: number; u: number }[] = []; let i = 0, j = 0, k = 0, pv = 0, vol = 0;
    for (const t of at) { while (i + 1 < a.t.length && a.t[i + 1] <= t) i++; while (j + 1 < b.t.length && b.t[j + 1] <= t) j++; while (k + 1 < u.t.length && u.t[k + 1] <= t) k++; if (!(a.t[i] <= t) || !(b.t[j] <= t)) continue; const v = a.c[i] + b.c[j], w = (a.t[i] === t ? a.v[i] : 0) + (b.t[j] === t ? b.v[j] : 0); pv += v * w; vol += w; pts.push({ t: t / 1000, v: r2(v), avg: r2(vol ? pv / vol : v), u: u.c[k] ?? 0 }); }
    return { symbol, expiry, strike: c[0], lot: lotOf(x.st, expiry), pts };
  }
  /** An option strategy with a fresh price for every leg. */
  private async multi(symbol: string, expiry: string, name: string, legs: { strike: number; call: boolean; dir: 1 | -1; lots: number }[], stop: number, target: number) {
    const x = await this.slot(symbol), lot = lotOf(x.st, expiry), list = this.contracts[symbol + '|' + expiry] ?? []; if (!legs.length) throw new UserError('Add at least one option.');
    const full: TradeLeg[] = await Promise.all(legs.map(async (l) => { const c = list.find((q) => q[0] === l.strike), key = l.call ? c?.[1] : c?.[2]; if (!key) throw new UserError(`There is no ${l.strike} ${l.call ? 'call' : 'put'} for this expiry.`); const p = await this.dealPrice(key, `The ${symbol} ${l.strike} ${l.call ? 'call' : 'put'}`); return { key, strike: l.strike, call: l.call, dir: l.dir, qty: l.lots * lot, entry: p, ltp: p }; }));
    const last = dayOf(Date.parse(expiry + 'T00:00:00Z')), o: Order = { symbol, kind: 'MULTI', label: `${symbol} ${name}`, dir: 1, isIndex: x.st.isIndex, lot, qty: lot, entry: 0, under: x.ltp, stop, target, legs: full, days: last - dayOf(this.feed.now) };
    return { o, meta: { key: full[0].key, underKey: x.st.key, setup: 'Strategy', legs: full, expiry: last } };
  }
  async checkStrategy(...a: Parameters<Scanner['takeStrategy']>) { return this.judge((await this.multi(...a)).o); }
  async takeStrategy(symbol: string, expiry: string, name: string, legs: { strike: number; call: boolean; dir: 1 | -1; lots: number }[], stop: number, target: number) {
    if (!this.open) throw new UserError('The market is closed for new trades.');
    const { o, meta } = await this.multi(symbol, expiry, name, legs, stop, target), err = this.book.put(o, meta, this.feed.now, this.rules); if (err) throw new UserError(err);
  }
  note(id: string, text: string) { this.book.note(id, text); }

  /** How old most F&O prices are, in minutes. */
  private age(now: number) { const a = [...this.slots.values()].filter((x) => x.st.futKey && x.ltpAt).map((x) => now - x.ltpAt).sort((p, q) => p - q); return a.length ? Math.max(1, Math.ceil(a[Math.floor(a.length * 0.9)] / MIN)) : 0; }
  private spark(x: Slot) { const b = x.s!.b, a = lower(b.t, this.sessionDay * DAY), out: number[] = []; for (let i = a; i < b.t.length; i += 2) out.push(b.c[i]); if (x.ltp) out.push(x.ltp); return out; }
  private row(x: Slot) {
    const s = x.s!, i = s.n - 1, today = dayOf(s.b.t[i]) === this.sessionDay, c = x.ltp || s.b.c[i], tag: string[] = []; if (today) { if (c > s.pdh[i]) tag.push('pdh'); if (c < s.pdl[i]) tag.push('pdl'); if (s.barOfDay[i] >= 3 && c > s.orHigh[i]) tag.push('orh'); if (s.barOfDay[i] >= 3 && c < s.orLow[i]) tag.push('orl'); if (s.dvol[i] >= 2) tag.push('vol'); if (c >= s.dhi[i] * 0.999) tag.push('high'); if (c <= s.dlo[i] * 1.001) tag.push('low'); }
    return { symbol: x.st.symbol, name: x.st.name, fno: !!x.st.futKey, sector: sectorOf(x.st.symbol), ltp: r2(c), chg: r2((c / x.prev - 1) * 100), score: Math.round(x.score), vol: r2(today ? s.dvol[i] : 0), turn: Math.round((x.vol * c) / 1e7), gap: r2((s.dopen[i] / s.pdc[i] - 1) * 100), rng: r2(s.dhi[i] > s.dlo[i] ? ((c - s.dlo[i]) / (s.dhi[i] - s.dlo[i])) * 100 : 50), at: x.ltpAt ? iso(x.ltpAt) : null, fresh: this.fresh(x), tag, full: true, rsi: Math.round(s.rsi[i]), adx: Math.round(s.adx[i]), vw: r2((c / s.vwap[i] - 1) * 100), d5: r2((c / s.c5[i] - 1) * 100), used: Math.round(((s.dhi[i] - s.dlo[i]) / s.pdc[i] / Math.max(s.adr[i], 1e-6)) * 100) };
  }
  private view(x: Slot, u: Setup) {
    const s = this.rules, risk = Math.abs(u.entry - u.stop), rr = Math.abs(u.target - u.entry) / risk, open = !Number.isFinite(rr), ltp = x.ltp || u.entry, r = (u.dir * (ltp - u.entry)) / risk, late = this.feed.now - u.time > 15 * MIN;
    // Between candles the live price can already have crossed a level
    const state = u.netR !== null ? u.status : r <= -1 ? 'Stop' : r >= rr ? 'Target' : Math.abs(r) <= 0.3 && !late ? 'Ready' : 'Running', qty = x.st.isIndex ? 0 : stockQty(s, u.entry, risk), hold = u.netR === null && state !== 'Stop' && state !== 'Target' ? this.hold(x) : null;
    return { id: u.id, symbol: u.symbol, name: x.st.name, fno: !!x.st.futKey, isIndex: x.st.isIndex, kind: u.kind, time: iso(u.time), dir: u.dir, score: u.score, entry: r2(u.entry), stop: r2(u.stop), target: open ? null : r2(u.target), ltp: r2(ltp), nowR: r2(u.netR ?? r), rr: open ? 2 : r2(rr), state, exitTime: u.exitTime && iso(u.exitTime), qty, riskRs: r2(qty * risk), lot: x.st.lot, lotRisk: r2(x.st.lot * risk), maxRisk: r2((s.capital * s.riskPct) / 100), verdict: this.verdict(u.kind), taken: this.book.list.some((t) => t.setupId === u.id), hold, fresh: this.fresh(x), at: x.ltpAt ? iso(x.ltpAt) : null };
  }

  private async slot(symbol: string) { let x = this.slots.get(symbol); if (!x) { const st = this.all.find((s) => s.symbol === symbol); if (!st) throw new UserError('That stock is not on the NSE intraday list.'); x = this.addSlot(st); } if (!x.s) { x.busy = true; try { await this.refresh(x, 0); } finally { x.busy = false; } } if (!x.s) throw new UserError('No recent trades in this stock.'); return x; }
  search(q: string) { const t = q.trim().toUpperCase(); if (!t) return []; const hit = (s: Stock) => (s.symbol === t ? 0 : s.symbol.startsWith(t) ? 1 : s.symbol.includes(t) ? 2 : s.name.toUpperCase().includes(t) ? 3 : 9); return this.all.map((s) => ({ s, h: hit(s) })).filter((x) => x.h < 9).sort((a, b) => a.h - b.h || (a.s.futKey ? 0 : 1) - (b.s.futKey ? 0 : 1) || a.s.symbol.length - b.s.symbol.length).slice(0, 12).map(({ s }) => ({ symbol: s.symbol, name: s.name, fno: !!s.futKey })); }

  async stock(symbol: string, frame: string) {
    const x = await this.slot(symbol), s = x.s!, n = this.slots.get('NIFTY')!.s!, i = s.n - 1, p = parts(s, i, n), dir = scoreOf(p) >= 0 ? 1 : -1, sess = lower(s.b.t, this.sessionDay * DAY), at = this.feed.now; this.show([symbol]);
    const [one, year] = await Promise.all([this.marketDay && minuteOf(at) >= OPEN ? this.feed.today(x.st.key, 0, 1).catch(() => emptyBars()) : emptyBars(), this.feed.daily(x.st.key, 370).catch(() => [] as number[][])]); if (one.t.length) this.price(x, one.c[one.t.length - 1], tradedBy(one.t[one.t.length - 1], 1, at));
    let bars: { t: number; o: number; h: number; l: number; c: number; v: number; vwap?: number; ema?: number }[];
    if (frame === 'D') { bars = year.map((c) => ({ t: c[0] / 1000, o: c[1], h: c[2], l: c[3], c: c[4], v: c[5] })); if (x.today.t.length && this.sessionDay === this.day) bars.push({ t: this.day * 86400, o: x.today.o[0], h: Math.max(...x.today.h, x.ltp), l: Math.min(...x.today.l, x.ltp), c: x.ltp, v: x.vol }); }
    else if (frame === '1' && one.t.length) { let pv = 0, v = 0, tp = 0; bars = [...one.t].map((t, k) => { const m = (one.h[k] + one.l[k] + one.c[k]) / 3; pv += m * one.v[k]; v += one.v[k]; tp += m; return { t: t / 1000, o: one.o[k], h: one.h[k], l: one.l[k], c: one.c[k], v: one.v[k], vwap: r2(v ? pv / v : tp / (k + 1)) }; }); }
    else { const step = frame === '15' ? 3 : 1, back = lower(s.b.t, (this.sessionDay - (step === 3 ? 12 : 4)) * DAY); bars = []; for (let k = back; k < s.n; k++) { const last = bars.at(-1), t = s.b.t[k] / 1000, join = step === 3 && last && s.barOfDay[k] % 3 !== 0; if (join) { last.h = Math.max(last.h, s.b.h[k]); last.l = Math.min(last.l, s.b.l[k]); last.c = s.b.c[k]; last.v += s.b.v[k]; last.vwap = r2(s.vwap[k]); last.ema = r2(s.ema21[k]); } else bars.push({ t, o: s.b.o[k], h: s.b.h[k], l: s.b.l[k], c: s.b.c[k], v: s.b.v[k], vwap: r2(s.vwap[k]), ema: r2(s.ema21[k]) }); }
      // The candle that is still forming, so the chart moves with the price
      if (one.t.length && this.open) for (let k = lower(one.t, Math.max(s.b.t[s.n - 1] + BAR, this.day * DAY)); k < one.t.length; k++) {
        const t = (one.t[k] - ((one.t[k] - (this.day * DAY + OPEN * MIN)) % (step * BAR))) / 1000, last = bars.at(-1);
        if (last && last.t === t) { last.h = Math.max(last.h, one.h[k]); last.l = Math.min(last.l, one.l[k]); last.c = one.c[k]; last.v += one.v[k]; } else bars.push({ t, o: one.o[k], h: one.h[k], l: one.l[k], c: one.c[k], v: one.v[k] });
      } }
    const piv = (s.pdh[i] + s.pdl[i] + s.pdc[i]) / 3, bc = (s.pdh[i] + s.pdl[i]) / 2, tc = 2 * piv - bc, hi = Math.max(...year.map((c) => c[2]), s.dhi[i]), lo = Math.min(...year.map((c) => c[3]), s.dlo[i]), vol20 = year.slice(-20).reduce((a, c) => a + c[4] * c[5], 0) / Math.max(1, Math.min(20, year.length)) / 1e7;
    return {
      row: this.row(x), isIndex: x.st.isIndex, lot: x.st.lot, expiries: x.st.expiries, dir, score: Math.round(scoreOf(p)), bars, frame, reasons: reasons(s, i, n, p, dir), setups: this.signals(x).map((u) => this.view(x, u)), watched: this.watch.has(symbol),
      levels: { prevHigh: r2(s.pdh[i]), prevLow: r2(s.pdl[i]), prevClose: r2(x.prev), open: r2(s.dopen[i]), high: r2(Math.max(s.dhi[i], x.ltp)), low: r2(Math.min(s.dlo[i], x.ltp)), rangeHigh: r2(s.orHigh[i]), rangeLow: r2(s.orLow[i]), vwap: r2(s.vwap[i]), pivot: r2(piv), r1: r2(2 * piv - s.pdl[i]), s1: r2(2 * piv - s.pdh[i]), cprTop: r2(Math.max(tc, bc)), cprLow: r2(Math.min(tc, bc)), high52: r2(hi), low52: r2(lo), usual: r2(s.adr[i] * 100), used: r2(((s.dhi[i] - s.dlo[i]) / s.pdc[i] / Math.max(s.adr[i], 1e-6)) * 100), turnover: r2(vol20) },
      sess: s.b.t[sess] / 1000, gap: this.open && tooMany(this.holes(x)) ? this.holes(x) : null, data: this.facts(x, year),
    };
  }
  /** What the exchange says about one share right now, with the time of each part. What needs the token is null without it, never guessed. */
  private facts(x: Slot, year: number[][]) {
    const now = this.feed.now, sp = spreadOf(x.book), days = year.slice(-20), avg = days.length ? days.reduce((a, c) => a + c[5], 0) / days.length : 0, fresh = !!x.book && (!this.open || now - x.book.at < 2 * MIN);
    return {
      fresh: this.fresh(x), traded: x.ltpAt ? iso(x.ltpAt) : null, read: x.read ? iso(x.read) : null, token: !!this.feed.token, prev: r2(x.prev), vol: x.vol, avgVol: Math.round(avg), odd: x.odd ? r2(x.odd.ltp) : null,
      book: x.book && fresh ? { ...x.book, at: iso(x.book.at), spread: sp && r2(sp.rs), spreadPct: sp && Math.round(sp.pct * 1000) / 1000 } : null, band: x.band ?? null,
    };
  }
  /** Futures positions against yesterday: are traders adding or leaving? */
  async oi(symbol: string) {
    const x = await this.slot(symbol); if (!x.st.futKey) return null; const l = await this.futures(x.st); if (!l || l.oi === null) return null; const up = l.chg >= 0, flat = Math.abs(l.oi) < 1;
    return { day: l.day, change: r2(l.oi), side: flat ? 0 : up ? 1 : -1, text: flat ? 'saw little change in open positions' : up ? (l.oi > 0 ? 'closed up with new positions, so buyers were adding' : 'closed up while positions closed, so sellers were leaving') : l.oi > 0 ? 'closed down with new positions, so sellers were adding' : 'closed down while positions closed, so buyers were leaving' };
  }

  /** How a stock's futures positions changed in the last finished session: the exchange's final count, this and next month together. */
  private async futures(st: Stock, pri = 0) { const [a, b] = await Promise.all([this.feed.daily(st.futKey!, 8, pri), st.futNext ? this.feed.daily(st.futNext, 8, pri).catch(() => []) : []]); return positions(a, b, st.futEnds); }
  /** One future or option: last price, volume and open interest, remembered for a minute. */
  private async leg(key: string, fresh = false, pri = 0): Promise<Leg | null> {
    const had = this.legs.get(key), age = had ? Date.now() - had.at : Infinity; if (age < (fresh ? 8000 : this.feed.gate.left > 700 ? 60000 : 180000) || this.legBusy.has(key)) return had ?? null; this.legBusy.add(key);
    try {
      const past = await this.feed.daily(key, 8, pri), y = past.at(-1), c = this.marketDay && minuteOf(this.feed.now) >= OPEN ? await this.feed.contract(key, pri) : null;
      const l: Leg | null = c ? { ...c, oi: unwrap(c.oi, y?.[6] ?? 0), prevOi: y?.[6] ?? 0, at: Date.now(), today: true, byMinute: true } : y ? { ltp: y[4], vol: 0, oi: y[6], prevOi: past.at(-2)?.[6] ?? 0, at: Date.now(), t: y[0], today: false } : null, safe = l && this.legNext(key, l); this.legs.set(key, safe); return safe;
    } catch { return had ?? null; } finally { this.legBusy.delete(key); }
  }

  /** By default an expiry that is today or tomorrow is skipped, because option prices collapse fastest then. */
  private expiryOf(st: Stock, expiry?: string) { const soon = isoDay(dayOf(this.feed.now) + 2); return expiry && st.expiries.includes(expiry) ? expiry : (st.expiries.find((e) => e >= soon) ?? st.expiries.at(-1)!); }
  async options(symbol: string, expiry?: string) {
    const x = await this.slot(symbol), st = x.st; if (!st.expiries.length) return { empty: true as const, symbol }; const now = this.feed.now;
    const exp = this.expiryOf(st, expiry), spot = x.ltp, t = yearsTo(exp, now), list = (this.contracts[symbol + '|' + exp] ?? []).filter((c) => c[1] && c[2]);
    const near = [...list].sort((a, b) => Math.abs(a[0] - spot) - Math.abs(b[0] - spot)).slice(0, 17).sort((a, b) => a[0] - b[0]); this.chainKeys = near.flatMap((q) => [q[1]!, q[2]!]); this.chainUntil = Date.now() + 15000; this.show([symbol]);
    if (this.feed.token) { try { for (const r of await this.feed.chain(st, exp)) for (const o of [r.call_options, r.put_options]) if (o?.market_data) this.legs.set(o.instrument_key, this.legNext(o.instrument_key, { t: this.tradedAt(o.instrument_key, o.market_data.ltp ?? 0, o.market_data.volume ?? 0), ltp: o.market_data.ltp ?? 0, vol: o.market_data.volume ?? 0, oi: o.market_data.oi ?? 0, prevOi: o.market_data.prev_oi ?? 0, at: Date.now(), today: o.market_data.volume > 0, book: o.market_data.bid_price > 0 || o.market_data.ask_price > 0 ? { bid: o.market_data.bid_price ?? 0, ask: o.market_data.ask_price ?? 0, bidQty: o.market_data.bid_qty ?? 0, askQty: o.market_data.ask_qty ?? 0, at: now } : null })); } catch (e) { if (e instanceof TokenError) this.dropToken(e); } }
    else { const want = [...near].sort((a, b) => Math.abs(a[0] - spot) - Math.abs(b[0] - spot)).flatMap((c) => [c[1]!, c[2]!]); void pool(want, 8, async (k) => { await this.leg(k); }); await sleep(this.legs.has(want[0]) ? 0 : 900); }
    const rows = near.map(([strike, ck, pk]) => {
      const side = (key: string, call: boolean) => { const l = this.legs.get(key); if (!l) return null; const iv = impliedVol(l.ltp, spot, strike, t, call), g = iv ? value(spot, strike, t, iv, call) : null; return { key, ltp: r2(l.ltp), today: l.today || !this.marketDay || minuteOf(now) < OPEN, vol: l.vol, oi: l.oi, chg: l.oi - l.prevOi, iv: r2(iv * 100), delta: g ? r2(g.delta) : call ? (spot > strike ? 1 : 0) : spot < strike ? -1 : 0, theta: g ? r2(g.theta) : 0 }; };
      return { strike, call: side(ck!, true), put: side(pk!, false) };
    }), full = rows.filter((r) => r.call && r.put), atm = full.length ? full.reduce((a, r) => (Math.abs(r.strike - spot) < Math.abs(a.strike - spot) ? r : a)) : null;
    const coi = full.reduce((a, r) => a + r.call!.oi, 0), poi = full.reduce((a, r) => a + r.put!.oi, 0), top = (k: 'call' | 'put') => (full.length ? full.reduce((a, r) => (r[k]!.oi > a[k]!.oi ? r : a)).strike : 0);
    const daily = await this.feed.daily(st.key, 60).catch(() => [] as number[][]), rets = daily.slice(-21).map((c, i, a) => (i ? Math.log(c[4] / a[i - 1][4]) : 0)).slice(1), hv = Math.sqrt(rets.reduce((a, r) => a + r * r, 0) / Math.max(1, rets.length) * 252), move = atm ? atm.call!.ltp + atm.put!.ltp : 0;
    const reads = near.flatMap((q) => [q[1]!, q[2]!]).map((k) => this.legs.get(k)?.at ?? 0).filter(Boolean);
    return { empty: false as const, symbol, /** When the option price that waits longest was read, Indian clock. */ oldest: reads.length ? Math.min(...reads) + 330 * MIN : null, spot: r2(spot), lot: lotOf(st, exp), expiry: exp, expiries: st.expiries, days: Math.max(0, Math.ceil(t * 365)), loaded: rows.reduce((a, r) => a + (r.call ? 1 : 0) + (r.put ? 1 : 0), 0), want: rows.length * 2, rows, atm: atm?.strike ?? 0, pcr: coi ? r2(poi / coi) : 0, callWall: top('call'), putWall: top('put'), pain: full.length > 5 ? maxPain(full.map((r) => ({ strike: r.strike, callOi: r.call!.oi, putOi: r.put!.oi }))) : 0, move: r2(move), movePct: r2((move / spot) * 100), usualPct: r2(hv * Math.sqrt(t) * 0.8 * 100), iv: atm ? r2((atm.call!.iv + atm.put!.iv) / 2) : 0, hv: r2(hv * 100), /** The label of the chain follows the two options nearest to the price, which trade the most. */ fresh: atm ? [atm.call!, atm.put!].map((q) => this.legFresh(this.legs.get(q.key))).sort((a, b) => ORDER.indexOf(b) - ORDER.indexOf(a))[0] : ('none' as Fresh) };
  }

  proofView() {
    const rec = [...this.record.values()], P = this.active;
    return { ...P, plan: this.plan ?? TODAY_PROOF, own: !!this.own, testing: this.testing, error: this.testError, kinds: each((k) => { const v = P.kinds[k], mine = rec.filter((r) => r.kind === k); return { ...v, verdict: verdictOf(v), live: line(mine), liveRange: mine.length > 20 ? range(mine) : null }; }), liveDays: new Set(rec.map((r) => dayOf(r.time))).size };
  }
  /** Repeats the whole test in this browser, on prices it downloads itself. */
  async testHere(long = false) {
    if (this.testing) return; const n = this.slots.get('NIFTY'); if (!n?.s) throw new UserError('Prices are still loading.'); this.testing = 'Choosing stocks'; this.testError = null; const s = long ? { ...this.rules, testDays: 540, testStocks: 80 } : this.rules;
    try {
      const to = this.sessionDay - 1, from = to - s.testDays, picked = this.all.filter((x) => x.futKey && !x.isIndex).map((x) => ({ x, v: this.slots.get(x.symbol)?.s ? this.row(this.slots.get(x.symbol)!).turn : 0 })).sort((a, b) => b.v - a.v).slice(0, s.testStocks).map((p) => p.x), market = new Series(await this.feed.history(n.st.key, from, to, 0.5)), all: Setup[] = [], list: { symbol: string; s: Series }[] = []; let done = 0;
      await pool(picked, 4, async (st) => { const h = await this.feed.history(st.key, from, to, 0.5); if (h.t.length > 1000) { const x = new Series(h); list.push({ symbol: st.symbol, s: x }); all.push(...find(st.symbol, x, market, s)); } this.testing = `Testing past signals, ${++done} of ${picked.length} stocks${this.feed.gate.left < 160 ? '. Waiting for Upstox’s request limit, this can take up to 30 minutes' : ''}`; await sleep(0); });
      all.push(...leaders(list, s)); this.own = runProof(all, this.feed.now, picked.length); await save('proof2', this.own);
      const by = new Map(list.map((q) => [q.symbol, q.s])); this.plan = provePlan(all.filter((u) => by.has(u.symbol)).map((u) => ({ u, r: outcome(u, by.get(u.symbol)!, s) })), picked.length, iso(this.feed.now), { line, range, day: isoDay }); await save('plan1', this.plan);
    } catch (e) { this.testError = e instanceof UserError ? e.message : 'The test stopped with an unexpected error.'; if (!(e instanceof UserError)) console.error(e); } finally { this.testing = null; }
  }
  async useBuiltIn() { this.own = null; this.plan = null; await save('proof2', null); await save('plan1', null); }

  trades() { return this.book.view(); }

  // ---- The page Paper trades ----
  /** Every running paper trade with all its numbers, the ones that ended today, and how fresh the prices are. */
  paper() {
    const now = this.feed.now, today = dayOf(now), s = this.rules, day = this.book.day(now, s), per = s.brokerage, at = (l: Leg): Seen => ({ read: l.at + 330 * MIN, traded: l.today ? l.t : 0, fresh: this.legFresh(l), byMinute: l.byMinute });
    const open = this.book.open.sort((a, b) => b.opened - a.opened).map((t) => {
      const x = this.slots.get(t.symbol), legs = (t.legs ? t.legs.map((l) => l.key) : t.kind === 'STOCK' ? [] : [t.key]).map((k) => this.legs.get(k)).filter((l): l is Leg => !!l), seen: Seen = x ? this.seen(x) : { read: 0, traded: 0, fresh: 'none' };
      // The oldest part decides how old a strategy is
      const own = legs.length ? legs.map(at).sort((a, b) => a.read - b.read)[0] : t.kind === 'STOCK' ? null : { read: 0, traded: 0, fresh: 'none' as Fresh };
      return detail(t, { name: x?.st.name ?? t.symbol, bars: x?.s?.b ?? null, ltp: x?.ltp ?? 0, prev: x?.prev ?? 0, vol: x?.vol ?? 0, seen }, own, now, per, this.book.isBehind(t.id));
    });
    const over = this.book.list.filter((t) => t.closed !== null && dayOf(t.closed) === today).sort((a, b) => b.closed! - a.closed!).map((t) => ended(t, per)), sum = (l: { pnl: number }[]) => r2(l.reduce((a, t) => a + t.pnl, 0));
    return {
      now, open, over, market: this.open, live: this.ticks, token: !!this.feed.token, waiting: this.book.waiting, /** Seconds between two readings, and when the next one comes. */ every: this.tradePace, next: this.open && open.length && !this.ticks ? this.tradesAt + 330 * MIN + this.tradePace * 1000 : null,
      sum: { running: sum(open), closed: sum(over), used: r2(day.used), risk: r2(day.openRisk), capital: s.capital, trades: day.trades, max: day.max, maxOpen: day.maxOpen, limit: r2(day.limit), left: r2(day.left), block: day.block, all: this.book.list.filter((t) => t.closed !== null).length },
    };
  }
  /** The person wants the newest prices now. At most once in three seconds. */
  async refreshPaper() { if (Date.now() - this.tradesAt > 3000) await this.readTrades(true); }

  // ---- The pages Today, Swing and Long term ----
  private plan: PlanProof | null = null;
  /** True when a visitor without a login cannot open this site, or when it runs on this device only. */
  private isPrivate = false;
  private async checkPrivate() {
    const at = self.location; if (at.protocol === 'blob:' || at.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(at.hostname)) { this.isPrivate = true; return; }
    // Asked without cookies, the way a stranger would ask. A login page in between means that strangers are kept out.
    try { const r = await fetch(new URL('../favicon.svg?p' + Date.now(), at.href), { credentials: 'omit', redirect: 'manual', cache: 'no-store' }); this.isPrivate = r.type === 'opaqueredirect' || r.status === 401 || r.status === 403; } catch { this.isPrivate = false; }
  }
  /** Buy and sell calls are for the owner only, never for visitors of a public page. */
  get mayShow() { return !!this.feed.token || this.isPrivate; }
  readonly desk = new Desk({
    feed: this.feed, rules: () => this.rules, shares: () => this.all.filter((s) => s.futKey && !s.isIndex), nifty: () => this.all.find((s) => s.symbol === 'NIFTY') ?? null, now: () => this.feed.now, open: () => this.open,
    quote: (symbol) => { const x = this.slots.get(symbol); return x?.ltp ? { ltp: x.ltp, at: x.ltpAt, seen: this.seen(x) } : null; }, finished: (symbol) => this.finished(symbol), nextDay: (d) => this.nextDay(d), tell: (title, text, symbol) => { if (this.rules.signalAlerts) this.events.push({ title, text, symbol }); },
  });
  private nextDay(d: number) { for (let k = d + 1; ; k++) { const w = new Date(k * DAY).getUTCDay(); if (w > 0 && w < 6 && !this.closed[isoDay(k)]) return k; } }
  /** Today's candle of one share as a whole day, once the closing price is in. The Nifty only answers when nearly every share is ready too. */
  private finished(symbol: string): number[] | null {
    if (!this.marketDay || minuteOf(this.feed.now) < CLOSE + 10) return null; const whole = (x?: Slot) => !!x && x.today.t.length >= 70 && dayOf(x.today.t[0]) === this.day && minuteOf(x.at) >= CLOSE; const x = this.slots.get(symbol); if (!whole(x)) return null;
    if (symbol === 'NIFTY') { const f = [...this.slots.values()].filter((y) => y.st.futKey && !y.st.isIndex); if (f.filter(whole).length < f.length * 0.9) return null; }
    const b = x!.today; return [this.day * DAY, b.o[0], Math.max(...b.h), Math.min(...b.l), b.c[b.t.length - 1], b.v.reduce((a, v) => a + v, 0)];
  }
  /** The person's own trades are judged by the plan that is shown: two exits, not one. */
  private planOf(k: Kind) { return planVerdict(this.plan ?? TODAY_PROOF, k); }
  /** `practice` also shows the two best types when they lost in the test. The person has to ask for it. */
  todayView(practice = false) {
    if (!this.mayShow) return { locked: true as const }; const good = KINDS.filter((k) => this.planOf(k) !== 'loses'), show = new Set<Kind>(practice ? [...good, ...PRACTICE] : good);
    void this.desk.loadNews().catch(() => {}); const now = this.feed.now, m = minuteOf(now), day = this.sessionDay, n = this.slots.get('NIFTY')!, trading = this.open && day === this.day, held = this.holdAll, s = this.rules, book = this.book.day(now, s), vix = this.slots.get('VIX')?.ltp ?? 0;
    const groups = new Map<string, number[]>(); for (const x of this.fno) { const k = sectorOf(x.st.symbol); groups.set(k, [...(groups.get(k) ?? []), (x.ltp / x.prev - 1) * 100]); } const sector = (sym: string) => { const k = sectorOf(sym), a = groups.get(k); return a && a.length > 2 && k !== 'Others' ? { name: k, chg: a.reduce((p, q) => p + q, 0) / a.length } : null; };
    const cards = [...this.slots.values()].filter((x) => x.s && !x.st.isIndex).flatMap((x) => this.signals(x).filter((u) => dayOf(u.time) === day && show.has(u.kind)).map((u) => {
      const r = outcome(u, x.s!, s), { x1, x2 } = exitsOf(u), risk = Math.abs(u.entry - u.stop), ltp = x.ltp || u.entry, taken = this.book.list.some((t) => t.setupId === u.id), step = stepOf(u, r, ltp, now, trading ? this.hold(x) : null, taken), facts = factsOf(x.s!, n.s!, u.dir, sector(u.symbol)), qty = stockQty(s, u.entry, risk), v = (this.plan ?? TODAY_PROOF)!.kinds[u.kind]!;
      const cost = (to: number) => { const [b, z] = u.dir > 0 ? [u.entry, to] : [to, u.entry]; return bill('STOCK', b * qty, z * qty, s.brokerage).total + slippage('STOCK', b * qty, z * qty); }, sold = (x1 + x2) / 2;
      return {
        id: u.id, symbol: u.symbol, name: x.st.name, sector: sectorOf(u.symbol), kind: u.kind, label: NAMES[u.kind], dir: u.dir, time: iso(u.time), at: u.time, entry: r2(u.entry), lo: onTick(u.entry - NEAR * risk, 1), hi: onTick(u.entry + NEAR * risk, -1), stop: onTick(r.half ? u.entry : u.stop), x1: onTick(x1), x2: onTick(x2), ltp: r2(ltp), step, taken, half: r.half, seen: this.seen(x),
        pct: r2(r.netPct ?? u.dir * (ltp / u.entry - 1) * 100), over: r.netPct !== null, endAt: r.at && iso(r.at), qty, loss: qty ? r2(qty * risk + cost(u.stop)) : 0, gain: qty ? r2(qty * u.dir * (sold - u.entry) - cost(sold)) : 0, facts, rating: ratingOf(facts), verdict: this.planOf(u.kind), past: { n: v.last[0], win: v.last[1], avg: v.last[2] },
        fno: !!x.st.futKey, news: this.desk.newsOf(x.st.key)?.filter((q) => now - q.at < DAY).map((q) => ({ title: q.title, link: q.link, tone: q.tone, at: iso(q.at) }))[0] ?? null, hold: trading ? this.hold(x) : null,
      };
    }));
    const rank: Record<Step, number> = { 'Enter now': 0, Wait: 1, 'Old price': 2, Running: 3, 'Exit 1': 3, Missed: 5, 'Exit 2': 6, Entry: 6, Stop: 6, Time: 6 }, best = [...cards].sort((a, b) => rank[a.step] - rank[b.step] || b.rating - a.rating), why: string[] = [];
    if (this.marketDay && m < OPEN) why.push('The market opens at 9:15.'); else if (!this.marketDay) why.push(`The market is closed today${this.closed[isoDay(dayOf(now))] ? ` (${this.closed[isoDay(dayOf(now))]})` : ''}.`); else if (m >= CLOSE) why.push('The market is closed for today.'); else if (m < OPEN + 15) why.push('The first 15 minutes are left out. Prices jump around too much.'); else if (m >= 885) why.push('There are no new suggestions after 14:45.');
    if (held) why.push(held); if (vix >= 28) why.push(`India VIX is ${vix.toFixed(1)}. That is extreme fear, and stop losses jump.`); if (book.block) why.push(book.block);
    const live = why.length && trading && (held || vix >= 28) ? [] : trading ? best.filter((c) => c.step === 'Enter now' || c.step === 'Wait' || c.step === 'Old price') : [], five = (d: number) => live.filter((c) => c.dir === d).slice(0, 5), shown = [...five(1), ...five(-1)];
    if (!shown.length && !why.length) why.push('No signal fits right now.'); this.show(shown.map((c) => c.symbol));
    for (const c of shown) if (c.step === 'Enter now') this.desk.log({ id: 'today:' + c.id, tab: 'today', symbol: c.symbol, dir: c.dir, label: c.label, price: c.entry, stop: c.stop, x1: c.x1, x2: c.x2, from: c.at });
    this.endToday();
    return {
      locked: false as const, open: trading, day: isoDay(day), why, vix: r2(vix), nifty: { ltp: r2(n.ltp), chg: r2((n.ltp / n.prev - 1) * 100) }, capital: s.capital, buys: five(1), sells: five(-1), running: best.filter((c) => c.step === 'Running' || c.step === 'Exit 1'), done: best.filter((c) => c.over || c.step === 'Stop' || c.step === 'Exit 2').sort((a, b) => (a.time < b.time ? 1 : -1)), missed: trading ? best.filter((c) => c.step === 'Missed') : [],
      watch: trading && m >= OPEN + 15 ? [] : this.toWatch(), record: this.desk.record('today'), proof: this.plan ?? TODAY_PROOF, /** Types that passed, and whether anything is shown for practice only. */ good: good.length, practice: practice && PRACTICE.some((k) => this.planOf(k) === 'loses'),
    };
  }
  /** Finishes the record of earlier suggestions, also of days on which the site was closed too early. */
  private endToday() {
    for (const c of this.desk.openCalls('today')) { const x = this.slots.get(c.symbol); if (!x?.s || !c.from) continue; const r = outcome({ entry: c.price, stop: c.stop, target: c.x2, dir: c.dir, time: c.from } as Setup, x.s, this.rules); if (r.netPct !== null) this.desk.close(c, r.at!, r.end, r.netPct); }
  }
  /** Shares that stood out in the last session, for the time before the first suggestions. */
  private toWatch() {
    return this.fno.map((x) => ({ x, r: this.row(x) })).filter((q) => q.r.vol >= 1.5 && Math.abs(q.r.chg) >= 1.5).sort((a, b) => b.r.vol * Math.abs(b.r.chg) - a.r.vol * Math.abs(a.r.chg)).slice(0, 8)
      .map(({ x, r }) => { const s = x.s!, i = s.n - 1; return { symbol: r.symbol, name: r.name, chg: r.chg, vol: r.vol, ltp: r.ltp, high: r2(s.dhi[i]), low: r2(s.dlo[i]), near: r.rng >= 80 ? 'high' : r.rng <= 20 ? 'low' : 'middle' }; });
  }
  private guard<T>(f: () => T): T | { locked: true } { return this.mayShow ? f() : { locked: true }; }
  swingView(practice = false) { return this.guard(() => { const v = this.desk.swing(practice, this.book.list.filter((t) => t.swing).map((t) => ({ ...t, pnl: this.book.pnl(t) }))); if (v.ready) this.show([...v.buys, ...v.sells].filter((c) => c.step !== 'Missed').map((c) => c.symbol)); return { locked: false as const, ...v }; }); }
  /** A call of the Swing page turned into an order: shares for a buy, one lot of futures for a sale, because only futures can be sold first and kept overnight. */
  private async swingOrder(id: string) {
    if (!this.mayShow) throw new UserError('Add your token in Settings first.'); const c = this.desk.pick(id); if (!c) throw new UserError('That call is no longer listed.');
    const { x, lost } = c, st = c.st, s = this.rules, now = this.feed.now, under = await this.dealPrice(st.key, st.symbol), lo = onTick(x.lo, 1), hi = onTick(x.hi, -1), stop = onTick(x.stop), x1 = onTick(x.x1);
    let until = dayOf(now); for (let i = 1; i < PLAN[x.rule].days; i++) until = this.nextDay(until);
    const base = { symbol: st.symbol, dir: x.dir, isIndex: false, under, stop, target: onTick(x.x2), x1, lost, overnight: true }, meta = { id, underKey: st.key, setup: `Swing, ${RULE_NAME[x.rule].toLowerCase()}`, x1 };
    const why = [this.book.list.some((t) => t.setupId === id) ? 'You already took this call.' : null, dayOf(now) !== this.nextDay(x.day) ? `This call is for ${dateText(this.nextDay(x.day), { weekday: 'short', day: 'numeric' })}.` : under < lo || under > hi ? (x.dir * (under - (x.dir > 0 ? hi : lo)) > 0 ? 'The price has run away from the entry range. Do not chase it.' : 'The price is outside the entry range now. Wait for it.') : null, x.dir * (under - stop) <= 0 ? 'The price is already past the stop loss.' : null];
    if (x.dir > 0) return { why, until, o: { ...base, kind: 'STOCK' as const, label: `${st.symbol} shares`, lot: 1, qty: this.desk.fits(under, stop, this.book.standing(now, s).used), entry: under } as Order, meta: { ...meta, key: st.key, until } };
    // The contract must live as long as the trade may. When none does, the trade ends with the contract
    const ends = (d?: string) => dayOf(Date.parse((d ?? isoDay(until)) + 'T00:00:00Z')), next = ends(st.futEnds) < until && st.futNext, key = next ? st.futNext! : st.futKey!, day = next ? st.futNextEnds : st.futEnds, lot = lotOf(st, day); until = Math.min(until, ends(day));
    return { why, until, o: { ...base, kind: 'FUT' as const, label: `${st.symbol} futures${day ? ' of ' + dateText(ends(day)) : ''}, 1 lot`, lot, qty: lot, entry: await this.dealPrice(key, `The ${st.symbol} future`) } as Order, meta: { ...meta, key, until } };
  }
  async checkSwing(id: string) { const { o, why, until } = await this.swingOrder(id); return { ...this.judge(o, why), until: isoDay(until) }; }
  async takeSwing(id: string) { if (!this.open) throw new UserError('The market is closed.'); const { o, why, meta } = await this.swingOrder(id), err = why.find((w) => w) ?? this.book.put(o, meta, this.feed.now, this.rules); if (err) throw new UserError(err); }
  longView() { return this.guard(() => ({ locked: false as const, ...this.desk.long() })); }
  share(symbol: string) { return this.guard(() => ({ locked: false as const, ...this.desk.share(symbol) })); }

  // ---- Backup ----
  private static KEEP = ['rules2', 'trades2', 'watch', 'alerts', 'record3', 'calls1', 'own1', 'lock'];
  /** Everything the person made, as one file. The token is left out on purpose. */
  async backup() { const data: Record<string, unknown> = {}; for (const k of Scanner.KEEP) { const v = await load<unknown>(k); if (v !== undefined) data[k] = k === 'rules2' ? { ...(v as Rules), token: '' } : v; } return { app: 'fno-radar', made: iso(this.feed.now), data }; }
  async restore(file: { app?: string; data?: Record<string, unknown> }) {
    if (file?.app !== 'fno-radar' || typeof file.data !== 'object' || !file.data) throw new UserError('This is not a backup of FNO Radar.'); const d = file.data;
    for (const k of ['trades2', 'watch', 'alerts', 'record3', 'calls1', 'own1']) if (d[k] !== undefined && !Array.isArray(d[k])) throw new UserError('This backup is damaged, so nothing was changed.');
    const rules = d.rules2 ? ({ ...DEFAULTS, ...(d.rules2 as Rules), token: this.rules.token } as Rules) : this.rules; if (validate(rules)) throw new UserError('This backup is damaged, so nothing was changed.');
    for (const k of Scanner.KEEP) if (k !== 'rules2' && d[k] !== undefined) await save(k, d[k]); await save('rules2', rules);
  }

  // ---- Opening and closing a paper trade ----
  /** A price fit to trade on: read this moment, and really traded a short time ago. While the market is shut the last price is used, only to show the sums. */
  private async dealPrice(key: string, what: string, age = ENTRY_AGE): Promise<number> {
    const own = [...this.slots.values()].find((q) => q.st.key === key), far = (px: number) => new UserError(`${what}: Upstox just sent ${px.toFixed(2)}, far from the last price. Nothing was done. Try again in a moment.`);
    if (!(own ? this.open : this.foOpen)) { const x = own, p = x ? x.ltp : (await this.leg(key))?.ltp; if (!p) throw new UserError(`${what} has no price yet.`); return p; }
    let c: Awaited<ReturnType<Feed['contract']>>; try { c = await this.feed.contract(key, 0, 1); } catch (e) { if (!(e instanceof UserError)) console.error(e); throw new UserError(`${what}: a fresh price could not be read, so nothing was done. Try again in a moment.`); }
    if (!c) throw new UserError(`${what} has not traded today, so there is no fair price for it.`);
    const old = this.feed.now - c.t; if (old > age) throw new UserError(`${what} last traded ${ago(old)} ago. That price is too old to trade on.`);
    const had = this.legs.get(key); if (own) { this.price(own, c.ltp, c.t); if (own.odd) throw far(c.ltp); } else { const l = this.legNext(key, { ltp: c.ltp, vol: c.vol, oi: had?.oi ?? c.oi, prevOi: had?.prevOi ?? 0, at: Date.now(), t: c.t, today: true, byMinute: true }); this.legs.set(key, l); if (l.odd) throw far(c.ltp); }
    return c.ltp;
  }
  /** One trade idea turned into an order: fresh prices, the lot of its expiry, and a size that fits the risk limit. */
  private async order(x: Slot, u: Setup, kind: string, expiry?: string) {
    const st = x.st, s = this.rules, now = this.feed.now, under = await this.dealPrice(st.key, st.symbol), day = this.book.standing(now, s), i = x.s ? x.s.n - 1 : 0, usual = x.s?.adr[i];
    const base = { symbol: st.symbol, dir: u.dir, isIndex: st.isIndex, under, stop: u.stop, target: u.target, usual, lost: !u.id.startsWith('own-') && this.verdict(u.kind) === 'loses' }, setup = u.id.startsWith('own-') ? 'Own idea' : NAMES[u.kind];
    if (kind === 'STOCK' && !st.isIndex) return { o: { ...base, kind: 'STOCK' as const, label: `${st.symbol} shares`, lot: 1, qty: stockQty(s, under, Math.abs(under - u.stop), day.used), entry: under } as Order, meta: { id: u.id, key: st.key, underKey: st.key, setup } };
    if (kind === 'FUT' && st.futKey) return { o: { ...base, kind: 'FUT' as const, label: `${st.symbol} futures, 1 lot`, lot: st.lot, qty: st.lot, entry: await this.dealPrice(st.futKey, `The ${st.symbol} future`) } as Order, meta: { id: u.id, key: st.futKey, underKey: st.key, setup } };
    if (kind === 'OPT' && st.expiries.length) {
      const exp = this.expiryOf(st, expiry), call = u.dir > 0, c = (this.contracts[st.symbol + '|' + exp] ?? []).filter((q) => q[1] && q[2]).sort((a, b) => Math.abs(a[0] - under) - Math.abs(b[0] - under))[0], key = call ? c?.[1] : c?.[2]; if (!key) throw new UserError('No options for this expiry.');
      const name = `${st.symbol} ${c[0]} ${call ? 'CE' : 'PE'}`, entry = await this.dealPrice(key, name), years = yearsTo(exp, now), lot = lotOf(st, exp);
      return { o: { ...base, kind: 'OPT' as const, label: `${name}, 1 lot`, lot, qty: lot, entry, option: { strike: c[0], call, iv: impliedVol(entry, under, c[0], years, call), years }, days: dayOf(Date.parse(exp + 'T00:00:00Z')) - dayOf(now) } as Order, meta: { id: u.id, key, underKey: st.key, setup } };
    }
    throw new UserError('That trade type is not available here.');
  }
  /** What the person sees before a trade opens. Reasons that come from the moment go first. */
  private judge(o: Order, first: (string | null)[] = []): Check & { at: string } {
    const c = this.book.check(o, this.feed.now, this.rules), m = minuteOf(this.feed.now), shut = !this.open || (o.kind !== 'MULTI' && !o.overnight && m >= SQUARE_OFF) ? 'The market is closed for new trades. These sums use the last price.' : null;
    return { ...c, blocks: [shut, ...first, ...c.blocks].filter((b): b is string => !!b), at: iso(this.feed.now) };
  }
  private signal(id: string) { const x = [...this.slots.values()].find((s) => this.signals(s).some((u) => u.id === id)), u = x && this.signals(x).find((v) => v.id === id); if (!x || !u) throw new UserError('That signal is no longer listed.'); return { x, u }; }
  private async mine(symbol: string, dir: 1 | -1, stop: number, target: number) {
    const x = await this.slot(symbol); if (!(stop > 0)) throw new UserError('Type a stop price.'); if (!(target > 0)) target = dir * Infinity;
    if (dir * (x.ltp - stop) <= 0) throw new UserError(dir > 0 ? 'For a buy, the stop must be below the price.' : 'For a sell, the stop must be above the price.'); if (dir * (target - x.ltp) <= 0) throw new UserError(dir > 0 ? 'For a buy, the target must be above the price.' : 'For a sell, the target must be below the price.');
    return { x, u: { id: 'own-' + Math.random().toString(36).slice(2, 10), symbol, kind: 'trend', time: this.feed.now, dir, score: 0, entry: x.ltp, stop, target, status: 'Open', exitTime: null, netR: null } as Setup };
  }
  async checkTake(id: string, kind: string, expiry?: string) { const { x, u } = this.signal(id), { o } = await this.order(x, u, kind, expiry); return this.judge(o, [this.book.past(u, o.under), this.hold(x)]); }
  /** A suggestion of the Today page: bought or sold as shares, with the two exits it was tested with, and only while its entry range holds. */
  private idea(id: string) {
    if (!this.mayShow) throw new UserError('Add your token in Settings first.'); const { x, u } = this.signal(id); if ((this.planOf(u.kind) === 'loses' && !PRACTICE.includes(u.kind)) || x.st.isIndex) throw new UserError('That suggestion is no longer listed.');
    const { x1, x2 } = exitsOf(u); return { x, u: { ...u, target: x2 }, x1, late: (px: number) => { const step = stepOf(u, outcome(u, x.s!, this.rules), px, this.feed.now, null, false); return step === 'Enter now' ? null : step === 'Wait' ? 'The price is outside the entry range now. Wait for it.' : 'It is too late for this one. Do not chase it.'; } };
  }
  async checkIdea(id: string) { const { x, u, x1, late } = this.idea(id), { o } = await this.order(x, u, 'STOCK'); return this.judge({ ...o, x1, lost: this.planOf(u.kind) === 'loses' }, [this.book.past(u, o.under), this.hold(x), late(o.under)]); }
  async takeIdea(id: string) {
    if (!this.open) throw new UserError('The market is closed for new intraday trades.'); const { x, u, x1, late } = this.idea(id), { o, meta } = await this.order(x, u, 'STOCK');
    const err = this.book.past(u, o.under) ?? this.hold(x) ?? late(o.under) ?? this.book.put({ ...o, x1 }, { ...meta, x1 }, this.feed.now, this.rules); if (err) throw new UserError(err);
  }
  async take(id: string, kind: string, expiry?: string) { const { x, u } = this.signal(id); await this.enter(x, u, kind, expiry, true); }
  async checkOwn(symbol: string, kind: string, dir: 1 | -1, stop: number, target: number) { const { x, u } = await this.mine(symbol, dir, stop, target), { o } = await this.order(x, u, kind); return this.judge(o, [this.book.past(u, o.under)]); }
  /** A paper trade on the person's own idea, in any stock. */
  async takeOwn(symbol: string, kind: string, dir: 1 | -1, stop: number, target: number) { const { x, u } = await this.mine(symbol, dir, stop, target); await this.enter(x, u, kind); }
  private async enter(x: Slot, u: Setup, kind: string, expiry?: string, signal = false) {
    if (!this.open) throw new UserError('The market is closed for new intraday trades.');
    const { o, meta } = await this.order(x, u, kind, expiry), err = this.book.past(u, o.under) ?? (signal ? this.hold(x) : null) ?? this.book.put(o, meta, this.feed.now, this.rules); if (err) throw new UserError(err);
  }
  /** Getting out needs a price from today too, but a quieter one will do. */
  async closeTrade(id: string) {
    const t = this.book.open.find((q) => q.id === id); if (!t) return; if (!(t.kind === 'STOCK' ? this.open : this.foOpen)) throw new UserError('The market is closed. You can close this trade when it opens.');
    const px = new Map<string, number>(); await Promise.all((t.legs ? t.legs.map((l) => [l.key, `${t.symbol} ${l.strike} ${l.call ? 'CE' : 'PE'}`]) : [[t.key, t.label]]).map(async ([key, what]) => px.set(key, await this.dealPrice(key, what, EXIT_AGE))));
    this.book.close(id, this.feed.now, (key) => px.get(key)!);
  }
  /** Stops new paper trades: until the person unlocks it, or for the rest of today. Open trades keep their stops and can still be closed. */
  async lock(today: boolean) { const now = this.feed.now; await this.book.setLock({ at: now, until: today ? dayOf(now) + 1 : null }); }
  async unlock() { const l = this.book.lock; if (l && l.until !== null && dayOf(this.feed.now) < l.until) throw new UserError('You locked trading for the rest of today. It opens again tomorrow.'); await this.book.setLock(null); }

  async star(symbol: string) { if (!this.watch.delete(symbol)) { this.watch.add(symbol); void this.slot(symbol).catch(() => {}); } await save('watch', [...this.watch]); }
  async addAlert(symbol: string, price: number) { const x = await this.slot(symbol); if (!(price > 0)) throw new UserError('Type the price to watch for.'); if (this.alerts.length >= 50) throw new UserError('Remove an old alert first. The limit is 50.'); this.alerts.unshift({ id: Math.random().toString(36).slice(2, 9), symbol, above: price >= x.ltp, price, done: null }); await save('alerts', this.alerts); }
  async dropAlert(id: string) { this.alerts = this.alerts.filter((a) => a.id !== id); await save('alerts', this.alerts); }

  /** A random past day of one stock, for practice without knowing how it ends. */
  async replay(symbol: string) {
    const x = await this.slot(symbol), s = x.s!, days = [...new Set([...s.b.t].map(dayOf))].slice(3, -1); if (days.length < 5) throw new UserError('Not enough history for practice with this stock.');
    const d = days[Math.floor(Math.random() * days.length)], a = lower(s.b.t, d * DAY), z = lower(s.b.t, (d + 1) * DAY); let p = a - 1; while (p > 0 && s.barOfDay[p] > 0) p--;
    return { symbol, day: isoDay(d), start: a - p + 3, bars: Array.from({ length: z - p }, (_, i) => { const k = p + i; return { t: s.b.t[k] / 1000, o: s.b.o[k], h: s.b.h[k], l: s.b.l[k], c: s.b.c[k], v: s.b.v[k], vwap: r2(s.vwap[k]) }; }), pdh: r2(s.pdh[a]), pdl: r2(s.pdl[a]), costPct: this.rules.costPct };
  }
}

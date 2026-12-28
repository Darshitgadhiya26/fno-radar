import { tradedBy } from './health';
import { Depth, LogKind, goodCandle } from './quality';
import { Bars, DAY, MIN, Quote, Stock, UserError, dayOf, days, emptyBars, isoDay, istNow, join, pack, sleep } from './core';
import { Lists, fetchLists } from './lists';
import { load, save } from './store';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const API = 'https://api.upstox.com';
export class TokenError extends UserError {}

/**
 * Live NSE prices straight from Upstox to this browser. Candles need no login.
 * With the free read-only Analytics Token it also gets every tick, all quotes and the full option chain. It can never place an order.
 */
export class Feed {
  // Upstox allows 50 a second, 500 a minute and 2000 per 30 minutes. Stay under all three.
  readonly gate = new Gate([[24, 1000], [450, MIN], [1900, 30 * MIN]]);
  constructor(public token: string) {}
  get now() { return istNow(); }

  /** For Data Health: when an answer last came, what went wrong last, and how the live connection is doing. Clock times of this device. */
  okAt = 0; failed: { at: number; text: string } | null = null; link: Link = { state: 'off', tries: 0, retryAt: 0, heardAt: 0, restarts: 0 }; /** How far this device's clock is ahead of the exchange's, in ms. */ skew: number | null = null;
  /** How long the last answers took, in ms, and what the exchange says about each segment. `note` writes the diary of Data Health. */
  times: number[] = []; status: Record<string, string> = {}; note: (kind: LogKind, text: string) => void = () => {}; /** The first answer after a failure. Everything that failed meanwhile is read again at once. */ back: () => void = () => {};

  /** pri 0 = the person is waiting, or an open paper trade, 0.4 = prices on the screen, 0.5 = a test they started or daily prices, 1 = scanner. */
  private async get(path: string, pri = 1, auth = false): Promise<Json> {
    for (let attempt = 0; ; attempt++) {
      await this.gate.wait(pri); let res: Response; const from = Date.now();
      try { res = await fetch(API + path, { headers: { accept: 'application/json', ...(auth ? { authorization: 'Bearer ' + this.token } : {}) }, signal: timeout(20000) }); }
      catch { if (attempt >= 2) { const text = await this.why(); this.fail(text); throw new UserError(text); } await sleep(1500 * (attempt + 1)); continue; }
      if (res.ok) { const d = (await res.json()).data, broken = this.failed && this.failed.at > this.okAt; this.okAt = Date.now(); this.times.push(this.okAt - from); if (this.times.length > 60) this.times.shift(); if (broken) { this.note('connection', 'Prices are coming in again.'); this.back(); } return d; }
      if (res.status === 401 && auth) throw new TokenError('Upstox did not accept the token. Generate a new Analytics Token and paste it in Settings.');
      if ((res.status === 429 || res.status >= 500) && attempt < 3) { if (res.status === 429) { this.gate.pause(20000); this.note('connection', 'Upstox asked to slow down. No requests for 20 seconds.'); } await sleep(4000 * (attempt + 1)); continue; }
      this.fail(`Upstox returned error ${res.status}.`);
      if (res.status === 429 || res.status === 403) { this.trouble = 'refused'; throw new UserError(REFUSED + ` (Error ${res.status}.)`); }
      throw new UserError(`The price service returned error ${res.status}.`);
    }
  }

  private fail(text: string) { this.failed = { at: Date.now(), text }; this.note('connection', text); }
  /** What went wrong the last time a request got no answer. */
  trouble: 'offline' | 'refused' | 'unreachable' | null = null; private asked = 0; private reason: Promise<string> | null = null;
  /** The browser hides the cause of a failed request. A second one that ignores the answer tells whether the server is there at all. */
  private why() {
    if (!this.reason || Date.now() - this.asked > 15000) { this.asked = Date.now(); this.reason = (async () => {
      if (navigator.onLine === false) { this.trouble = 'offline'; return 'You are offline. Prices start again when the internet is back.'; }
      try { await fetch(API + '/v2/market/holidays', { mode: 'no-cors', cache: 'no-store', signal: timeout(12000) }); this.trouble = 'refused'; return REFUSED; }
      catch { this.trouble = 'unreachable'; return 'Upstox, the price service, could not be reached. A weak signal, an ad blocker, a VPN, private DNS or the mobile network can cause this. Switch between Wi-Fi and mobile data to find out.'; }
    })(); }
    return this.reason;
  }

  async lists(): Promise<Lists> {
    const day = isoDay(dayOf(this.now)), old = await load<{ day: string; lists: Lists }>('lists3'); if (old?.day === day) return old.lists;
    try { const lists = await fetchLists(day); await save('lists3', { day, lists }); return lists; } catch { if (old) return old.lists; throw new UserError('The NSE stock list did not load. Check your internet. If you opened this inside another app, open it in Chrome instead, because previews block live prices.'); }
  }

  async holidays(): Promise<Record<string, string>> {
    const year = isoDay(dayOf(this.now)).slice(0, 7), old = await load<{ year: string; list: Record<string, string> }>('holidays'); if (old?.year === year) return old.list;
    try { const list: Record<string, string> = {}; for (const h of await this.get('/v2/market/holidays')) if (h.closed_exchanges?.includes('NSE')) list[h.date] = h.description; await save('holidays', { year, list }); return list; } catch { return old?.list ?? {}; }
  }

  /** Past candles never change, so each is downloaded once and kept in the browser. */
  async history(key: string, from: number, to: number, pri = 1): Promise<Bars> {
    const id = 'c2:' + key, old = await load<{ from: number; to: number; bars: Bars }>(id); let { from: a, to: b, bars } = old ?? { from, to: from - 1, bars: emptyBars() };
    // Left unopened for a long time: start again instead of keeping a hole
    if (from > b + 1) { bars = emptyBars(); a = from; b = from - 1; }
    if (from < a) { bars = join(await this.fetchDays(key, from, a - 1, pri), bars); a = from; }
    if (to > b) { bars = join(bars, await this.fetchDays(key, b + 1, to, pri)); b = to; }
    if (!old || a !== old.from || b !== old.to) await save(id, { from: a, to: b, bars });
    return days(bars, from, to);
  }
  /** The same candles without asking anyone, or null when some are not in this browser yet. */
  async saved(key: string, from: number, to: number): Promise<Bars | null> { const old = await load<{ from: number; to: number; bars: Bars }>('c2:' + key); return old && old.from <= from && old.to >= to ? days(old.bars, from, to) : null; }
  private async fetchDays(key: string, from: number, to: number, pri: number) {
    const all: number[][] = []; // at most one month per call for 5-minute candles
    for (let a = from; a <= to; a += 28) all.push(...rows(await this.get(`/v3/historical-candle/${encodeURIComponent(key)}/minutes/5/${isoDay(Math.min(a + 27, to))}/${isoDay(a)}`, pri)));
    return pack(all);
  }
  /** Today's candles. The last one may still be forming. */
  async today(key: string, pri = 1, minutes = 5) { return pack(rows(await this.get(`/v3/historical-candle/intraday/${encodeURIComponent(key)}/minutes/${minutes}`, pri))); }
  /** Last trade of anything, when it happened, today's volume and open interest. Null when it has not traded today. One-minute candles date the trade best. */
  async contract(key: string, pri = 0, minutes = 5): Promise<{ ltp: number; vol: number; oi: number; t: number } | null> {
    const now = this.now, c = (((await this.get(`/v3/historical-candle/intraday/${encodeURIComponent(key)}/minutes/${minutes}`, pri))?.candles ?? []) as Json[]).filter((x) => sound(x)); if (!c.length) return null;
    c.sort((a, b) => (a[0] < b[0] ? 1 : -1)); return { ltp: c[0][4], vol: c.reduce((s, x) => s + x[5], 0), oi: c[0][6] ?? 0, t: tradedBy(stamp(c[0][0]), minutes, now) };
  }
  private daily_ = new Map<string, Promise<number[][]>>();
  /** Daily candles [time, open, high, low, close, volume, open interest], oldest first, without today. */
  daily(key: string, back: number, pri = 0): Promise<number[][]> {
    const to = dayOf(this.now) - 1, id = key + to + '/' + back; let p = this.daily_.get(id);
    if (!p) { p = this.dailyRows(key, to - back, to, pri); this.daily_.set(id, p); p.catch(() => this.daily_.delete(id)); }
    return p;
  }
  /** The same without remembering it, for long periods of many stocks. One call may cover ten years. */
  async dailyRows(key: string, from: number, to: number, pri: number): Promise<number[][]> {
    const d = await this.get(`/v3/historical-candle/${encodeURIComponent(key)}/days/1/${isoDay(to)}/${isoDay(from)}`, pri);
    return ((d?.candles ?? []) as Json[]).filter((c) => sound(c)).map((c) => [stamp(c[0]), +c[1], +c[2], +c[3], +c[4], +c[5], +(c[6] ?? 0)]).sort((a, b) => a[0] - b[0]);
  }

  // ---- With the free token ----
  /** One small request, to tell the person right away when a token does not work. */
  async tryToken(token: string) { const old = this.token; this.token = token; try { await this.get('/v2/market-quote/quotes?instrument_key=' + encodeURIComponent('NSE_INDEX|Nifty 50'), 0, true); } catch (e) { this.token = old; throw e; } }
  async quotes(keys: string[], pri = 0) {
    const r = new Map<string, Quote & { t: number; vol: number; avg: number; buy: number; sell: number; open: number; high: number; low: number; depth: Depth | null; band: [number, number] | null }>(), at = this.now, side = (q: Json, k: 'buy' | 'sell') => q.depth?.[k]?.[0] ?? {};
    for (let i = 0; i < keys.length; i += 450) for (const q of Object.values<Json>((await this.get('/v2/market-quote/quotes?instrument_key=' + keys.slice(i, i + 450).map(encodeURIComponent).join(','), pri, true)) ?? {}))
      if (q?.last_price > 0 && q.instrument_token) r.set(q.instrument_token, { t: +q.last_trade_time > 0 ? +q.last_trade_time + 330 * MIN : 0, ltp: q.last_price, prev: q.last_price - (q.net_change ?? 0), oi: q.oi ?? 0, vol: q.volume ?? 0, avg: q.average_price ?? 0, buy: q.total_buy_quantity ?? 0, sell: q.total_sell_quantity ?? 0, open: q.ohlc?.open ?? 0, high: q.ohlc?.high ?? 0, low: q.ohlc?.low ?? 0, depth: side(q, 'buy').price > 0 || side(q, 'sell').price > 0 ? { bid: +side(q, 'buy').price || 0, ask: +side(q, 'sell').price || 0, bidQty: +side(q, 'buy').quantity || 0, askQty: +side(q, 'sell').quantity || 0, at } : null, band: q.lower_circuit_limit > 0 && q.upper_circuit_limit > q.lower_circuit_limit ? [q.lower_circuit_limit, q.upper_circuit_limit] : null });
    return r;
  }
  /** Company data and news. A company without data is normal, so these answers never count as a broken connection. */
  private async quiet(path: string, pri: number): Promise<Json> { const f = this.failed, t = this.trouble; try { return await this.get(path, pri, true); } catch (e) { this.failed = f; this.trouble = t; throw e; } }
  /** Asks once whether this browser may read a path at all. The answer's number, or 0 when the browser gets none. */
  async reach(path: string) { try { return (await fetch(API + path, { headers: { accept: 'application/json', authorization: 'Bearer ' + (this.token || 'none') }, signal: timeout(15000) })).status; } catch { return 0; } }
  company(isin: string, part: string, pri = 1.5) { return this.quiet(`/v2/fundamentals/${encodeURIComponent(isin)}/${part}`, pri); }
  news(keys: string[], pri = 1.5) { return this.quiet(`/v2/news?category=instrument_keys&page_size=100&instrument_keys=${keys.map(encodeURIComponent).join(',')}`, pri); }
  chain(s: Stock, expiry: string) { return this.get(`/v2/option/chain?instrument_key=${encodeURIComponent(s.key)}&expiry_date=${expiry}`, 0, true) as Promise<Json[]>; }

  /**
   * Every trade as it happens, over one connection that Upstox keeps open. Returns a function that stops it.
   * `busy` says whether trades should be coming in: a connection that stays silent then is dead, even if the browser calls it open.
   * `want` on the returned function changes what is sent while it runs: every trade of `all`, and for `near` also buyer, seller, volume and Greeks.
   */
  stream(keys: string[], tick: (t: Tick) => void, state: (on: boolean) => void, busy: () => boolean) {
    let ws: WebSocket | null = null, stop = false, timer: ReturnType<typeof setTimeout> | undefined, openedAt = 0, base = new Set(keys), close = new Set<string>(); const send = (method: string, mode: string, list: string[]) => { for (let i = 0; i < list.length; i += 500) ws?.send(new TextEncoder().encode(JSON.stringify({ guid: `fno-${method}-${mode}-${i}`, method, data: { mode, instrumentKeys: list.slice(i, i + 500) } }))); };
    const link = this.link = { state: 'connecting', tries: 0, retryAt: 0, heardAt: 0, restarts: 0 } as Link;
    const go = async () => {
      if (stop) return; link.state = 'connecting';
      try {
        const d = await this.get('/v3/feed/market-data-feed/authorize', 0, true), url = d?.authorized_redirect_uri ?? d?.authorizedRedirectUri; if (!/^wss:\/\/[\w.-]+\.upstox\.com\//.test(url ?? '')) throw new Error('no stream address'); if (stop) return;
        const mine = (ws = new WebSocket(url)); ws.binaryType = 'arraybuffer';
        ws.onopen = () => { openedAt = link.heardAt = Date.now(); link.state = 'on'; if (ws === mine) { send('sub', 'ltpc', [...base].filter((k) => !close.has(k))); send('sub', 'full', [...close]); } this.note('connection', 'Trade-by-trade connection is on.'); state(true); };
        ws.onmessage = (e) => {
          if (!(e.data instanceof ArrayBuffer)) return; const m = readFeed(new Uint8Array(e.data)); link.heardAt = Date.now(); if (m.now) this.skew = link.heardAt - m.now; Object.assign(this.status, m.status);
          if (link.heardAt - openedAt > 10000) link.tries = 0; // only a connection that lasts counts as a good one
          for (const t of m.ticks) tick(t);
        };
        ws.onclose = () => { if (ws === mine) { state(false); again(); } };
      } catch (e) { state(false); if (e instanceof TokenError) link.state = 'off'; else again(); }
    };
    // 3, 6, 12, 24, 48 and then 60 seconds, a little uneven so that many devices never knock at the same moment
    const again = () => { if (stop) return; const wait = Math.min(60000, 3000 * 2 ** link.tries++) * (0.85 + Math.random() * 0.3); link.state = 'waiting'; link.restarts++; this.note('connection', 'Trade-by-trade connection broke. It connects again by itself.'); link.retryAt = Date.now() + wait; clearTimeout(timer); timer = setTimeout(go, wait); };
    const pulse = setInterval(() => { if (link.state === 'on' && busy() && Date.now() - link.heardAt > 30000) { const dead = ws; ws = null; dead?.close(); state(false); again(); } }, 5000);
    const want = (all: string[], near: string[]) => {
      const was = { base, close }; close = new Set(near); base = new Set([...all, ...near]); if (link.state !== 'on' || !ws) return;
      const fresh = [...base].filter((k) => !was.base.has(k)), had = [...base].filter((k) => was.base.has(k));
      send('unsub', 'ltpc', [...was.base].filter((k) => !base.has(k))); send('sub', 'ltpc', fresh.filter((k) => !close.has(k))); send('sub', 'full', fresh.filter((k) => close.has(k)));
      send('change_mode', 'full', had.filter((k) => close.has(k) && !was.close.has(k))); send('change_mode', 'ltpc', had.filter((k) => !close.has(k) && was.close.has(k)));
    };
    void go(); return Object.assign(() => { stop = true; clearTimeout(timer); clearInterval(pulse); link.state = 'off'; const w = ws; ws = null; w?.close(); }, { want });
  }
}
export interface Link { state: 'off' | 'connecting' | 'on' | 'waiting'; tries: number; /** This device's clock. */ retryAt: number; heardAt: number; restarts: number }
/** `t` is when the trade happened, in Indian time, or 0 when the message does not say. */
export interface Tick { key: string; ltp: number; prev: number; t: number; more?: More }
/** What the full mode adds. Zero means that the message did not say. */
export interface More { bid: number; ask: number; bidQty: number; askQty: number; avg: number; vol: number; oi: number; iv: number; delta: number; theta: number; gamma: number; vega: number; rho: number }
export type Stream = (() => void) & { want: (all: string[], near: string[]) => void };
const SEGMENT = ['pre-open', 'pre-open over', 'open', 'closed', 'closing', 'closed'];

/** "2026-12-24T09:15:00+05:30" is already Indian time, so its clock text is read as it stands. */
const stamp = (t: string) => Date.parse(String(t).slice(0, 19) + 'Z');
/** Candles that contradict themselves are left out and counted. The hole then shows up as a missing candle. */
export const damaged = { n: 0 };
const sound = (c: Json[]) => { const ok = goodCandle(+c[1], +c[2], +c[3], +c[4]); if (!ok) damaged.n++; return ok; };
const rows = (d: Json): number[][] => ((d?.candles ?? []) as Json[][]).filter(sound).map((c: Json[]) => [stamp(c[0]), +c[1], +c[2], +c[3], +c[4], +c[5]]);

export const readTicks = (b: Uint8Array) => readFeed(b).ticks;
/** Reads Upstox's MarketDataFeedV3 protobuf messages. The field numbers are those of MarketDataFeedV3.proto in the official package upstox-js-sdk 2.33.0. */
export function readFeed(b: Uint8Array): { ticks: Tick[]; now: number; status: Record<string, string> } {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), text = new TextDecoder(), out: Tick[] = [], status: Record<string, string> = {}; let clock = 0;
  const varint = (p: { i: number }) => { let r = 0, m = 1; for (;;) { const x = b[p.i++]; r += (x & 127) * m; if (x < 128) return r; m *= 128; } };
  const walk = (from: number, to: number, on: (field: number, wire: number, a: number, z: number) => void) => {
    const p = { i: from }; while (p.i < to) { const tag = varint(p), w = tag & 7, f = tag >>> 3; if (w === 0) on(f, 0, varint(p), 0); else { const n = w === 1 ? 8 : w === 5 ? 4 : w === 2 ? varint(p) : -1; if (n < 0) return; on(f, w, p.i, p.i + n); p.i += n; } }
  };
  walk(0, b.length, (f, w, a, z) => {
    if (f === 3 && w === 0) clock = a;
    if (f === 4 && w === 2) walk(a, z, (g, h, i, j) => { if (g !== 1 || h !== 2) return; let name = '', v1 = 0; walk(i, j, (k, l, x, y) => { if (k === 1 && l === 2) name = text.decode(b.subarray(x, y)); if (k === 2 && l === 0) v1 = x; }); if (name) status[name] = SEGMENT[v1] ?? 'unknown'; });
    if (f !== 2 || w !== 2) return; let key = '', ltp = 0, prev = 0, at = 0; const more: More = { bid: 0, ask: 0, bidQty: 0, askQty: 0, avg: 0, vol: 0, oi: 0, iv: 0, delta: 0, theta: 0, gamma: 0, vega: 0, rho: 0 }; let full = false;
    const num = (h: number, i: number) => (h === 1 ? v.getFloat64(i, true) : h === 0 ? i : 0);
    const ltpc = (x: number, y: number) => walk(x, y, (g, h, i) => { if (h === 0 && g === 2 && i > 0) at = i + 330 * MIN; if (h === 1 && g === 1) ltp = v.getFloat64(i, true); if (h === 1 && g === 4) prev = v.getFloat64(i, true); });
    const quote = (x: number, y: number) => walk(x, y, (g, h, i) => { if (g === 1) more.bidQty = num(h, i); else if (g === 2) more.bid = num(h, i); else if (g === 3) more.askQty = num(h, i); else if (g === 4) more.ask = num(h, i); });
    const greeks = (x: number, y: number) => walk(x, y, (g, h, i) => { const k = (['', 'delta', 'theta', 'gamma', 'vega', 'rho'] as const)[g]; if (k) more[k] = num(h, i); });
    /** Volume, average price, open interest and volatility stand under other numbers in the two shapes that carry them. */
    const wide = (x: number, y: number, at: { vol: number; oi: number; iv: number; avg: number }, depth: (p: number, q: number) => void) => { full = true; walk(x, y, (m, h, p, q) => { if (m === 1 && h === 2) ltpc(p, q); else if (m === 2 && h === 2) depth(p, q); else if (m === 3 && h === 2) greeks(p, q); else if (m === at.vol) more.vol = num(h, p); else if (m === at.oi) more.oi = num(h, p); else if (m === at.iv) more.iv = num(h, p); else if (m === at.avg) more.avg = num(h, p); }); };
    walk(a, z, (g, _h, i, j) => {
      if (g === 1) key = text.decode(b.subarray(i, j)); else if (g === 2) walk(i, j, (k, l, x, y) => {
        if (l !== 2) return; if (k === 1) ltpc(x, y); else if (k === 3) wide(x, y, { vol: 4, oi: 5, iv: 6, avg: -1 }, quote);
        else if (k === 2) walk(x, y, (u, w2, q, r) => { if (w2 !== 2) return; if (u === 2) walk(q, r, (m, h, s, t) => { if (m === 1 && h === 2) ltpc(s, t); }); else if (u === 1) { let first = true; wide(q, r, { vol: 6, oi: 7, iv: 8, avg: 5 }, (s, t) => walk(s, t, (m, h, c, d) => { if (m === 1 && h === 2 && first) { first = false; quote(c, d); } })); } });
      });
    });
    if (key && ltp > 0) out.push({ key, ltp, prev, t: at, ...(full ? { more } : {}) });
  });
  return { ticks: out, now: clock, status };
}

/** Keeps under several request limits at once. A quarter of each is kept free for what the person opens, so a tap never waits behind the scanner, and prices on the screen never wait behind a long read. */
const REFUSED = 'Upstox, the price service, answered but refused this connection. It allows 2,000 requests in 30 minutes, and other tabs, or other people on the same mobile network, may count too. This often clears by itself.';
const timeout = (ms: number) => ('timeout' in AbortSignal ? AbortSignal.timeout(ms) : undefined);

export class Gate {
  private hits: number[] = []; private queue: { pri: number; go: () => void }[] = []; private busy = false; private until = 0;
  constructor(private limits: [number, number][]) {}
  private trim() { const n = Date.now(), long = Math.max(...this.limits.map((l) => l[1])); while (this.hits.length && n - this.hits[0] >= long) this.hits.shift(); return n; }
  get left() { this.trim(); return Math.max(...this.limits.map((l) => l[0])) - this.hits.length; }
  /** Requests already used, kept between visits, so a reload does not start the half-hour limit again. */
  used() { this.trim(); const m = new Map<number, number>(); for (const h of this.hits) { const k = Math.ceil(h / 10000) * 10000; m.set(k, (m.get(k) ?? 0) + 1); } return [...m]; }
  resume(used: [number, number][]) { const n = Date.now(), all = used.filter(([t]) => t <= n + 10000).flatMap(([t, c]) => Array<number>(c).fill(Math.min(t, n))).sort((a, b) => a - b); if (all.length > this.hits.length) this.hits = all; }
  pause(ms: number) { this.until = Date.now() + ms; }
  wait(pri: number) { return new Promise<void>((go) => { const i = this.queue.findIndex((q) => q.pri > pri); this.queue.splice(i < 0 ? this.queue.length : i, 0, { pri, go }); void this.pump(); }); }
  /** Milliseconds until a request of this priority may go. */
  delay(pri: number) {
    const n = this.trim(), share = pri >= 1 ? 0.75 : pri >= 0.5 ? 0.85 : pri > 0 ? 0.95 : 1;
    return Math.max(0, this.until - n, ...this.limits.map(([all, per]) => { const max = Math.floor(per > 60 * MIN / 4 ? all * (share + 1) / 2 : all * share); return this.hits.length < max ? 0 : per - (n - this.hits[this.hits.length - max]); }));
  }
  private async pump() {
    if (this.busy) return; this.busy = true;
    while (this.queue.length) {
      const wait = this.delay(this.queue[0].pri);
      if (wait > 0) { await sleep(Math.min(wait + 5, 200)); continue; }
      this.hits.push(Date.now()); this.queue.shift()!.go();
    }
    this.busy = false;
  }
}
export const lastDay = (b: Bars) => (b.t.length ? Math.floor(b.t[b.t.length - 1] / DAY) : 0);

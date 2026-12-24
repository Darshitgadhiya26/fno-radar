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

  /** pri 0 = the person is waiting, 0.5 = a test they started, 1 = scanner. */
  private async get(path: string, pri = 1, auth = false): Promise<Json> {
    for (let attempt = 0; ; attempt++) {
      await this.gate.wait(pri); let res: Response;
      try { res = await fetch(API + path, { headers: { accept: 'application/json', ...(auth ? { authorization: 'Bearer ' + this.token } : {}) }, signal: timeout(20000) }); }
      catch { if (attempt >= 2) throw new UserError(await this.why()); await sleep(1500 * (attempt + 1)); continue; }
      if (res.ok) return (await res.json()).data;
      if (res.status === 401 && auth) throw new TokenError('Upstox did not accept the token. Generate a new Analytics Token and paste it in Settings.');
      if ((res.status === 429 || res.status >= 500) && attempt < 3) { if (res.status === 429) this.gate.pause(20000); await sleep(4000 * (attempt + 1)); continue; }
      if (res.status === 429 || res.status === 403) { this.trouble = 'refused'; throw new UserError(REFUSED + ` (Error ${res.status}.)`); }
      throw new UserError(`The price service returned error ${res.status}.`);
    }
  }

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
    const day = isoDay(dayOf(this.now)), old = await load<{ day: string; lists: Lists }>('lists2'); if (old?.day === day) return old.lists;
    try { const lists = await fetchLists(day); await save('lists2', { day, lists }); return lists; } catch { if (old) return old.lists; throw new UserError('The NSE stock list did not load. Check your internet. If you opened this inside another app, open it in Chrome instead, because previews block live prices.'); }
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
  private async fetchDays(key: string, from: number, to: number, pri: number) {
    const all: number[][] = []; // at most one month per call for 5-minute candles
    for (let a = from; a <= to; a += 28) all.push(...rows(await this.get(`/v3/historical-candle/${encodeURIComponent(key)}/minutes/5/${isoDay(Math.min(a + 27, to))}/${isoDay(a)}`, pri)));
    return pack(all);
  }
  /** Today's candles. The last one may still be forming. */
  async today(key: string, pri = 1, minutes = 5) { return pack(rows(await this.get(`/v3/historical-candle/intraday/${encodeURIComponent(key)}/minutes/${minutes}`, pri))); }
  /** Last trade, today's volume and open interest of one future or option. */
  async contract(key: string, pri = 0): Promise<{ ltp: number; vol: number; oi: number } | null> {
    const c = ((await this.get(`/v3/historical-candle/intraday/${encodeURIComponent(key)}/minutes/30`, pri))?.candles ?? []) as Json[]; if (!c.length) return null;
    c.sort((a, b) => (a[0] < b[0] ? 1 : -1)); return { ltp: c[0][4], vol: c.reduce((s, x) => s + x[5], 0), oi: c[0][6] ?? 0 };
  }
  private daily_ = new Map<string, Promise<number[][]>>();
  /** Daily candles [time, open, high, low, close, volume, open interest], oldest first, without today. */
  daily(key: string, back: number, pri = 0): Promise<number[][]> {
    const to = dayOf(this.now) - 1, id = key + to + '/' + back; let p = this.daily_.get(id);
    if (!p) { p = this.get(`/v3/historical-candle/${encodeURIComponent(key)}/days/1/${isoDay(to)}/${isoDay(to - back)}`, pri).then((d) => ((d?.candles ?? []) as Json[]).map((c) => [stamp(c[0]), +c[1], +c[2], +c[3], +c[4], +c[5], +(c[6] ?? 0)]).sort((a, b) => a[0] - b[0])); this.daily_.set(id, p); p.catch(() => this.daily_.delete(id)); }
    return p;
  }

  // ---- With the free token ----
  /** One small request, to tell the person right away when a token does not work. */
  async tryToken(token: string) { const old = this.token; this.token = token; try { await this.get('/v2/market-quote/quotes?instrument_key=' + encodeURIComponent('NSE_INDEX|Nifty 50'), 0, true); } catch (e) { this.token = old; throw e; } }
  async quotes(keys: string[], pri = 0) {
    const r = new Map<string, Quote & { vol: number; avg: number; buy: number; sell: number; open: number; high: number; low: number }>();
    for (let i = 0; i < keys.length; i += 450) for (const q of Object.values<Json>((await this.get('/v2/market-quote/quotes?instrument_key=' + keys.slice(i, i + 450).map(encodeURIComponent).join(','), pri, true)) ?? {}))
      if (q?.last_price > 0 && q.instrument_token) r.set(q.instrument_token, { ltp: q.last_price, prev: q.last_price - (q.net_change ?? 0), oi: q.oi ?? 0, vol: q.volume ?? 0, avg: q.average_price ?? 0, buy: q.total_buy_quantity ?? 0, sell: q.total_sell_quantity ?? 0, open: q.ohlc?.open ?? 0, high: q.ohlc?.high ?? 0, low: q.ohlc?.low ?? 0 });
    return r;
  }
  chain(s: Stock, expiry: string) { return this.get(`/v2/option/chain?instrument_key=${encodeURIComponent(s.key)}&expiry_date=${expiry}`, 0, true) as Promise<Json[]>; }

  /** Every trade as it happens, over one connection that Upstox keeps open. Returns a function that stops it. */
  stream(keys: string[], tick: (key: string, ltp: number, prev: number) => void, state: (on: boolean) => void) {
    let ws: WebSocket | null = null, stop = false, tries = 0;
    const go = async () => {
      if (stop) return;
      try {
        const d = await this.get('/v3/feed/market-data-feed/authorize', 0, true), url = d?.authorized_redirect_uri ?? d?.authorizedRedirectUri; if (!/^wss:\/\/[\w.-]+\.upstox\.com\//.test(url ?? '')) throw new Error('no stream address'); if (stop) return;
        ws = new WebSocket(url); ws.binaryType = 'arraybuffer';
        ws.onopen = () => { tries = 0; for (let i = 0; i < keys.length; i += 500) ws!.send(new TextEncoder().encode(JSON.stringify({ guid: 'fno' + i, method: 'sub', data: { mode: 'ltpc', instrumentKeys: keys.slice(i, i + 500) } }))); state(true); };
        ws.onmessage = (e) => { if (e.data instanceof ArrayBuffer) for (const t of readTicks(new Uint8Array(e.data))) tick(t.key, t.ltp, t.prev); };
        ws.onclose = () => { state(false); again(); };
      } catch (e) { state(false); if (!(e instanceof TokenError)) again(); }
    };
    const again = () => { if (!stop) setTimeout(go, Math.min(60000, 3000 * 2 ** tries++)); };
    void go(); return () => { stop = true; ws?.close(); };
  }
}

/** "2026-12-24T09:15:00+05:30" is already Indian time, so its clock text is read as it stands. */
const stamp = (t: string) => Date.parse(String(t).slice(0, 19) + 'Z');
const rows = (d: Json): number[][] => (d?.candles ?? []).map((c: Json[]) => [stamp(c[0]), +c[1], +c[2], +c[3], +c[4], +c[5]]);

/** Reads Upstox's MarketDataFeedV3 protobuf messages: only the last price and yesterday's close are needed. */
export function readTicks(b: Uint8Array): { key: string; ltp: number; prev: number }[] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), text = new TextDecoder(), out: { key: string; ltp: number; prev: number }[] = [];
  const varint = (p: { i: number }) => { let r = 0, m = 1; for (;;) { const x = b[p.i++]; r += (x & 127) * m; if (x < 128) return r; m *= 128; } };
  const walk = (from: number, to: number, on: (field: number, wire: number, a: number, z: number) => void) => {
    const p = { i: from }; while (p.i < to) { const tag = varint(p), w = tag & 7, f = tag >>> 3; if (w === 0) varint(p); else { const n = w === 1 ? 8 : w === 5 ? 4 : w === 2 ? varint(p) : -1; if (n < 0) return; on(f, w, p.i, p.i + n); p.i += n; } }
  };
  walk(0, b.length, (f, w, a, z) => {
    if (f !== 2 || w !== 2) return; let key = '', ltp = 0, prev = 0; const ltpc = (x: number, y: number) => walk(x, y, (g, h, i) => { if (h === 1 && g === 1) ltp = v.getFloat64(i, true); if (h === 1 && g === 4) prev = v.getFloat64(i, true); });
    walk(a, z, (g, h, i, j) => { if (g === 1) key = text.decode(b.subarray(i, j)); else if (g === 2) walk(i, j, (k, _, x, y) => { if (k === 1) ltpc(x, y); else if (k === 2) walk(x, y, (_1, _2, q, r) => walk(q, r, (m, _3, s, t) => { if (m === 1) ltpc(s, t); })); else if (k === 3) walk(x, y, (m, _3, s, t) => { if (m === 1) ltpc(s, t); }); }); });
    if (key && ltp > 0) out.push({ key, ltp, prev });
  });
  return out;
}

/** Keeps under several request limits at once. A quarter of each is kept free for what the person opens, so a tap never waits behind the scanner. */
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
  private async pump() {
    if (this.busy) return; this.busy = true;
    while (this.queue.length) {
      const n = this.trim(), share = this.queue[0].pri >= 1 ? 0.75 : this.queue[0].pri > 0 ? 0.9 : 1, wait = Math.max(0, this.until - n, ...this.limits.map(([all, per]) => { const max = Math.floor(per > 60 * MIN / 4 ? all * (share + 1) / 2 : all * share); return this.hits.length < max ? 0 : per - (n - this.hits[this.hits.length - max]); }));
      if (wait > 0) { await sleep(Math.min(wait + 5, 200)); continue; }
      this.hits.push(n); this.queue.shift()!.go();
    }
    this.busy = false;
  }
}
export const lastDay = (b: Bars) => (b.t.length ? Math.floor(b.t[b.t.length - 1] / DAY) : 0);

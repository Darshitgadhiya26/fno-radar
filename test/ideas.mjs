// npm test, second part: the pages Today, Swing and Long term. Same idea as selftest.mjs: made-up prices with a known answer.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
const names = [
  'core',
  'proof',
  'swing',
  'swing-proof',
  'today',
  'today-proof',
  'company',
  'news',
  'charges',
  'risk',
  'trades',
  'signals',
  'paper',
];
const out = await build({
  stdin: { contents: names.map((f) => `export * from '../src/engine/${f}';`).join(''), resolveDir: 'test', loader: 'ts' },
  bundle: true,
  format: 'esm',
  write: false,
});
const E = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
let bad = 0;
const check = (name, ok, info = '') => {
  console.log(ok ? 'PASS' : 'FAIL', name, info);
  if (!ok) bad++;
};
const near = (a, b, d = 0.01) => Math.abs(a - b) <= d;

// ---------- Swing rules on random prices
/** Daily candles of random walks that share a market. `drift` is a trend in percent a day that lasts for weeks and can be found. */
function market(seed, stocks, days, drift = 0) {
  const rnd = E.random(seed);
  const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const dates = [];
  for (let d = E.dayOf(Date.UTC(2016, 0, 4)); dates.length < days; d++)
    if (![0, 6].includes(new Date(d * E.DAY).getUTCDay())) dates.push(d);
  const common = dates.map(() => Array.from({ length: 16 }, () => g() * 0.0018));
  const walk = (own, move) => {
    const b = E.emptyBars(days);
    let p = 100 + rnd() * 900;
    let lean = 0;
    dates.forEach((d, i) => {
      if (i % 60 === 0) lean = Math.sign(g()) * move;
      p *= Math.exp(g() * own);
      b.t[i] = d * E.DAY;
      b.o[i] = b.h[i] = b.l[i] = p;
      for (let k = 0; k < 16; k++) {
        p *= Math.exp(common[i][k] + g() * own + lean / 1600 - (0.0018 ** 2 + own ** 2) / 2); // the last part keeps the average price level
        b.h[i] = Math.max(b.h[i], p);
        b.l[i] = Math.min(b.l[i], p);
      }
      b.c[i] = p;
      b.v[i] = Math.exp(12 + g() * 0.5);
    });
    return b;
  };
  return {
    nifty: new E.Daily(walk(0, 0)),
    list: Array.from({ length: stocks }, (_, i) => ({ symbol: 'S' + i, s: new E.Daily(walk(0.004, drift)) })),
  };
}
const ahead = (d) => (new Date((d + 1) * E.DAY).getUTCDay() === 6 ? d + 3 : d + 1);
const all = (m) => [...m.list.flatMap((x) => E.findSwing(x.symbol, x.s, m.nifty, ahead)), ...E.leadersOf(m.list, m.nifty, ahead)];
const cut = (b, n) => E.slice(b, 0, n);

const m = market(3, 60, 1100);
const sig = all(m);
let same = 0;
let total = 0;
for (const rule of E.RULES)
  for (const x of sig.filter((q) => q.rule === rule && q.exitDay).filter((_, i, a) => i % Math.ceil(a.length / 8) === 0)) {
    const upTo = (s) => new E.Daily(cut(s.b, s.indexOf(x.day) + 1));
    const past = {
      nifty: upTo(m.nifty),
      list:
        rule === 'leader'
          ? m.list.map((q) => ({ symbol: q.symbol, s: upTo(q.s) }))
          : [{ symbol: x.symbol, s: upTo(m.list.find((q) => q.symbol === x.symbol).s) }],
    };
    const y = all(past).find((q) => q.id === x.id);
    total++;
    if (y && y.stop === x.stop && y.x1 === x.x1 && y.x2 === x.x2 && y.lo === x.lo && y.status === 'New') same++;
  }
check(
  'Swing: no look-ahead, all six rules',
  same === total && total >= 40,
  `${same}/${total} signals are the same with the future removed`,
);

const cost = { ...E.COST };
E.COST.buy = E.COST.sell = 0;
const gross = {};
for (let i = 0; i < 6; i++) for (const x of all(market(50 + i, 60, 1300))) if (x.netR !== null) (gross[x.rule] ??= []).push(x.netR);
for (const rule of E.RULES) {
  const a = gross[rule] ?? [];
  const avg = a.reduce((s, v) => s + v, 0) / a.length;
  check(
    `Swing: random prices give ${rule} no free money before costs`,
    a.length > 100 && Math.abs(avg) < (rule === 'hold' ? 0.12 : 0.05),
    `${avg.toFixed(3)}R over ${a.length}`,
  );
}
Object.assign(E.COST, cost);
let works = 0;
let seen = 0;
for (let i = 0; i < 6; i++) {
  const r = market(200 + i, 60, 1300);
  for (const p of Object.values(E.runSwing(r.list, r.nifty, '').rules)) {
    seen++;
    if (E.verdictOfRule(p) === 'works') works++;
  }
}
check('Swing: random prices are never called a working rule', works === 0 && seen > 50, `${works} of ${seen}`);
const rising = market(9, 120, 2600, 0.45);
const real = E.runSwing(rising.list, rising.nifty, '');
check(
  'Swing: a real trend is found when there is one',
  E.verdictOfRule(real.rules['breakout-buy']) === 'works',
  JSON.stringify(real.rules['breakout-buy'].last),
);

// One trade worked out by hand: buy at 100, stop 95, exits 105 and 112
const row = (d, o, h, l, c) => [d * E.DAY, o, h, l, c, 1000];
const bars = (...r) => new E.Daily(E.toDaily([row(1, 100, 101, 99, 100), ...r]));
const deal = {
  id: 'x',
  symbol: 'X',
  rule: 'pullback',
  dir: 1,
  day: 1,
  close: 100,
  atr: 2.5,
  lo: 98,
  hi: 101.25,
  stop: 95,
  x1: 105,
  x2: 112,
  entry: 0,
  entryDay: 0,
  half: false,
  status: 'New',
  exitDay: null,
  netR: null,
  netPct: null,
};
const f1 = E.follow(deal, bars(row(2, 100, 106, 99, 104), row(3, 104, 113, 103, 112)), 0);
check(
  'Swing: half at exit 1, the rest at exit 2',
  f1.status === 'Exit 2' && near(f1.netPct, (5 + 12) / 2 - 0.4) && near(f1.netR, 8.1 / 5),
  `${f1.netPct.toFixed(2)}%`,
);
const f2 = E.follow(deal, bars(row(2, 100, 106, 99, 104), row(3, 104, 104.5, 99.5, 100)), 0);
check(
  'Swing: after exit 1 the stop is at the entry price',
  f2.status === 'Entry' && near(f2.netPct, (5 - 0.25) / 2 - 0.4, 0.02),
  `${f2.netPct.toFixed(2)}%`,
);
const f3 = E.follow(deal, bars(row(2, 100, 106, 94, 96)), 0);
const f4 = E.follow(deal, bars(row(2, 100, 102, 99, 101), row(3, 90, 96, 88, 95)), 0);
check(
  'Swing: the stop counts first, and a gap fills at the open',
  f3.status === 'Stop' && f3.netR < -1 && near(f4.netPct, -10.4),
  `${f3.netR.toFixed(2)}R, ${f4.netPct.toFixed(2)}%`,
);
check(
  'Swing: a price that ran away is skipped',
  E.follow(deal, bars(row(2, 102, 106, 101, 104)), 0).status === 'Skipped' && E.follow(deal, bars(), 0).status === 'New',
);
const split = E.toDaily([
  row(1, 1000, 1010, 990, 1000),
  row(2, 1000, 1010, 990, 1000),
  row(3, 200, 202, 198, 201),
  row(4, 201, 203, 199, 202),
]);
check('Prices before an uncorrected split are dropped', split.t.length === 2 && split.c[0] === 201);

// ---------- Today: two exits
const D0 = E.dayOf(Date.UTC(2026, 11, 28));
/** One day of 5-minute candles from 9:15. Each row is [open, high, low, close]. */
const session = (...r) => new E.Series(E.pack(r.map((x, i) => [D0 * E.DAY + 555 * E.MIN + i * E.BAR, ...x, 1000, 0])));
const sig2 = { id: 's', symbol: 'X', kind: 'opening', dir: 1, entry: 100, stop: 98, target: 104, time: D0 * E.DAY + 560 * E.MIN };
const flat = [100, 100.5, 99.5, 100];
const o1 = E.outcome(sig2, session(flat, flat, [100, 102.2, 99.8, 102], [102, 104.1, 101.5, 104]), { costPct: 0.12 });
check(
  'Today: half at exit 1 and the rest at exit 2',
  o1.end === 'Exit 2' && near(o1.netPct, (2 + 4) / 2 - 0.12),
  `${o1.netPct.toFixed(2)}%`,
);
const o2 = E.outcome(sig2, session(flat, flat, [100, 102.2, 99.8, 102], [102, 102.5, 99.9, 100]), { costPct: 0.12 });
check(
  'Today: after exit 1 the stop is the entry price',
  o2.end === 'Entry' && near(o2.netPct, (2 - 0.1) / 2 - 0.12),
  `${o2.netPct.toFixed(2)}%`,
);
const o3 = E.outcome(sig2, session(flat, flat, [100, 102.2, 97.9, 102]), { costPct: 0.12 });
check(
  'Today: when one candle holds stop and exit, the stop counts',
  o3.end === 'Stop' && near(o3.netPct, -2.1 - 0.12),
  `${o3.netPct.toFixed(2)}%`,
);
check('Today: a trade that still runs has no result', E.outcome(sig2, session(flat, flat, flat), { costPct: 0.12 }).netR === null);
const step = (ltp, minutes, hold = null, half = false) =>
  E.stepOf(sig2, { end: 'Open', half, at: null, netR: null, netPct: null }, ltp, sig2.time + minutes * E.MIN, hold, false);
check(
  'Today: Enter now only inside the range, within 15 minutes, on a fresh price',
  step(100.3, 5) === 'Enter now' &&
    step(100.9, 5) === 'Wait' &&
    step(100.3, 16) === 'Missed' &&
    step(100.3, 5, 'old') === 'Old price' &&
    step(97.9, 5) === 'Stop',
  [step(100.3, 5), step(100.9, 5), step(100.3, 16), step(100.3, 5, 'old'), step(97.9, 5)].join(', '),
);
check(
  'Today: a signal type without a test, or with a loss, is never shown',
  E.planVerdict(null, 'opening') === 'loses' &&
    E.planVerdict({ kinds: { opening: { last: [500, 50, -0.01], low: -0.1, high: 0.1 } } }, 'opening') === 'loses',
);
const ticks = [
  [187.333, 187.33],
  [612.32, 612.3],
  [3377.17, 3377.2],
  [7421.3, 7421.5],
  [15210.4, 15210],
  [30123, 30125],
];
check(
  'Prices fit the steps of the exchange',
  ticks.every(([v, want]) => E.onTick(v) === want) &&
    E.onTick(3377.17, 1) === 3377.2 &&
    E.onTick(3377.17, -1) === 3377.1 &&
    E.onTick(612.35, 1) === 612.35,
  ticks.map(([v]) => E.onTick(v)).join(', '),
);

// ---------- The paper book with two exits
const RULES1 = { capital: 100000, riskPct: 0.5, dailyLossPct: 1.5, maxTradesPerDay: 9, maxOpen: 9, brokerage: 20 };
const order = {
  symbol: 'X',
  kind: 'STOCK',
  label: 'X shares',
  dir: 1,
  isIndex: false,
  lot: 1,
  qty: 100,
  entry: 100,
  under: 100,
  stop: 96,
  target: 108,
  x1: 104,
};
const at = (h, m2) => D0 * E.DAY + (h * 60 + m2) * E.MIN;
const book = new E.TradeBook();
const why = book.put(order, { key: 'k', underKey: 'k', setup: 'x', x1: 104 }, at(10, 20), RULES1);
let px = 104.2;
book.tick(() => px, at(10, 40));
const t1 = book.list[0];
check(
  'Paper trade: at exit 1 half is sold and the stop moves to the entry price',
  why === null && t1.half?.qty === 50 && t1.half.px === 104 && t1.stop === 100 && t1.status === 'Open',
  why ?? '',
);
const same2 = book.put({ ...order, symbol: 'Y' }, { key: 'y', underKey: 'y', setup: 'x' }, at(10, 41), RULES1);
check(
  'Paper trade: a trade with its stop at the entry price holds no more risk',
  same2 === null && near(book.standing(at(10, 42), RULES1).openRisk, book.list[1].risk),
);
px = 108.5;
book.tick((k) => (k === 'k' ? px : 100), at(11, 0));
const sum = E.result(t1);
const fee = [
  [50, 104],
  [50, 108.5],
].reduce((q, [n, p2]) => q + E.bill('STOCK', n * 100, n * p2).total, 0);
check(
  'Paper trade: both halves are counted, with charges',
  t1.status === 'Target' && near(sum.gross, 50 * 4 + 50 * 8.5) && near(sum.charges, fee),
  `₹${sum.gross} before, ₹${sum.pnl} after costs`,
);
const free0 = {
  pnl: 0,
  trades: 0,
  open: 0,
  openRisk: 0,
  used: 0,
  streak: 0,
  lastRisk: 0,
  lost: 0,
  locked: null,
  same: false,
};
const chk = E.check(order, RULES1, free0);
check(
  'Check before a trade: the gain is that of both exits',
  chk.x1 === 104 && chk.reward < 600 && chk.reward > 600 - 2 * 40,
  `₹${chk.reward} instead of ₹800`,
);
const old = {
  id: 'a',
  setupId: 'a',
  symbol: 'X',
  kind: 'STOCK',
  label: 'X',
  key: 'k',
  underKey: 'k',
  dir: 1,
  qty: 10,
  entry: 100,
  stop: 98,
  target: 104,
  ltp: 104,
  opened: at(10, 0),
  closed: at(11, 0),
  status: 'Target',
};
check('Trades saved by an older version count as before', near(E.result(old).gross, 40));

// ---------- Swing paper trades: they stay open overnight
const on = (d, h, m2) => (D0 + d) * E.DAY + (h * 60 + m2) * E.MIN;
const long1 = { ...order, qty: 10, stop: 94, target: 112, x1: 106, overnight: true };
const meta1 = { key: 'k', underKey: 'k', setup: 'Swing, leader', x1: 106, until: D0 + 9 };
const swingBook = (o = long1, m2 = meta1) => {
  const b = new E.TradeBook();
  const no = b.put(o, m2, at(10, 20), RULES1);
  return { b, t: b.list[0], no };
};
const s1 = swingBook();
s1.b.tick(() => 101, at(15, 20));
s1.b.tick(() => 101, on(1, 9, 20));
check('Swing paper trade: it stays open after 15:15 and on the next day', s1.no === null && s1.t.status === 'Open' && s1.t.ltp === 101);
check(
  'Swing paper trade: it ties up the full price, an intraday trade a fifth',
  near(s1.t.margin, 1000) &&
    near(s1.b.standing(on(1, 10, 0), RULES1).used, 1000) &&
    near(E.check({ ...long1, overnight: false }, RULES1, free0).margin, 200),
);
s1.b.tick(() => 88, on(2, 9, 0), false);
const quiet = s1.t.status === 'Open' && s1.t.ltp === 101;
s1.b.tick(() => 88, on(2, 9, 15));
const g1 = E.result(s1.t);
check(
  'Swing paper trade: closed hours change nothing, and a gap below the stop fills at the real price',
  quiet && s1.t.status === 'Stop' && s1.t.ltp === 88 && near(g1.gross, -120) && near(g1.charges, E.deliveryBill(1000, 880)),
  `₹${g1.pnl} instead of a planned loss of ₹${s1.t.risk}`,
);
check(
  'Swing paper trade: a loss from an earlier day counts on the day it ends',
  near(s1.b.standing(on(2, 11, 0), RULES1).pnl, g1.pnl) && s1.b.standing(on(2, 11, 0), RULES1).trades === 0,
);
const s2 = swingBook();
s2.b.tick(() => 106.4, on(3, 11, 0));
const half2 = s2.t.half?.qty === 5 && s2.t.half.px === 106 && s2.t.stop === 100 && s2.t.risk === 0;
s2.b.tick(() => 112.6, on(7, 13, 0));
const g2 = E.result(s2.t);
check(
  'Swing paper trade: half at exit 1 days later, the rest at exit 2, with delivery charges',
  half2 &&
    s2.t.status === 'Target' &&
    near(g2.gross, 5 * 6 + 5 * 12.6) &&
    near(g2.charges, E.deliveryBill(500, 530) + E.deliveryBill(500, 563)),
  `₹${g2.gross} before, ₹${g2.pnl} after costs`,
);
const s3 = swingBook();
s3.b.tick(() => 103, on(9, 15, 14));
const still = s3.t.status === 'Open';
s3.b.tick(() => 103, on(9, 15, 15));
check('Swing paper trade: on its last day it closes at 15:15', still && s3.t.status === 'Time' && near(s3.t.ltp, 103));
const s4 = swingBook();
s4.b.tick(() => 101, on(1, 10, 0));
s4.b.tick(() => 50.4, on(2, 9, 15));
check('Swing paper trade: a split is not taken for a loss', s4.t.status === 'Split' && s4.t.ltp === 101 && E.result(s4.t).gross === 10);
// A future: its own price differs from the share, one lot cannot be halved, and the stop goes to the share's price
const short1 = { ...order, kind: 'FUT', dir: -1, lot: 100, qty: 100, entry: 100.8, stop: 103, target: 94, x1: 97, overnight: true };
const rich = { ...RULES1, capital: 1e7 };
const fb = new E.TradeBook();
fb.put(short1, { key: 'f', underKey: 'k', setup: 'Swing, dip in a trend', x1: 97, until: D0 + 7 }, at(10, 20), rich);
fb.tick((k) => (k === 'k' ? 96.9 : 97.6), on(1, 10, 0));
const f0 = { ...fb.list[0] };
fb.tick((k) => (k === 'k' ? 100.1 : 100.9), on(2, 10, 0));
check(
  'Swing paper sale: one lot is never halved, and after exit 1 the stop is the price of the share, not of the future',
  !f0.half && f0.status === 'Open' && f0.stop === 100 && fb.list[0].status === 'Stop' && near(E.result(fb.list[0]).gross, -10, 0.02),
);
const sums = E.check(long1, RULES1, free0);
check(
  'Swing check: the planned loss holds delivery charges, and it says that the price can jump overnight',
  near(sums.loss, 60 + E.deliveryBill(1000, 940) + E.slippage('STOCK', 1000, 940), 0.02) && sums.warns.some((w) => w.includes('overnight')),
  `₹${sums.loss}`,
);
const fitN = E.sharesFor(500, 25000, 20, 200, 12, true);
const lossN = (q) => E.lossOf({ ...long1, qty: q, entry: 200, under: 200, stop: 188 }, 20);
check(
  'Swing size: the most shares whose loss stays inside the limit',
  lossN(fitN) <= 500 && lossN(fitN + 1) > 500 && fitN * 200 <= 25000,
  `${fitN} shares`,
);
check('Swing size: never more than the money that is there', E.sharesFor(50000, 25000, 20, 200, 12, true) === 125);

// ---------- The page was closed for a while: missed candles are read again
/** 5-minute candles of whole days. f(day, minute) gives [open, high, low, close]. */
const past = (now, f) => {
  const rows = (a, z) => {
    const r = [];
    for (let d = a; d <= z; d++)
      for (let q = 555; q < 930; q += 5) if (d * E.DAY + q * E.MIN < now) r.push([d * E.DAY + q * E.MIN, ...f(d - D0, q), 1000, 0]);
    return r;
  };
  return { now, history: async (k, a, z) => E.pack(rows(a, z)), today: async () => E.pack(rows(E.dayOf(now), E.dayOf(now))) };
};
const calm = [101, 101.5, 100.5, 101];
const c1 = swingBook();
await c1.b.catchUp(past(on(4, 11, 0), (d, q) => (d === 2 && q === 555 ? [91, 92, 90, 91.5] : d > 2 ? [106, 113, 105, 112] : calm)));
check(
  'After days away: the stop that was hit first counts, at the opening price of that day',
  c1.t.status === 'Stop' && c1.t.ltp === 91 && c1.t.closed === on(2, 9, 20),
  `closed at ${c1.t.ltp}`,
);
const c2 = swingBook();
await c2.b.catchUp(
  past(on(4, 11, 0), (d, q) => (d === 1 && q === 600 ? [105, 106.2, 104.8, 105.5] : d === 3 && q === 700 ? [101, 101, 99.8, 100.2] : calm)),
);
check('After days away: exit 1, then the stop at the entry price', c2.t.half?.px === 106 && c2.t.status === 'Stop' && c2.t.ltp === 100);
const c0 = swingBook();
await c0.b.catchUp(past(on(1, 19, 0), (d, q) => (d === 1 && q > 900 ? [102, 102.5, 101.5, 102.4] : calm)));
check(
  'After days away: a trade that still runs shows the newest price, also in the evening',
  c0.t.status === 'Open' && c0.t.ltp === 102.4 && !c0.b.waiting,
);
const c3 = swingBook();
await c3.b.catchUp(past(on(14, 11, 0), () => calm));
check(
  'After days away: a trade whose time is over closed on its last day',
  c3.t.status === 'Time' && E.dayOf(c3.t.closed) === D0 + 9 && c3.t.ltp === 101,
);
const c4 = swingBook();
await c4.b.catchUp(past(on(3, 11, 0), (d) => (d >= 2 ? calm.map((v) => v / 2) : calm)));
check('After days away: a split is seen in the candles too', c4.t.status === 'Split' && E.result(c4.t).gross === 0);
const c5 = swingBook();
const slow = past(on(2, 11, 0), (d, q) => (d === 1 && q === 700 ? [95, 95, 93, 94] : calm));
let go;
const wait = new Promise((ok) => (go = ok));
const run = c5.b.catchUp({ ...slow, history: async (...a) => (await wait, slow.history(...a)) });
c5.b.tick(() => 107, on(2, 11, 0));
const held = c5.t.status === 'Open' && !c5.t.half && c5.b.waiting;
go();
await run;
check(
  'After days away: the newest price decides nothing before the missed candles are read',
  held && c5.t.status === 'Stop' && c5.t.ltp === 94 && !c5.b.waiting,
);
const c6 = swingBook();
await c6.b.catchUp({
  ...slow,
  history: async () => {
    throw new Error('offline');
  },
});
const kept = c6.t.status === 'Open' && c6.b.waiting;
await c6.b.catchUp(slow);
check('After days away: without internet the trade waits and is settled later', kept && c6.t.status === 'Stop');
// Fault found on 26 December 2026: a trade of the Today page was closed for a price from before its exit 1
const day1 = new E.TradeBook();
day1.put(order, { key: 'k', underKey: 'k', setup: 'x', x1: 104 }, at(10, 20), RULES1);
day1.tick(() => 104.2, at(11, 0));
await day1.catchUp(past(at(11, 30), (d, q) => (q < 655 ? [100, 100.5, 99, 100] : [103, 104.2, 101, 103])));
check(
  'Paper trade: opening the page again after exit 1 does not close it for an older price',
  day1.list[0].status === 'Open' && day1.list[0].half?.qty === 50,
);

// ---------- The page Paper trades
const fresh1 = { read: at(11, 0), traded: at(11, 0), fresh: 'live' };
const bars1 = E.pack(
  Array.from({ length: 21 }, (_, i) => [
    D0 * E.DAY + (555 + 5 * i) * E.MIN,
    100,
    i === 20 ? 103 : 101,
    i === 18 ? 98.5 : 99.5,
    100 + i / 10,
    1000,
    0,
  ]),
);
const share1 = { name: 'X Ltd', bars: bars1, ltp: 102, prev: 99, vol: 21000, seen: fresh1 };
const pb = new E.TradeBook();
pb.put(order, { key: 'k', underKey: 'k', setup: 'Morning leader', x1: 104 }, at(10, 20), RULES1);
pb.list[0].ltp = 102;
const d1 = E.detail(pb.list[0], share1, null, at(11, 0), 20, false);
const q1 = order.qty;
check(
  'Paper trades: result, move and distances',
  near(d1.gross, 2 * q1) &&
    d1.move === 2 &&
    near(d1.toStop, (order.stop / 102 - 1) * 100, 0.01) &&
    near(d1.toX1, (104 / 102 - 1) * 100, 0.01) &&
    near(d1.chg, (102 / 99 - 1) * 100, 0.01),
  `₹${d1.gross} before, ₹${d1.pnl} after charges`,
);
const bh = (px, q) => (px - 100) * q - E.bill('STOCK', 100 * q, px * q, 20).total - E.slippage('STOCK', 100 * q, px * q);
const hq = Math.floor(q1 / 2);
check(
  'Paper trades: the result at the stop, and at exit 2 with half sold at exit 1',
  near(d1.atStop, bh(order.stop, q1), 0.03) && near(d1.atTarget, bh(104, hq) + bh(order.target, q1 - hq), 0.03),
  `₹${d1.atStop} and ₹${d1.atTarget}`,
);
check(
  'Paper trades: highest and lowest count only after the entry, the line starts in the morning and ends now',
  d1.hi === 103 && d1.lo === 98.5 && d1.line.length === 22 && d1.line.at(-1) === 102 && d1.open === 13 && d1.day.high === 103,
);
check(
  'Paper trades: a trade of the day says when it closes',
  d1.style === 'day' && d1.left === (15.25 - 11) * 3600000 && d1.until === null,
);
pb.tick(() => 104.5, at(11, 5));
const d2 = E.detail(pb.list[0], { ...share1, ltp: 104.5 }, null, at(11, 6), 20, false);
check(
  'Paper trades: after exit 1 the stop is the entry price and nothing is left to lose by plan',
  d2.safe && d2.stop === 100 && d2.risk === 0 && d2.toX1 === null && d2.half.qty === hq,
);
const told = pb.tick(() => 99.9, at(11, 7));
const e1 = E.ended(pb.list[0], 20);
check(
  'Paper trades: the end of a trade is told once, with its real reason',
  told.length === 1 && told[0].what === 'Stop' && pb.tick(() => 99, at(11, 8)).length === 0 && e1.safe && e1.lasted === 47 * 60000,
);
const df = E.detail(fb.list[0], { ...share1, ltp: 100.1 }, fresh1, at(11, 0), 20, false);
check('Paper trades: for a future the levels start from the price of the share', df.from === 100 && df.entry === 100.8 && df.used > 0);
check('Paper trades: what an option will be worth is not guessed', E.resultAt({ ...pb.list[0], kind: 'OPT' }, 100, 96, 20) === null);
let slowest = 0;
for (let n = 1; n <= 40; n++) slowest = Math.max(slowest, (n * 1800) / E.paceOf(n));
check(
  'Paper trades: reading the open trades never uses more than 540 of 2000 requests in 30 minutes',
  slowest <= 540,
  `${Math.round(slowest)} at most`,
);

// ---------- When a swing card may say Enter now
const zone = { dir: 1, lo: 98, hi: 102 };
const at0 = (ltp, fresh = 'live', x = zone) => E.enterStep(x, { ltp, seen: { fresh } });
check(
  'Swing card: Enter now only inside the entry range, for a buy and a sale',
  at0(100) === 'Enter now' &&
    at0(100, 'delayed') === 'Enter now' &&
    at0(103) === 'Missed' &&
    at0(97) === 'Wait' &&
    at0(97, 'live', { ...zone, dir: -1 }) === 'Missed' &&
    at0(103, 'live', { ...zone, dir: -1 }) === 'Wait',
);
check(
  'Swing card: never Enter now without a price of today, or on an old one',
  E.enterStep(zone, null) === 'No price' && at0(100, 'old') === 'Old price' && at0(103, 'old') === 'Old price',
);

// ---------- Shares to watch on the Swing page
const w0 = market(31, 80, 900);
const ends = w0.nifty.b.t.length - 1;
let agree = 0;
let weeks = 0;
for (let i = ends; i > ends - 120; i--) {
  const d = E.dayOf(w0.nifty.b.t[i]);
  if (new Date(d * E.DAY).getUTCDay() !== 5) continue;
  const upTo = w0.list.map((q) => ({ symbol: q.symbol, s: new E.Daily(cut(q.s.b, i + 1)) }));
  const n1 = new E.Daily(cut(w0.nifty.b, i + 1));
  const top = E.comingUp(upTo, n1, d).filter((x) => x.rule === 'leader' && x.at <= 5);
  const fresh = E.leadersOf(upTo, n1, ahead, d).filter((x) => x.day === d);
  weeks++;
  if (fresh.length === top.length && fresh.every((x) => top.some((y) => y.symbol === x.symbol && y.dir === x.dir))) agree++;
}
check(
  'Shares to watch: the first five are those that the rule picks at the end of the week',
  agree === weeks && weeks > 20,
  `${agree} of ${weeks} weeks`,
);
const dips = E.comingUp(w0.list, w0.nifty, E.dayOf(w0.nifty.b.t[ends])).filter((x) => x.rule === 'dip');
check(
  'Shares to watch: a dip that is a signal already is not listed again',
  dips.every((x) => x.at >= 15 && x.at <= 30),
  `${dips.length} dips`,
);

// ---------- Delivery charges, by hand: buy 1,00,000 and sell 1,10,000
const hand = 40 + 210 + 210000 * 0.0000307 + 0.21 + 15 + 20 + 0.18 * (40 + 210000 * 0.0000307 + 0.21 + 20);
check('Delivery charges match a sum by hand', near(E.deliveryBill(100000, 110000), hand), `₹${E.deliveryBill(100000, 110000).toFixed(2)}`);

// ---------- Long term
const hist = (list, g, base = 1000) => list.map((period, i) => ({ period, value: String(base / (1 + g) ** i) }));
const Y = ['Mar 2026', 'Mar 2025', 'Mar 2024', 'Mar 2023'];
const Q = ['Sep 2026', 'Jun 2026', 'Mar 2026', 'Dec 2025', 'Sep 2025'];
const raw = (g, ratio) => ({
  year: { income_statement: ['revenue', 'net_profit', 'operating_profit'].map((category) => ({ category, history: hist(Y, g) })) },
  quarter: { income_statement: ['revenue', 'net_profit', 'operating_profit'].map((category) => ({ category, history: hist(Q, g / 4) })) },
  ratios: [
    ['P/E', 20 * ratio, 25],
    ['P/B', 3 * ratio, 4],
    ['EV/EBITDA', 12 * ratio, 15],
    ['ROE', `${24 / ratio}%`, 14],
    ['ROCE', `${26 / ratio}%`, 15],
  ].map(([name, company_value, sector_value]) => ({ name, company_value, sector_value })),
  balance: { history: Y.map((period, i) => ({ period, total_asset: 100, total_liability: 40 + i * 3 })) },
  cash: { cash_flow: [{ category: 'operating', history: hist(Y, g) }] },
});
const strong = { ltp: 1100, sma50: 1060, sma200: 1000, high52: 1130, low52: 800, own6: 20, nifty6: 5, atr: 20 };
const goodCo = E.readCompany(raw(0.2, 1), 1);
check(
  'Company: growth is worked out from the right periods',
  near(E.yearOnYear(goodCo.qSales), 21.55, 0.05) && near(E.perYear(goodCo.sales), 20, 0.05),
  `${E.yearOnYear(goodCo.qSales).toFixed(1)}%, ${E.perYear(goodCo.sales).toFixed(1)}% a year`,
);
const v1 = E.judge(goodCo, strong, [], 'normal');
check(
  'Company: a strong company in a rising trend is a BUY with a full plan',
  v1.call === 'BUY' &&
    v1.plan.stop < v1.plan.lo &&
    v1.plan.lo < v1.plan.hi &&
    v1.plan.hi < v1.plan.x1 &&
    v1.plan.x1 < v1.plan.x2 &&
    v1.plan.how.length === 4,
  `${v1.score} points`,
);
const v2 = E.judge(E.readCompany(raw(-0.1, 3), 1), { ...strong, ltp: 850, sma50: 900 }, [], 'normal');
check('Company: a weak one is AVOID and has no buy price', v2.call === 'AVOID' && v2.plan === null, `${v2.score} points`);
const v3 = E.judge(null, strong, [], 'normal');
check('Company: without company data there is no call', v3.call === 'NO DATA' && v3.plan === null);
const v4 = E.judge(goodCo, { ...strong, ltp: 990 }, [], 'normal');
check('Company: below the 200-day average it is never a BUY', v4.call !== 'BUY' && v4.blocks.length > 0, v4.call);
const fraud = E.readNews({
  k: [{ heading: 'CBI raids offices in fraud probe', published_time: 1e12, article_link: 'javascript:alert(1)' }],
}).get('k');
const v5 = E.judge(goodCo, strong, fraud, 'normal');
check('News: fraud stops a BUY and turns an own share into SELL', v5.call === 'AVOID' && E.keep(v5, strong, 1000, 1100).call === 'SELL');
check('News: a link that is not a web address is dropped', fraud[0].link === '');
check(
  'News: good, bad, and both at once',
  E.tone('Company wins large order').tone === 'good' &&
    E.tone('Profit falls 12%').tone === 'bad' &&
    E.tone('Board meeting on 20 January').tone === 'neutral',
);
check(
  'Own share: SELL after a weekly close below the stop',
  E.keep(v1, strong, 1000, 900).call === 'SELL' && E.keep(v1, strong, 1000, 1090).call === 'HOLD',
);
check(
  'Company: damaged data does not break the page',
  E.judge(E.readCompany({ year: 'x', ratios: [null], owners: 5, balance: { history: [{}] } }, 1), strong, null, 'bank').call === 'NO DATA',
);

// ---------- The built-in results are those that the rules allow
check(
  'Built-in results: no intraday type passed, so none is a suggestion, and only one swing rule is still open',
  ['leaders', 'opening', 'level', 'trend', 'pullback', 'snapback'].every((k) => E.planVerdict(E.TODAY_PROOF, k) === 'loses') &&
    Object.entries(E.SWING_PROOF.rules)
      .filter(([, r]) => E.verdictOfRule(r) !== 'loses')
      .map(([k]) => k)
      .join() === 'leader-buy',
);
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const vercel = JSON.parse(read('../vercel.json'));
const policy = vercel.headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value;
const inline = read('../index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
check(
  'Security rules: only our own code may run',
  policy.includes(`'sha256-${createHash('sha256').update(inline).digest('base64')}'`) && !/script-src[^;]*(unsafe|https:)/.test(policy),
);

console.log(bad ? `${bad} check(s) failed.` : 'All checks passed.');
process.exit(bad);

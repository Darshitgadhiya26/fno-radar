// npm test, second part: the pages Today, Swing and Long term. Same idea as selftest.mjs: made-up prices with a known answer.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
const names = ['core', 'proof', 'swing', 'swing-proof', 'today', 'today-proof', 'company', 'news', 'charges', 'risk', 'trades', 'signals'];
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
const chk = E.check(order, RULES1, {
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
});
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

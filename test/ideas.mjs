// npm test, second part: the pages Today, Swing and Long term. Same idea as selftest.mjs: made-up prices with a known answer.
import { build } from 'esbuild';
const names = ['core', 'proof', 'swing'];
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

console.log(bad ? `${bad} check(s) failed.` : 'All checks passed.');
process.exit(bad);

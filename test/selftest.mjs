// npm test : proves the engine does not cheat.
import { build } from 'esbuild';
const src = ['core', 'signals', 'proof', 'feed', 'options', 'charges', 'insight', 'trades'].map((f) => `export * from '../src/engine/${f}';`).join('') + `export { fake } from './market';`;
const out = await build({ stdin: { contents: src, resolveDir: 'test', loader: 'ts' }, bundle: true, format: 'esm', write: false });
const E = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64')), { DEFAULTS, KINDS, Series, dayOf, fake, find, leaders, line, minuteOf, runProof, slice, verdictOf } = E;
let bad = 0; const check = (name, ok, info = '') => { console.log(ok ? 'PASS' : 'FAIL', name, info); if (!ok) bad++; };
const all = (m, cfg) => { const M = new Series(m.nifty), list = m.stocks.map((s) => ({ symbol: s.symbol, s: new Series(s.bars) })); return [...list.flatMap((x) => find(x.symbol, x.s, M, cfg)), ...leaders(list, cfg)]; };
const cfg = { ...DEFAULTS }, free = { ...cfg, costPct: 0 }, m = fake(3, 0, 60, 52), sig = all(m, cfg);

let same = 0, total = 0; const cutAt = (t) => { const f = (b) => slice(b, 0, E.lower(b.t, t)); return { nifty: f(m.nifty), stocks: m.stocks.map((s) => ({ symbol: s.symbol, bars: f(s.bars) })) }; };
for (const k of KINDS) for (const x of sig.filter((u) => u.kind === k && u.exitTime).filter((_, i, a) => i % Math.ceil(a.length / 10) === 0)) {
  const past = cutAt(x.time + E.BAR), one = k === 'leaders' ? past : { nifty: past.nifty, stocks: past.stocks.filter((s) => s.symbol === x.symbol) }, y = all(one, cfg).find((u) => u.id === x.id); total++; if (y && y.entry === x.entry && y.stop === x.stop && y.target === x.target && y.dir === x.dir) same++;
}
check('No look-ahead, all six types', same === total && total >= 40, `${same}/${total} signals identical with the future removed`);
check('No entries after 14:45, nothing held after 15:15', sig.every((x) => minuteOf(x.time) <= 885 && (!x.exitTime || minuteOf(x.exitTime) <= 915)), `${sig.length} signals`);

const runs = 6, gross = Object.fromEntries(KINDS.map((k) => [k, []])); let wrong = 0; for (let i = 0; i < runs; i++) { const r = fake(100 + i, 0, 90, 52), a = all(r, free); for (const k of KINDS) gross[k].push(...a.filter((x) => x.kind === k)); const p = runProof(all(r, cfg), 0, 52); wrong += KINDS.filter((k) => verdictOf(p.kinds[k]) === 'works').length; }
for (const k of KINDS) { const [n, , avg] = line(gross[k].filter((x) => x.netR !== null)); check(`Random prices, ${k}: no free money before costs`, Math.abs(avg) < 0.06, `${avg}R over ${n}`); }
check('Random prices are never called a working strategy', wrong === 0, `${wrong} of ${runs * 6}`);
const real = runProof(all(fake(5, 0.00012, 90, 52), cfg), 0, 52); check('A real trend is found when there is one', verdictOf(real.kinds.leaders) === 'works' && verdictOf(real.kinds.trend) === 'works', `leaders ${real.kinds.leaders.last[2]}R, trend ${real.kinds.trend.last[2]}R`);

// Live ticks: encode Upstox's three message shapes by hand and read them back
const vi = (n) => { const a = []; while (n > 127) { a.push((n & 127) | 128); n = Math.floor(n / 128); } a.push(n); return a; }, f = (no, w, body) => [...vi(no * 8 + w), ...(w === 2 ? vi(body.length) : []), ...body], dbl = (x) => [...new Uint8Array(new Float64Array([x]).buffer)], str = (s) => [...new TextEncoder().encode(s)];
const ltpc = (p, c) => [...f(1, 1, dbl(p)), ...f(2, 0, vi(1798086600000)), ...f(3, 0, vi(75)), ...f(4, 1, dbl(c))], entry = (k, feed) => f(2, 2, [...f(1, 2, str(k)), ...f(2, 2, feed)]);
const msg = [...f(1, 0, vi(1)), ...entry('NSE_EQ|INE002A01018', f(1, 2, ltpc(1234.5, 1230))), ...entry('NSE_FO|1', f(2, 2, f(1, 2, f(1, 2, ltpc(88.05, 90))))), ...entry('NSE_INDEX|Nifty 50', f(2, 2, f(2, 2, f(1, 2, ltpc(26000.1, 25900))))), ...f(3, 0, vi(1798086600000))];
check('Live tick messages are read correctly', JSON.stringify(E.readTicks(new Uint8Array(msg)).map((x) => [x.key, x.ltp, x.prev])) === JSON.stringify([['NSE_EQ|INE002A01018', 1234.5, 1230], ['NSE_FO|1', 88.05, 90], ['NSE_INDEX|Nifty 50', 26000.1, 25900]]));
const gate = new E.Gate([[8, 400]]), t0 = Date.now(), order = []; await Promise.all([...Array.from({ length: 14 }, () => gate.wait(1).then(() => order.push(['scan', Date.now() - t0]))), ...Array.from({ length: 2 }, () => new Promise((r) => setTimeout(r, 30)).then(() => gate.wait(0)).then(() => order.push(['tap', Date.now() - t0])))]);
const worst = Math.max(...order.map(([, t]) => order.filter(([, u]) => u > t - 395 && u <= t).length)); check('Request limit holds and taps go first', worst <= 8 && order.filter((o) => o[0] === 'tap').every((o) => o[1] < 260), `most in one window ${worst} of 8, taps after ${order.filter((o) => o[0] === 'tap').map((o) => o[1]).join(' and ')} ms`);
const v = E.value(100, 100, 30 / 365, 0.2, true); check('Option maths is self-consistent', Math.abs(E.impliedVol(v.price ?? v.px ?? v.value, 100, 100, 30 / 365, true) - 0.2) < 0.002, JSON.stringify(v));
// The premium screens: charges, strategies, market breadth, sector map and stock habits, each against numbers worked out by hand
const near = (a, b, d = 0.02) => Math.abs(a - b) <= d, c1 = E.bill('STOCK', 400000, 440000, 20), c2 = E.bill('OPT', 8450, 9425, 20), c3 = E.bill('STOCK', 10000, 10000, 20);
check('Charges match a hand-worked bill', near(c1.stt, 110) && near(c1.exchange, 25.79) && near(c1.stamp, 12) && near(c1.gst, 11.99) && near(c1.total, 200.62) && near(c2.stt, 14.14) && near(c2.total, 69.11) && near(c3.brokerage, 6), `Rs ${c1.total.toFixed(2)}, Rs ${c2.total.toFixed(2)}`);
const legs = [[-1, 90, 60, 75], [1, 45, 30, 75]].map(([dir, entry, ltp, qty]) => ({ key: 'k', strike: 1, call: true, dir, qty, entry, ltp })), rs = E.result({ kind: 'MULTI', legs, dir: 1, qty: 75, entry: 0, ltp: 0 }, 20);
check('A strategy adds up its legs', near(rs.gross, (30 - 15) * 75) && rs.pnl < rs.gross && near(rs.pnl, rs.gross - rs.charges - rs.slip), `Rs ${rs.gross} before, Rs ${rs.pnl} after costs`);
const h = E.habits([[4, 100, 101, 99, 100, 1], [5, 101, 103, 99.5, 102.5, 1], [6, 102, 102.4, 101, 101.5, 1], [7, 101.5, 104, 100.5, 103.6, 1]].map(([d, ...x]) => [Date.UTC(2027, 0, d), ...x]));
check('Stock habits are counted correctly', JSON.stringify([h.days, h.gapUp, h.gapDown, h.brk, h.afterUp]) === JSON.stringify([3, [1, 1], [0, 1], { high: 1, low: 0, both: 1, inside: 1 }, [0, 1]]), JSON.stringify(h));
const days = [...new Set(m.nifty.t.map(dayOf))], end = days.at(-1), tide = E.breadth(m.stocks.map((s) => new Series(s.bars)), end), lift = (b, k) => ({ ...b, c: b.c.map((x, i) => x * (1 + k * Math.max(0, days.indexOf(dayOf(b.t[i])) - days.length + 8))) });
check('Breadth counts every stock once', tide.up.length === 75 && tide.up.every((u, i) => u + tide.down[i] <= m.stocks.length && u + tide.down[i] > m.stocks.length * 0.8), `${tide.up.length} steps, ${m.stocks.length} stocks`);
const grp = (k) => Array.from({ length: 4 }, () => ({ b: lift(m.nifty, k), ltp: 0 })), map = E.rotation(new Map([['Strong', grp(0.01)], ['Weak', grp(-0.01)], ['Same', grp(0)]]), { b: m.nifty, ltp: 0 }, end), last = (n) => map.find((x) => x.name === n).path.at(-1);
check('The sector map puts strength on the right', last('Strong').x > 1 && last('Weak').x < -1 && Math.abs(last('Same').x) < 0.01, map.map((x) => x.name + ' ' + x.path.at(-1).x).join(', '));
const T = (d, c, oi) => [Date.UTC(2026, 11, d), c, c, c, c, 1, oi], roll = E.positions([T(22, 100, 132900000), T(23, 99, 94800000)], [T(22, 100, 31700000), T(23, 99, 68700000)], '2026-12-29'), after = E.positions([T(28, 100, 5e7), T(29, 101, 9e7)], [], '2027-01-26');
check('Open interest adds both months, and skips expiry and split days', near(roll.oi, -0.67) && near(roll.chg, -1) && after.oi === null && roll.day === '2026-12-23' && E.positions([T(22, 56000, 2e5), T(23, 2968, 43e5)], [], '2026-12-29').oi === null, `${roll.oi.toFixed(2)}% where the live count said +29%`);
check('A wrapped open interest count is put right', E.unwrap(-183800000, 4115000000) === 4111167296 && E.unwrap(99000000, 94800000) === 99000000 && E.unwrap(799200000, 5102400000) === 5094167296, 'IDEA, 24 Dec 2026');
const g1 = new E.Gate([[5, 60000]]); for (let i = 0; i < 4; i++) await g1.wait(0); const g2 = new E.Gate([[5, 60000]]); g2.resume(g1.used()); g2.resume(g1.used());
check('A reload keeps counting the same request limit', g2.left === 1, `${g2.left} of 5 left`);
console.log(bad ? `${bad} check(s) failed.` : 'All checks passed.'); process.exit(bad);

// npm test, fourth part: bad data must never look good. Each check that starts with "Fault" was reproduced in version 5 first.
import { build } from 'esbuild';
const pack = async (code) => {
  const out = await build({ stdin: { contents: code, resolveDir: 'test', loader: 'ts' }, bundle: true, format: 'esm', write: false });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text + '//' + Math.random()).toString('base64'));
};
const E = await pack(
  ['core', 'feed', 'scanner', 'trades', 'health', 'quality', 'swing'].map((f) => `export * from '../src/engine/${f}';`).join(''),
);
let bad = 0;
const check = (name, ok, info = '') => {
  console.log(ok ? 'PASS' : 'FAIL', name, info);
  if (!ok) bad++;
};
const M = 60000;
const day = E.dayOf(Date.parse('2026-12-28T00:00:00Z'));
const noon = day * 86400000 + 11 * 60 * M;
/** A scanner with a clock that stands still, and one share. */
const make = (more = {}) => {
  const s = new E.Scanner();
  let now = noon;
  Object.defineProperty(s.feed, 'now', { get: () => now });
  s.day = day;
  s.closed = {};
  s.feed.skew = 0;
  s.feed.okAt = Date.now();
  const x = s.addSlot({ symbol: 'AAA', name: 'A', key: 'NSE_EQ|A', futKey: 'f', lot: 1, isIndex: false, expiries: [], ...more });
  return { s, x, go: (t) => (now = t) };
};

// ---------- Requests
{
  const { s, go } = make(),
    n = s.addSlot({ symbol: 'NIFTY', name: 'Nifty 50', key: 'NSE_INDEX|Nifty 50', futKey: 'n', lot: 65, isIndex: true, expiries: [] });
  n.s = { n: 1 };
  n.ltp = 25000;
  n.ltpAt = n.read = noon - 90000;
  s.pickLeaders = () => {};
  s.slots.delete('AAA');
  s.spentPeek = Array(200).fill(Date.now());
  s.started = Date.now();
  const asked = [];
  s.look = async (w) => {
    asked.push(w);
    n.read = n.ltpAt = noon;
  };
  let k = 0;
  await s.clock(() => k++ < 2);
  check(
    'Fault 10: the Nifty is read again as soon as a newer minute can be there, even when the other spare reads are used up',
    asked.join() === 'NIFTY',
    asked.join(),
  );
  go(noon + 20000);
  k = 0;
  await s.clock(() => k++ < 2);
  check('It is not read more often than needed', asked.length === 1);
  s.spentNifty = Array(50).fill(Date.now());
  go(noon + 90000);
  k = 0;
  await s.clock(() => k++ < 2);
  check('It never takes more than 50 of the 2,000 requests in 30 minutes', asked.length === 1);
}
{
  const { s, x } = make();
  let asked = 0;
  s.feed.today = async () => {
    asked++;
    await new Promise((ok) => setTimeout(ok, 30));
    return { t: [noon - M], o: [1], h: [1], l: [1], c: [100], v: [1] };
  };
  await Promise.all([s.peek('AAA', 0.4), s.peek('AAA', 0.4), s.peek('AAA', 0.4)]);
  const one = asked;
  await Promise.all([s.peek('AAA', 0.4), s.peek('AAA')]);
  check(
    'The same price is asked for once, and somebody who waits gets a request of their own',
    one === 1 && asked === 3 && x.ltp === 100,
    `${one}, ${asked}`,
  );
}
{
  const { s } = make({ futKey: null });
  const four = Date.now() - 4 * M;
  s.spentLoad = Array(464).fill(four);
  const w = s.waits;
  s.spentLoad = Array(300).fill(four);
  check(
    'Data Health says how many smaller stocks wait for the request limit, and how long',
    w.n === 1 && w.minutes === 26 && s.waits === null,
    JSON.stringify(w),
  );
}

{
  const at = (h, m, sec) => day * 86400000 + ((h * 60 + m) * 60 + sec) * 1000,
    T = E.tradedBy;
  check(
    'Fault 11: a 5-minute candle read at 14:58:24 only holds trades up to 14:57:00, so it is not called a trade of this moment',
    T(at(14, 55, 0), 5, at(14, 58, 24)) === at(14, 57, 0) && T(at(14, 55, 0), 5, at(14, 58, 31)) === at(14, 58, 0),
  );
  check(
    'A finished candle is dated at its end, a one-minute candle too, and nothing lies in the future',
    T(at(14, 50, 0), 5, at(14, 58, 24)) === at(14, 55, 0) &&
      T(at(14, 57, 0), 1, at(14, 58, 26)) === at(14, 58, 0) &&
      T(at(9, 15, 0), 5, at(9, 15, 40)) === at(9, 15, 40),
  );
  const { s, x } = make();
  s.price(x, 100, noon - 30000);
  const minute = [s.fresh(x), s.seen(x).byMinute];
  s.price(x, 100.1, noon - 1000, true);
  check(
    'A price from a one-minute candle is called Delayed, a trade that was sent at once is called Live',
    minute.join() === 'delayed,true' && s.fresh(x) === 'live',
  );
}
{
  const { s, x, go } = make(),
    start = day * 86400000 + (14 * 60 + 55) * M,
    bars = { t: [start - 5 * M, start], o: [1, 1], h: [2, 2], l: [1, 1], c: [1.5, 1.6], v: [9, 9] };
  s.feed.today = async () => bars;
  s.compute = () => {};
  x.hist = { t: [], o: [], h: [], l: [], c: [], v: [] };
  go(start + 5 * M + 4000);
  await s.refresh(x, 1);
  const early = x.today.t.length;
  go(start + 5 * M + 31000);
  await s.refresh(x, 1);
  check(
    'Fault 12: signals wait until the last minute of a candle is there: not after 4 seconds, but after 30',
    early === 1 && x.today.t.length === 2,
    `${early}, then ${x.today.t.length}`,
  );
}

{
  const { s } = make({ futKey: 'f' });
  s.addSlot({ symbol: 'NIFTY', name: 'Nifty 50', key: 'n', futKey: 'n', lot: 65, isIndex: true, expiries: [] }).hist = {};
  s.slots.get('NIFTY').at = noon;
  const old = s.addSlot({ symbol: 'OLD', name: 'O', key: 'NSE_EQ|O', futKey: 'o', lot: 1, isIndex: false, expiries: [] }),
    small = s.addSlot({ symbol: 'SMALL', name: 'S', key: 'NSE_EQ|S', futKey: null, lot: 1, isIndex: false, expiries: [] });
  old.hist = {};
  old.at = noon - 20 * M;
  s.spentLoad = Array(500).fill(Date.now());
  const turn = [];
  for (let i = 0; i < 3; i++) {
    const j = s.next();
    turn.push(j?.st.symbol);
    if (j) {
      j.tried = true;
      if (j === old) j.busy = true;
    }
  }
  check(
    'After a reload the kept candles of all stocks come first, also when the request limit is used up',
    turn.join() === 'AAA,SMALL,AAA',
    turn.join(),
  );
}

{
  const { s, x, go } = make(),
    n = s.addSlot({ symbol: 'NIFTY', name: 'Nifty 50', key: 'n', futKey: 'n', lot: 65, isIndex: true, expiries: [] });
  for (const y of [n, x]) {
    y.hist = {};
    y.tried = true;
    y.at = noon - 12 * M;
  }
  n.at = noon;
  x.bad = 1;
  x.failed = noon - 5000;
  const soon = s.next();
  go(noon + 16000);
  const again = s.next();
  x.bad = 4;
  x.failed = noon + 16000;
  go(noon + 60000);
  n.at = noon + 60000;
  const rest = s.next();
  s.feed.back = () => s.reload();
  s.feed.back();
  const back = s.next();
  n.at = noon - 12 * M;
  n.bad = 1;
  n.failed = noon + 59000;
  const other = s.next();
  check(
    'Fault 14: a stock that could not be read is tried again after 20 seconds, rests after four failures, and is read at once when the service is back',
    soon === null && again === x && rest === null && back === x && x.at === noon - 12 * M,
  );
  check('A Nifty that does not load does not hold up all other stocks', other === x);
}

// ---------- Paper trades between two prices of a minute
{
  const at = (h, m, sec = 0) => day * 86400000 + ((h * 60 + m) * 60 + sec) * 1000;
  const trade = (more = {}) => ({
    id: 'q' + Math.random(),
    setupId: 'q',
    symbol: 'AAA',
    kind: 'STOCK',
    label: 'AAA shares',
    key: 'k',
    underKey: 'k',
    dir: 1,
    qty: 10,
    entry: 100,
    stop: 98,
    target: 104,
    ltp: 100,
    opened: at(11, 0, 20),
    closed: null,
    status: 'Open',
    setup: 'x',
    risk: 20,
    margin: 200,
    ...more,
  });
  const minute = (list) => ({
    t: list.map((x) => x[0]),
    o: list.map((x) => x[1]),
    h: list.map((x) => x[2]),
    l: list.map((x) => x[3]),
    c: list.map((x) => x[4]),
    v: list.map(() => 1),
  });
  const run = (t, ...sets) => {
    const b = new E.TradeBook();
    b.list = [t];
    const news = sets.flatMap((q) => b.minutes('k', minute(q), false).map((n) => n.what));
    return { t, news, b };
  };
  const dip = [
    [at(11, 0), 100, 100.4, 97.5, 100.1],
    [at(11, 1), 100.1, 100.3, 97.9, 100.2],
  ];
  const a = run(trade(), dip.slice(0, 1), dip, dip);
  const old = new E.TradeBook();
  old.list = [trade()];
  old.tick(() => 100.2, at(11, 2, 10), true);
  check(
    'Fault 13: a stop loss touched inside a minute ends the paper trade at the stop, and only once',
    a.t.status === 'Stop' && a.t.ltp === 98 && a.t.closed === at(11, 2) && a.news.join() === 'Stop' && old.list[0].status === 'Open',
    `the price at the end of each minute alone says ${old.list[0].status}`,
  );
  check(
    'The minute in which the trade opened is left out, because it also holds earlier prices',
    run(trade(), dip.slice(0, 1)).t.status === 'Open',
  );
  const gap = run(trade(), [[at(11, 1), 97, 97.5, 96.8, 97.2]]).t,
    both = run(trade(), [[at(11, 1), 100, 104.5, 97.9, 101]]).t;
  check(
    'A jump over the stop fills at the first price after it, and the stop counts before the target',
    gap.ltp === 97 && gap.status === 'Stop' && both.status === 'Stop' && both.ltp === 98,
  );
  const h = run(
    trade({ x1: 102, qty: 10 }),
    [[at(11, 1), 100, 102.1, 99.9, 101]],
    [
      [at(11, 1), 100, 102.1, 99.9, 101],
      [at(11, 2), 101, 101.2, 99.9, 100.5],
    ],
  );
  check(
    'Exit price 1 inside a minute books half and moves the stop to the entry, the next minute can end the rest there',
    h.news.join() === 'half,Stop' && h.t.half.qty === 5 && h.t.half.px === 102,
    h.news.join(),
  );
  const s1 = run(trade({ dir: -1, stop: 102, target: 96 }), [[at(11, 1), 100, 100.5, 95.9, 97]]).t,
    late = run(trade({ opened: at(15, 14, 10) }), [[at(15, 15), 100, 100, 90, 99]]).t,
    mad = run(trade(), [[at(11, 1), 100, 100.2, 1, 100.1]]).t;
  check(
    'It works for sold shares too, never after 15:15, and never on an absurd low',
    s1.status === 'Target' && s1.ltp === 96 && late.status === 'Open' && mad.status === 'Open',
  );
}

// ---------- Strange prices
{
  const { s, x, go } = make();
  s.price(x, 100, noon - 1000, true);
  s.price(x, 101, noon + 3600000, true);
  go(noon + M);
  s.price(x, 95, noon + 59000, true);
  check(
    'Fault 1: a trade time in the future is not believed, and the real price goes on',
    x.ltp === 95 && s.refusals === 1 && s.fresh(x) === 'live',
  );
}
{
  const { s, x } = make();
  s.price(x, 100, noon - 5000, true);
  s.price(x, 1, noon - 4000, true);
  const held = [x.ltp, s.fresh(x), s.hold({ ...x, s: { n: 1 } }) ?? ''];
  s.price(x, 100.2, noon - 3000, true);
  check(
    'Fault 2: one absurd price is held back, the label says Invalid, and the next good price ends it',
    held[0] === 100 && held[1] === 'bad' && x.ltp === 100.2 && s.fresh(x) === 'live' && !x.odd,
    `${E.QUALITY[held[1]]}, last good price ${held[0]}`,
  );
}
{
  const { s, x } = make();
  s.price(x, 100, noon - 5000, true);
  s.price(x, 112, noon - 4000, true);
  const first = x.ltp;
  s.price(x, 112.4, noon - 3000, true);
  check(
    'A real jump is believed as soon as a second, later trade says the same',
    first === 100 && x.ltp === 112.4 && /was real/.test(s.diary.lines.at(-1).text),
  );
  s.price(x, 130, noon - 2000, true);
  s.price(x, 130, noon - 2000, true);
  check('The same trade seen twice proves nothing', x.ltp === 112.4 && s.fresh(x) === 'bad');
}
{
  const { s, x, go } = make();
  s.price(x, 100, noon - 5000);
  s.price(x, 130, noon);
  go(noon + 10000);
  s.price(x, 130, noon + 10000);
  const same = x.ltp;
  s.price(x, 130.5, noon + 20000);
  const other = x.ltp;
  check(
    'Without exact trade times: the same number read again after ten seconds proves nothing, a different one close by does',
    same === 100 && other === 130.5,
  );
  const b = make();
  b.s.price(b.x, 100, noon - 5000);
  b.s.price(b.x, 130, noon);
  b.go(noon + 65000);
  b.s.price(b.x, 130, noon + 65000);
  check('After a full minute the same number is a new trade', b.x.ltp === 130);
}
{
  const { s, x } = make();
  x.band = [90, 110];
  s.price(x, 100, noon - 5000, true);
  s.price(x, 111, noon - 4000, true);
  s.price(x, 111, noon - 3000, true);
  check('A price outside the limits of NSE is never used, however often it comes', x.ltp === 100 && s.refused[0].why.includes('NSE'));
}
{
  const n = { ltp: 25000, at: noon - 20000 };
  const leap = (px, gap, sort, from = 100) => E.leap({ ltp: from, at: noon - gap }, { ltp: px, at: noon }, sort);
  check(
    'Normal moves pass: 5% in a share, 2% in the Nifty, a doubled option, a 15% gap at the opening',
    !leap(105, 5000, 'share') &&
      !E.leap(n, { ltp: 25500, at: noon }, 'index') &&
      !leap(200, 5000, 'contract') &&
      !leap(115, 18 * 3600000, 'share') &&
      !leap(0.4, 5000, 'contract', 0.1),
  );
  check(
    'Strange moves wait: 9% in a share, 4% in the Nifty, an option at a quarter of its price',
    leap(109, 5000, 'share') && E.leap(n, { ltp: 26000, at: noon }, 'index') && leap(25, 5000, 'contract'),
  );
  const v = make({ symbol: 'VIX', isIndex: true });
  v.s.price(v.x, 13, noon - 5000, true);
  v.s.price(v.x, 13.8, noon - 4000, true);
  check('India VIX may move 6% at once', v.x.ltp === 13.8);
}
{
  const { s, x } = make();
  s.price(x, 100, noon - 5000, true);
  const t = {
    id: '1',
    symbol: 'AAA',
    kind: 'STOCK',
    label: 'AAA shares',
    dir: 1,
    qty: 10,
    entry: 100,
    ltp: 100,
    stop: 95,
    target: 110,
    key: 'NSE_EQ|A',
    underKey: 'NSE_EQ|A',
    opened: noon,
    closed: null,
    status: 'Open',
    setup: 'x',
    isIndex: false,
  };
  s.book.save = () => {};
  s.book.list.push(t);
  const tick = () => s.book.tick((k) => s.priceOf(k), noon, true);
  s.price(x, 1, noon - 4000, true);
  tick();
  const after = t.status;
  s.price(x, 100.1, noon - 3000, true);
  s.price(x, 94.8, noon - 2000, true);
  tick();
  check(
    'Fault 3: one absurd price does not hit the stop loss of a paper trade, a real one does',
    after === 'Open' && t.status === 'Stop' && t.ltp === 94.8,
    `after the absurd price: ${after}, after the real one: ${t.status} at ${t.ltp}`,
  );
}
{
  const { s, x } = make();
  Object.defineProperty(s, 'marketDay', { get: () => true });
  s.price(x, 100, noon - 5000, true);
  const deal = async (key, px) => {
    s.feed.contract = async () => ({ ltp: px, vol: 1, oi: 1, t: noon });
    return s.dealPrice(key, 'This one').catch((e) => e.message);
  };
  const a = await deal('NSE_EQ|A', 140);
  const b = await deal('NSE_EQ|A', 100.5);
  s.legs.set('opt', { ltp: 50, vol: 1, oi: 1, prevOi: 0, at: Date.now(), t: noon - 1000, today: true });
  const c = await deal('opt', 5);
  const d = await deal('opt', 60);
  check(
    'No paper trade opens or closes at a strange price, for shares and for options',
    /far from the last price/.test(a) && b === 100.5 && /far from the last price/.test(c) && d === 60,
    a,
  );
}

// ---------- Old prices that looked new
{
  const { s } = make();
  Object.defineProperty(s, 'marketDay', { get: () => true });
  s.all = [{ symbol: 'QUIET', name: 'Q', key: 'q', futKey: null, isIndex: false, expiries: [] }];
  s.feed.token = 'x';
  s.bulkRows.set('QUIET', { ltp: 10, prev: 10, vol: 0, avg: 0, t: 0 });
  check('Fault 4: a share without a trade time is not called live', s.snapshot().extra[0].fresh === 'old');
  s.onTick({ key: 'NSE_EQ|A', ltp: 55, prev: 50, t: 0 });
  check('Fault 4: nor does a message without a trade time set its price', s.slots.get('AAA').ltp === 0);
}
{
  const { s } = make();
  Object.defineProperty(s, 'marketDay', { get: () => true });
  const put = (vol, ltp = 20) =>
    s.legs.set('o', { ltp, vol, oi: 1, prevOi: 0, at: Date.now(), t: s.tradedAt('o', ltp, vol), today: vol > 0 });
  put(500);
  const first = s.legFresh(s.legs.get('o'));
  put(500);
  const same = s.legFresh(s.legs.get('o'));
  put(650);
  check(
    'Fault 5: an option is called live only after a trade was really seen',
    first === 'old' && same === 'old' && s.legFresh(s.legs.get('o')) === 'live',
  );
}

// ---------- Broken connection
{
  const { s, x } = make();
  Object.defineProperty(s, 'marketDay', { get: () => true });
  s.price(x, 100, noon - 5000, true);
  s.feed.okAt = Date.now() - 45000;
  s.feed.failed = { at: Date.now(), text: 'x' };
  const now = s.fresh(x);
  x.ltpAt = noon - 3 * M;
  const later = s.fresh(x);
  const why = s.hold({ ...x, s: { n: 1 } });
  check(
    'When the price service does not answer, prices say Disconnected and new signals wait',
    now === 'live' && later === 'off' && /does not answer/.test(why),
    why,
  );
  const step = (fresh) => E.enterStep({ dir: 1, lo: 98, hi: 102 }, { ltp: 100, seen: { fresh } });
  check(
    'No Enter now on a stale, disconnected or invalid price',
    ['old', 'off', 'bad'].every((f) => step(f) === 'Old price') && step('none') === 'No price' && step('live') === 'Enter now',
  );
}
{
  const { s, go } = make();
  Object.defineProperty(s, 'marketDay', { get: () => true });
  go(day * 86400000 + (15 * 60 + 35) * M);
  const a = [s.open, s.foOpen];
  go(day * 86400000 + (15 * 60 + 41) * M);
  check('Fault 6: futures and options stay open until 15:40, shares close at 15:30', a.join() === 'false,true' && !s.foOpen);
}

// ---------- Damaged candles
{
  const f = new E.Feed('');
  const c = (t, o, h, l, k) => [`2026-12-28T${t}:00+05:30`, o, h, l, k, 5, 0];
  f.get = async () => ({
    candles: [
      c('10:00', 100, 101, 99, 100),
      c('10:05', 100, 90, 110, 100),
      c('10:10', 100, 101, 0, 100),
      c('10:15', null, 101, 99, 100),
      c('10:20', 100, 101, 1, 100),
      c('10:25', 100, 100, 100, 100),
    ],
  });
  const b = await f.today('k');
  check('Fault 7: damaged candles are left out and counted', b.t.length === 2 && E.damaged.n === 4, `${b.t.length} of 6 kept`);
}

// ---------- The live connection
const vi = (n) => {
  const a = [];
  while (n > 127) {
    a.push((n & 127) | 128);
    n = Math.floor(n / 128);
  }
  a.push(n);
  return a;
};
const f = (no, w, body) => [...vi(no * 8 + w), ...(w === 2 ? vi(body.length) : []), ...body];
const dbl = (x) => [...new Uint8Array(new Float64Array([x]).buffer)];
const str = (s) => [...new TextEncoder().encode(s)];
const ltpc = [...f(1, 1, dbl(88.05)), ...f(2, 0, vi(1798086600000)), ...f(4, 1, dbl(90))];
const quote = (b, a) => [...f(1, 0, vi(75)), ...f(2, 1, dbl(b)), ...f(3, 0, vi(150)), ...f(4, 1, dbl(a))];
const greeks = [0.5, -8.5, 0.0007, 16.7, 3.9].flatMap((v, i) => f(i + 1, 1, dbl(v)));
{
  const full = f(
    2,
    2,
    f(1, 2, [
      ...f(1, 2, ltpc),
      ...f(2, 2, [...f(1, 2, quote(88, 88.1)), ...f(1, 2, quote(87.95, 88.2))]),
      ...f(3, 2, greeks),
      ...f(5, 1, dbl(87.5)),
      ...f(6, 0, vi(919725)),
      ...f(7, 1, dbl(256800)),
      ...f(8, 1, dbl(0.13)),
    ]),
  );
  const first = f(3, 2, [
    ...f(1, 2, ltpc),
    ...f(2, 2, quote(88, 88.1)),
    ...f(3, 2, greeks),
    ...f(4, 0, vi(919725)),
    ...f(5, 1, dbl(256800)),
    ...f(6, 1, dbl(0.13)),
  ]);
  const entry = (k, feed) => f(2, 2, [...f(1, 2, str(k)), ...f(2, 2, feed)]);
  const info = f(4, 2, [
    ...f(1, 2, [...f(1, 2, str('NSE_EQ')), ...f(2, 0, vi(3))]),
    ...f(1, 2, [...f(1, 2, str('NSE_FO')), ...f(2, 0, vi(2))]),
  ]);
  const r = E.readFeed(new Uint8Array([...entry('NSE_FO|1', full), ...entry('NSE_FO|2', first), ...info, ...f(3, 0, vi(1798086600000))]));
  const good = (t) =>
    t.ltp === 88.05 &&
    t.prev === 90 &&
    t.more.bid === 88 &&
    t.more.ask === 88.1 &&
    t.more.bidQty === 75 &&
    t.more.askQty === 150 &&
    t.more.vol === 919725 &&
    t.more.oi === 256800 &&
    t.more.iv === 0.13 &&
    t.more.delta === 0.5 &&
    t.more.gamma === 0.0007 &&
    t.more.rho === 3.9;
  check(
    'Buyer, seller, volume, open interest and Greeks are read from both message shapes',
    r.ticks.length === 2 && r.ticks.every(good) && r.ticks[0].more.avg === 87.5,
  );
  check('What the exchange says about each segment is read', r.status.NSE_EQ === 'closed' && r.status.NSE_FO === 'open');
}
{
  const sent = [];
  const W = globalThis.WebSocket;
  globalThis.WebSocket = class {
    constructor() {
      queueMicrotask(() => this.onopen());
    }
    send(b) {
      const m = JSON.parse(new TextDecoder().decode(b));
      sent.push([m.method, m.data.mode, m.data.instrumentKeys.join('+')].join(' '));
    }
    close() {}
  };
  const feed = new E.Feed('t');
  feed.get = async () => ({ authorized_redirect_uri: 'wss://a.upstox.com/x' });
  const stop = feed.stream(
    ['a', 'b'],
    () => {},
    () => {},
    () => false,
  );
  await new Promise((r) => setTimeout(r, 20));
  stop.want(['a', 'b', 'c'], ['b', 'd']);
  const one = sent.splice(0);
  stop.want(['a', 'b', 'c'], ['b', 'd']);
  const none = sent.length;
  stop.want(['a', 'c'], ['a']);
  stop();
  globalThis.WebSocket = W;
  check(
    'Fault 8: shares that join later are streamed too, and nothing is asked for twice',
    one.join('; ') === 'sub ltpc a+b; sub ltpc c; sub full d; change_mode full b' &&
      none === 0 &&
      sent.join('; ') === 'unsub ltpc b+d; change_mode full a',
    one.join('; '),
  );
}

// ---------- Storage
{
  /** A small stand-in for IndexedDB whose disk is full while `full()` says so. */
  const fake = (full) => {
    const disk = new Map();
    const store = {
      put: (v, k) => {
        if (full(disk, k)) throw new Error('full');
        disk.set(k, structuredClone(v));
      },
      get: (k) => {
        const q = {};
        queueMicrotask(() => {
          q.result = disk.get(k);
          q.onsuccess?.();
        });
        return q;
      },
      delete: (r) => [...disk.keys()].filter((k) => k >= r.a && k <= r.b).forEach((k) => disk.delete(k)),
    };
    const db = {
      transaction: () => {
        const t = { objectStore: () => store };
        setTimeout(() => t.oncomplete?.(), 0);
        return t;
      },
    };
    globalThis.IDBKeyRange = { bound: (a, b) => ({ a, b }) };
    globalThis.indexedDB = {
      open: () => {
        const r = { result: db };
        queueMicrotask(() => r.onsuccess());
        return r;
      },
    };
    return disk;
  };
  const old = globalThis.indexedDB;
  let disk = fake(() => true);
  const S = await pack(`export * from '../src/engine/store';`);
  await S.save('trades2', [1, 2, 3]);
  check(
    'Fault 9: when the storage is full, trades stay in memory and the person is told',
    JSON.stringify(await S.load('trades2')) === '[1,2,3]' && /full/.test(S.storage.text),
  );
  disk = fake((d, k) => k === 'trades2' && d.has('c2:A'));
  const S2 = await pack(`export * from '../src/engine/store';`);
  await S2.save('c2:A', 'prices');
  await S2.save('trades2', [1]);
  check('Old prices make room for trades, never the other way round', disk.has('trades2') && !disk.has('c2:A') && S2.storage.text === null);
  globalThis.indexedDB = undefined;
  const S3 = await pack(`export * from '../src/engine/store';`);
  await S3.save('trades2', [7]);
  check('A browser that saves nothing says so', /does not let the site save/.test(S3.storage.text) && (await S3.load('trades2'))[0] === 7);
  globalThis.indexedDB = old;
}

// ---------- Small parts
{
  const exp = Math.floor(Date.now() / 1000) + 5 * 86400;
  const token = ['h', Buffer.from(JSON.stringify({ exp })).toString('base64url'), 's'].join('.');
  const { s } = make();
  s.feed.token = token;
  check(
    'The end of the token is read from the token itself, and the app warns two weeks before',
    E.tokenEnds(token) === exp * 1000 && E.tokenEnds('nonsense') === null && /ends in [45] days/.test(s.tokenWarning),
    s.tokenWarning,
  );
  const sp = E.spreadOf({ bid: 99.9, ask: 100.1, bidQty: 1, askQty: 1, at: 0 });
  check(
    'Spread, and none when a side is missing or both cross',
    Math.abs(sp.rs - 0.2) < 1e-9 &&
      Math.abs(sp.pct - 0.2) < 1e-9 &&
      E.spreadOf({ bid: 0, ask: 5 }) === null &&
      E.spreadOf({ bid: 6, ask: 5 }) === null &&
      E.spreadOf(null) === null,
  );
  const v = E.speed([5, 1, 3, 2, 4, 100]);
  check('Answer times: the usual one and a slow one', v.usual === 3 && v.slow === 5 && E.speed([]) === null);
  const d = new E.Diary();
  for (let i = 0; i < 5; i++) d.add('connection', 'x', i * M);
  d.add('price', 'y', 6 * M);
  for (let i = 0; i < 300; i++) d.add('price', 'n' + i, 7 * M);
  check('The diary counts repeats and never grows past 200 lines', d.lines.length === 200 && d.dirty);
  const one = new E.Diary();
  for (let i = 0; i < 5; i++) one.add('connection', 'x', i * M);
  check('Five equal messages are one line', one.lines.length === 1 && one.lines[0].n === 5);
}
console.log(bad ? `${bad} check(s) failed.` : 'All checks passed.');
process.exit(bad);

import { useEffect, useMemo, useRef, useState } from 'react';
import { Habits, Oi, StockView, clock, crore, cx, day, errorText, keep, price, recall, rupees, signed, api as store, useApi } from '../api';
import { Button, Choice, Notice, Num, Seg, TradeLine, Verdict } from '../design/kit';
import { sharesFor } from '../engine/risk';
import { NAMES } from '../engine/signals';
import { useLoop } from '../hooks';
import { Chart, Level, Study } from '../parts/Chart';
import { Outside } from '../parts/Idea';
import { Flash, Ico, STATE, VERDICT } from '../parts/Parts';
import { Ask, Tag, TradeCheck } from '../parts/Safety';
import './Stock.css';

const FRAMES = [
  ['1', '1 min'],
  ['5', '5 min'],
  ['15', '15 min'],
  ['D', '1 year'],
] as const;

export function Stock() {
  const api = useApi();
  const sym = api.symbol;
  const studyList: [Study, string][] = [
    ['super', 'Supertrend'],
    ['bands', 'Bollinger'],
    ['ema50', 'EMA 50'],
    ['rsi', 'RSI'],
  ];
  const [studies, setStudies] = useState<ReadonlySet<Study>>(() => new Set(recall<Study[]>('studies', [])));
  const [hab, setHab] = useState<Habits | null>(null);
  const pc = (a: number[]) => Math.round((100 * a[0]) / Math.max(1, a[1])) + '%';
  const part = (a: number, n: number) => Math.round((100 * a) / n) + '%';
  const top = (w: number[]) => Math.max(0.1, ...w);
  const [frame, setFrame] = useState<string>('5');
  const [lines, setLines] = useState(() => new Set(['y']));
  const [d, setD] = useState<StockView | null>(null);
  const [oi, setOi] = useState<Oi>(null);
  const [error, setError] = useState('');
  const [ask, setAsk] = useState<Ask | null>(null);
  const [said, setSaid] = useState('');
  const [told, setTold] = useState('');
  const [dir, setDir] = useState<1 | -1>(1);
  const [stop, setStop] = useState(0);
  const [target, setTarget] = useState(0);
  const row = api.rows.get(sym) ?? d?.row;
  const starred = api.snap!.watch.includes(sym);
  const signals = api.snap!.setups.filter((x) => x.symbol === sym).slice(0, 4);
  const levels = useMemo(() => {
    const on = lines,
      out: Level[] = [];
    if (!d || d.frame === 'D') return out;
    const l = d.levels,
      x = signals.find((s) => s.state === 'Ready' || s.state === 'Running');
    if (on.has('y'))
      out.push({ price: l.prevHigh, title: 'Prev high', color: '--soft' }, { price: l.prevLow, title: 'Prev low', color: '--soft' });
    if (on.has('o'))
      out.push({ price: l.rangeHigh, title: 'Range high', color: '--amber' }, { price: l.rangeLow, title: 'Range low', color: '--amber' });
    if (on.has('p'))
      out.push(
        { price: l.r1, title: 'R1', color: '--accent' },
        { price: l.pivot, title: 'Pivot', color: '--accent' },
        { price: l.s1, title: 'S1', color: '--accent' },
      );
    if (x) {
      out.push(
        { price: x.entry, title: 'Entry', color: '--soft', solid: true },
        { price: x.stop, title: 'Stop', color: '--short', solid: true },
      );
      if (x.target) out.push({ price: x.target, title: 'Target', color: '--long', solid: true });
    }
    return out;
  }, [d, lines, signals]);
  const plan = useMemo(() => {
    const s = api.snap!,
      r = row,
      k = dir,
      st = stop,
      t = target;
    if (!r || !d || !(k * (r.ltp - st) > 0) || !(k * (t - r.ltp) > 0) || !(st > 0)) return null;
    const risk = Math.abs(r.ltp - st),
      qty = d.isIndex ? d.lot : sharesFor(s.maxRisk, s.capital - s.day.used, s.brokerage, r.ltp, risk);
    return { qty, lose: qty * risk, make: qty * Math.abs(t - r.ltp) };
  }, [api.snap, row, d, dir, stop, target]);
  useEffect(() => {
    setD(null);
    setOi(null);
    setHab(null);
    setSaid('');
    setTold('');
  }, [sym]);
  useEffect(() => setError(''), [sym, frame]);
  const count = useRef(0);
  useEffect(() => void (count.current = 0), [sym, frame]);
  useLoop(
    async (on) => {
      if (!document.hidden)
        try {
          const v = await api.call<StockView>('stock', sym, frame);
          if (!on()) return null;
          setD(v);
          setError('');
          if (d?.row.symbol !== sym) side(v.dir > 0 ? 1 : -1, v);
          if (!hab)
            void api.call<Habits>('habits', sym).then(
              (h) => on() && setHab(h),
              () => {},
            );
          if (count.current++ % 6 === 0)
            void api.call<Oi>('oi', sym).then(
              (x) => on() && setOi(x),
              () => {},
            );
        } catch (e) {
          if (on()) setError(errorText(e));
        }
      return store.snap!.open ? 5000 : 30000;
    },
    [sym, frame],
  );
  function side(k: 1 | -1, view = d) {
    const r = api.rows.get(sym) ?? view?.row;
    if (!view || !r) return;
    setDir(k);
    const w = Math.max(0.004, view.levels.usual / 250) * r.ltp,
      tick = (v: number) => Math.round(v * 20) / 20;
    setStop(tick(r.ltp - k * w));
    setTarget(tick(r.ltp + k * w * 2));
  }

  function study(k: Study) {
    const n = new Set(studies);
    if (!n.delete(k)) n.add(k);
    setStudies(n);
    keep('studies', JSON.stringify([...n]));
  }

  function flip(k: string) {
    setLines((s) => {
      const n = new Set(s);
      if (!n.delete(k)) n.add(k);
      return n;
    });
  }

  async function star() {
    await api.call('star', sym);
    await api.refresh();
  }

  /** Every paper trade goes through the check first. */
  function take(id: string, kind: string) {
    setSaid('');
    setAsk({ check: ['checkTake', id, kind], take: ['take', id, kind] });
  }

  function own(kind: string) {
    setSaid('');
    setAsk({ check: ['checkOwn', sym, kind, dir, stop, target], take: ['takeOwn', sym, kind, dir, stop, target] });
  }

  const [wish, setWish] = useState<number | null>(null);
  async function remind() {
    if (!wish) return setTold('Type a price first.');
    try {
      await api.call('addAlert', sym, wish);
      setTold(`You will hear when it reaches ${price(wish)}. Keep this page open.`);
      setWish(null);
    } catch (e) {
      setTold(errorText(e));
    }
  }
  const s = api.snap!;
  const r = row;
  const h = hab;
  const o = oi;
  const q = plan;
  const b = s.day.block;
  return (
    <div className="part c-stock">
      <div className="head">
        <div>
          <h2>{sym}</h2>
          {d && (
            <p className="soft">
              {d.row.name}
              {d.row.fno ? '' : d.isIndex ? '' : ', intraday shares only'}
            </p>
          )}
        </div>
        {r && (
          <div className="px">
            <Flash v={r.ltp}>{price(r.ltp)}</Flash>
            <span className={cx('chg', r.chg > 0 && 'up', r.chg < 0 && 'dn')}>{signed(r.chg)}%</span>
            <small>
              {s.open ? (
                <>
                  <Tag f={r.fresh} at={r.at} /> {r.at ? 'Last trade ' + r.at.slice(11, 19) : ''}
                </>
              ) : (
                'Closing price, ' + day(s.session!)
              )}
            </small>
          </div>
        )}
        <div className="acts">
          {d && (
            <>
              {!d.isIndex && (
                <Button pressed={starred} onClick={() => star()}>
                  <Ico className={cx(starred && 'fill')} n="star" s={18} /> {starred ? 'In watchlist' : 'Watch'}
                </Button>
              )}
              {(d?.expiries.length ?? 0) > 0 && (
                <>
                  <Button href={'#/options/' + encodeURIComponent(sym)}>Option chain</Button>
                  <Button href={'#/strategy/' + encodeURIComponent(sym)}>Strategy</Button>
                </>
              )}
            </>
          )}
        </div>
      </div>
      <TradeCheck
        ask={ask}
        onDone={(ok) => {
          setAsk(null);
          if (ok) setSaid('Added to your journal.');
        }}
      />
      {error && <Notice>{error}</Notice>}
      {d?.gap && (
        <Notice>
          {d.gap.missing} of {d.gap.want} candles are missing today. The chart and the indicators are not complete.
        </Notice>
      )}
      <div className="cols">
        <div className="main">
          <section className="panel">
            <div className="bar">
              <Seg label="Candle length">
                {FRAMES.map((f) => (
                  <Choice key={f[0]} on={frame === f[0]} onPick={() => setFrame(f[0])}>
                    {f[1]}
                  </Choice>
                ))}
              </Seg>
              <Seg label="Indicators" many>
                {studyList.map((x) => (
                  <Choice key={x[0]} on={studies.has(x[0])} onPick={() => study(x[0])}>
                    {x[1]}
                  </Choice>
                ))}
              </Seg>
              {frame !== 'D' && (
                <Seg label="Lines on the chart" many className="lv">
                  <Choice on={lines.has('y')} onPick={() => flip('y')}>
                    Yesterday
                  </Choice>
                  <Choice on={lines.has('o')} onPick={() => flip('o')}>
                    Opening range
                  </Choice>
                  <Choice on={lines.has('p')} onPick={() => flip('p')}>
                    Pivots
                  </Choice>
                </Seg>
              )}
            </div>
            <div className="chart">
              {d ? (
                <>
                  {d.bars.length ? (
                    <Chart
                      bars={d.bars}
                      view={sym + d.frame}
                      levels={levels}
                      studies={studies}
                      last={s.open ? (row?.ltp ?? null) : undefined}
                    />
                  ) : (
                    <p className="empty">No trades yet.</p>
                  )}
                </>
              ) : (
                <div className="sk" style={{ height: '100%' }} />
              )}
            </div>
            <p className="key">
              {frame !== 'D' ? (
                <>
                  <i className="vw" /> VWAP, the average price paid today{' '}
                  {frame !== '1' && (
                    <>
                      <i className="em" /> EMA 21{' '}
                    </>
                  )}
                </>
              ) : (
                <> Daily candles </>
              )}
            </p>
          </section>
          {d && (
            <section className="panel">
              <h3>
                The chart leans {d.dir > 0 ? 'up' : 'down'}, {Math.abs(d.score)} out of 100
              </h3>
              <ul>
                {d.reasons.map((r, i) => (
                  <li key={i} className={cx(r.side > 0 && 'y', r.side < 0 && 'x')}>
                    {r.text}
                  </li>
                ))}
                {o && (
                  <li className={cx(o.side * d.dir > 0 && 'y', o.side * d.dir < 0 && 'x')}>
                    On {day(o.day, true)} it {o.text} (futures open interest {signed(o.change, 1)}%)
                  </li>
                )}
              </ul>
              <p className="soft sm">This describes the last closed candle. It does not predict the next one.</p>
            </section>
          )}
          {h && (
            <>
              {h.days > 60 && (
                <section className="panel hab">
                  <h3>Its habits over {h.days} trading days</h3>
                  <dl>
                    {h.gapUp[1] > 0 && (
                      <div>
                        <dt>After opening 0.3% or more higher, came back to yesterday’s close</dt>
                        <dd>
                          {pc(h.gapUp)}
                          <small>
                            {h.gapUp[0]} of {h.gapUp[1]} days
                          </small>
                        </dd>
                      </div>
                    )}
                    {h.gapDown[1] > 0 && (
                      <div>
                        <dt>After opening 0.3% or more lower, came back to yesterday’s close</dt>
                        <dd>
                          {pc(h.gapDown)}
                          <small>
                            {h.gapDown[0]} of {h.gapDown[1]} days
                          </small>
                        </dd>
                      </div>
                    )}
                    {h.afterUp[1] > 4 && (
                      <div>
                        <dt>Closed higher the day after a rise of 2% or more</dt>
                        <dd>
                          {pc(h.afterUp)}
                          <small>
                            {h.afterUp[0]} of {h.afterUp[1]} days
                          </small>
                        </dd>
                      </div>
                    )}
                    {h.afterDown[1] > 4 && (
                      <div>
                        <dt>Closed higher the day after a fall of 2% or more</dt>
                        <dd>
                          {pc(h.afterDown)}
                          <small>
                            {h.afterDown[0]} of {h.afterDown[1]} days
                          </small>
                        </dd>
                      </div>
                    )}
                  </dl>
                  <h3 className="gap">Crossing yesterday’s high or low</h3>
                  <div
                    className="brk"
                    role="img"
                    aria-label={
                      'Broke only yesterday’s high on ' +
                      h.brk.high +
                      ' days, only the low on ' +
                      h.brk.low +
                      ', both on ' +
                      h.brk.both +
                      ', neither on ' +
                      h.brk.inside
                    }
                  >
                    <i className="a" style={{ flex: h.brk.high }} />
                    <i className="b" style={{ flex: h.brk.low }} />
                    <i className="c" style={{ flex: h.brk.both }} />
                    <i style={{ flex: h.brk.inside }} />
                  </div>
                  <div className="bk">
                    <span>
                      <i className="a" /> High only <b>{part(h.brk.high, h.days)}</b>
                    </span>
                    <span>
                      <i className="b" /> Low only <b>{part(h.brk.low, h.days)}</b>
                    </span>
                    <span>
                      <i className="c" /> Both <b>{part(h.brk.both, h.days)}</b>
                    </span>
                    <span>
                      <i /> Neither <b>{part(h.brk.inside, h.days)}</b>
                    </span>
                  </div>
                  <h3 className="gap">Usual low to high distance by weekday</h3>
                  <div className="week">
                    {h.week.map((w, i) => (
                      <div key={i}>
                        <i style={{ height: `${(100 * w) / top(h.week)}%` }} />
                        <b>{w.toFixed(1)}%</b>
                        <small>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][i]}</small>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
        <div className="side">
          {signals.map((x) => {
            const k = s.kinds[x.kind];
            return (
              <section key={x.id} className="panel sig">
                <h3>
                  {NAMES[x.kind]}: <span className={cx(x.dir > 0 && 'up', x.dir < 0 && 'dn')}>{x.dir > 0 ? 'buy' : 'sell'}</span> at{' '}
                  {clock(x.time)}
                </h3>
                <TradeLine s={x} />
                <p>
                  {STATE[x.state]}, {x.state === 'Ready' || x.state === 'Running' ? 'now' : 'result'} {signed(x.nowR, 1)}R.
                </p>
                <p className="rec">
                  <Verdict of={k.verdict}>{VERDICT[k.verdict]}</Verdict>
                  <span className="soft">
                    Won {k.win.toFixed(0)}% of {k.n.toLocaleString('en-IN')}, average {signed(k.avg, 2)}R.{' '}
                    <a href="#/proof">See the test</a>
                  </span>
                </p>
                {x.state === 'Running' && x.nowR > 0.4 && (
                  <Notice>Price has already moved {signed(x.nowR, 1)}R from the entry. Joining now means more risk for less reward.</Notice>
                )}
                {x.hold && <Notice>{x.hold}</Notice>}
                {!x.hold && (x.state === 'Ready' || x.state === 'Running') && (
                  <>
                    {x.taken ? (
                      <p className="up">You are paper trading this one.</p>
                    ) : (
                      <>
                        <div className="btns">
                          <span>Paper trade</span>
                          {!x.isIndex && <Button onClick={() => take(x.id, 'STOCK')}>{s.capital ? `${x.qty} shares` : 'Shares'}</Button>}
                          {(d?.expiries.length ?? 0) > 0 && (
                            <>
                              <Button onClick={() => take(x.id, 'FUT')}>Futures</Button>
                              <Button onClick={() => take(x.id, 'OPT')}>{x.dir > 0 ? 'Call' : 'Put'}</Button>
                            </>
                          )}
                        </div>
                        {x.fno && s.capital > 0 && (
                          <p className={cx('sm', x.lotRisk > x.maxRisk && 'dn')}>
                            One futures lot of {x.lot.toLocaleString('en-IN')} loses about {rupees(x.lotRisk)} at the stop
                            {x.lotRisk > x.maxRisk ? ', over your ' + rupees(x.maxRisk) + ' limit' : ''}.
                          </p>
                        )}
                      </>
                    )}
                  </>
                )}
              </section>
            );
          })}
          {d && (
            <>
              <section className="panel">
                <h3>Plan your own trade</h3>
                <Seg label="Buy or sell">
                  <Choice on={dir === 1} onPick={() => side(1)}>
                    Buy
                  </Choice>
                  <Choice on={dir === -1} onPick={() => side(-1)}>
                    Sell
                  </Choice>
                </Seg>
                <div className="two">
                  <Num label="Stop" step={0.05} value={stop} onChange={setStop} />
                  <Num label="Target" step={0.05} value={target} onChange={setTarget} />
                </div>
                {!s.capital ? (
                  <p>
                    <a href="#/risk">Type your capital in Risk Manager</a> to see how many shares fit your limit.
                  </p>
                ) : q ? (
                  <p>
                    {!d.isIndex && (
                      <>
                        <b>{q.qty.toLocaleString('en-IN')} shares</b>, worth {rupees(q.qty * row!.ltp)}.{' '}
                      </>
                    )}{' '}
                    Lose about {rupees(q.lose)} at the stop, make {rupees(q.make)} at the target
                    {d.isIndex ? ' with one futures lot' : ''}, before charges.
                  </p>
                ) : (
                  <p className="soft">
                    For a {dir > 0 ? 'buy, put the stop below' : 'sell, put the stop above'} the price and the target on the other side.
                  </p>
                )}
                <div className="btns">
                  <span>Paper {dir > 0 ? 'buy' : 'sell'}</span>
                  {!d.isIndex && (
                    <Button kind={dir > 0 ? 'buy' : 'sell'} disabled={!plan} onClick={() => own('STOCK')}>
                      Shares
                    </Button>
                  )}
                  {(d?.expiries.length ?? 0) > 0 && (
                    <>
                      <Button disabled={!plan} onClick={() => own('FUT')}>
                        Futures
                      </Button>
                      <Button disabled={!plan} onClick={() => own('OPT')}>
                        {dir > 0 ? 'Call' : 'Put'}
                      </Button>
                    </>
                  )}
                </div>
                {said && (
                  <p className="up" role="status">
                    {said}
                  </p>
                )}
                {b && <Notice>{b}</Notice>}
              </section>
              <MarketData d={d.data} isIndex={d.isIndex} />
              <section className="panel">
                <h3>Price levels</h3>
                <dl>
                  <div>
                    <dt>Today</dt>
                    <dd>
                      {price(d.levels.low)} to {price(d.levels.high)}
                    </dd>
                  </div>
                  <div>
                    <dt>First 15 minutes</dt>
                    <dd>
                      {price(d.levels.rangeLow)} to {price(d.levels.rangeHigh)}
                    </dd>
                  </div>
                  <div>
                    <dt>Yesterday</dt>
                    <dd>
                      {price(d.levels.prevLow)} to {price(d.levels.prevHigh)}
                    </dd>
                  </div>
                  <div>
                    <dt>VWAP</dt>
                    <dd>{price(d.levels.vwap)}</dd>
                  </div>
                  <div>
                    <dt>Central pivot range</dt>
                    <dd>
                      {price(d.levels.cprLow)} to {price(d.levels.cprTop)}
                    </dd>
                  </div>
                  <div>
                    <dt>Pivot S1 and R1</dt>
                    <dd>
                      {price(d.levels.s1)}, {price(d.levels.r1)}
                    </dd>
                  </div>
                  <div>
                    <dt>52 weeks</dt>
                    <dd>
                      {price(d.levels.low52)} to {price(d.levels.high52)}
                    </dd>
                  </div>
                  <div>
                    <dt>Usual daily move</dt>
                    <dd>
                      {d.levels.usual.toFixed(1)}%, {d.levels.used.toFixed(0)}% used today
                    </dd>
                  </div>
                  {!d.isIndex && (
                    <div>
                      <dt>Traded on a usual day</dt>
                      <dd>{crore(d.levels.turnover)}</dd>
                    </div>
                  )}
                </dl>
                {!d.isIndex && d.levels.turnover < 5 && (
                  <Notice>Little money trades here. Getting out at your stop price may not be possible.</Notice>
                )}
              </section>
              {(!d.isIndex || d.expiries.length > 0) && (
                <section className="panel">
                  <h3>Tell me at a price</h3>
                  <div className="btns">
                    <Num label="Alert price" hidden step={0.05} placeholder={price(d.row.ltp)} value={wish} onChange={setWish} />
                    <Button onClick={remind}>Add alert</Button>
                  </div>
                  {told && (
                    <p className="soft" role="status">
                      {told}
                    </p>
                  )}
                </section>
              )}
              {!d.isIndex && (
                <section className="panel">
                  <Outside key={d.row.symbol} symbol={d.row.symbol} />
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const count = (n: number) => Math.round(n).toLocaleString('en-IN');
/** What the exchange says about this share right now. What the source does not give is called unavailable, never guessed. */
function MarketData({ d, isIndex }: { d: StockView['data']; isIndex: boolean }) {
  const no = d.token ? 'Unavailable right now' : 'Needs the token';
  const rows: [string, string][] = [
    ['Last trade on NSE', d.traded ? d.traded.slice(11, 19) : 'None today'],
    ['Price last read', d.read ? d.read.slice(11, 19) : 'Not yet'],
    ['Yesterday’s close', price(d.prev)],
    ...(isIndex
      ? []
      : ([
          ['Best buyer', d.book && d.book.bid > 0 ? `${price(d.book.bid)} for ${count(d.book.bidQty)}` : no],
          ['Best seller', d.book && d.book.ask > 0 ? `${price(d.book.ask)} for ${count(d.book.askQty)}` : no],
          ['Spread between them', d.book?.spread != null ? `${price(d.book.spread)} (${d.book.spreadPct!.toFixed(2)}%)` : no],
          ['NSE allows today', d.band ? `${price(d.band[0])} to ${price(d.band[1])}` : no],
          ['Shares traded today', count(d.vol)],
          ['Usual in a day', d.avgVol ? count(d.avgVol) : 'Unavailable'],
        ] as [string, string][])),
  ];
  return (
    <section className="panel">
      <h3>
        Market data <Tag f={d.fresh} plain />
      </h3>
      {d.odd !== null && (
        <Notice>A price of {price(d.odd)} just came in, far from the last one. It is not used until a second trade says the same.</Notice>
      )}
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {!d.token && !isIndex && (
        <p className="soft sm">
          Buyer, seller and limits come with the <a href="#/settings">free Upstox token</a>.
        </p>
      )}
    </section>
  );
}

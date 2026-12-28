import { useMemo, useState } from 'react';
import { Trade, clock, cx, day, errorText, price, rupees, useApi } from '../api';
import { Button, Notice, Words } from '../design/kit';
import { useEvery } from '../hooks';
import './Trades.css';

const HOW: Record<string, string> = {
  Stop: 'Stop hit',
  Target: 'Target hit',
  Time: 'Closed at 15:15',
  Closed: 'You closed it',
  Split: 'Ended before a split or bonus share',
};
const how = (t: Trade) => (t.swing && t.status === 'Time' ? 'Time was over' : HOW[t.status]);

const W = 800,
  H = 220;

export function Trades() {
  const api = useApi();
  const [list, setList] = useState<Trade[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [more, setMore] = useState(20);
  const [noting, setNoting] = useState('');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const open = list.filter((t) => t.status === 'Open');
  const done = list.filter((t) => t.status !== 'Open');
  const total = done.reduce((a, t) => a + t.pnl, 0);
  const about = (t: Trade) =>
    (t.legs
      ? t.legs.map((l) => `${l.dir > 0 ? 'bought' : 'sold'} ${l.strike} ${l.call ? 'CE' : 'PE'}`).join(', ')
      : `${t.kind === 'OPT' ? 'Bought' : t.dir > 0 ? 'Buy' : 'Sell'} ${t.qty.toLocaleString('en-IN')}`) +
    ' at ' +
    clock(t.openedAt) +
    // A swing trade can be weeks old, so the day matters
    (t.swing ? ` on ${day(t.openedAt)}` : '');
  const stats = useMemo(() => {
    const d = done,
      w = d.filter((t) => t.pnl > 0),
      up = w.reduce((a, t) => a + t.pnl, 0),
      dn = d.filter((t) => t.pnl <= 0).reduce((a, t) => a - t.pnl, 0),
      paid = d.reduce((a, t) => a + t.charges, 0),
      g = d.reduce((a, t) => a + Math.max(0, t.gross), 0);
    return {
      wins: w.length,
      win: d.length ? (100 * w.length) / d.length : 0,
      avg: d.length ? total / d.length : 0,
      factor: dn ? (up / dn).toFixed(2) : up ? 'All won' : '0',
      paid,
      share: g > 0 ? Math.round((100 * paid) / g) + '% of winning trades' : 'and no winners yet',
    };
  }, [done, total]);
  const curve = useMemo(() => {
    let v = 0,
      top = 0,
      fall = 0;
    const pts = [
        0,
        ...[...done].reverse().map((t) => {
          v += t.pnl;
          top = Math.max(top, v);
          fall = Math.max(fall, top - v);
          return v;
        }),
      ],
      hi = Math.max(...pts, 1),
      lo = Math.min(...pts, -1),
      pad = (hi - lo) * 0.08,
      y = (q: number) => ((hi + pad - q) / (hi - lo + 2 * pad)) * H,
      x = (i: number) => (i / Math.max(1, pts.length - 1)) * W,
      line = pts.map((q, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(q).toFixed(1)}`).join('');
    return { fall, zero: y(0), line, area: `${line}L${W} ${y(0)}L0 ${y(0)}Z` };
  }, [done]);
  const days = useMemo(() => {
    const m = new Map<string, { v: number; n: number }>();
    for (const t of done) {
      const k = t.openedAt.slice(0, 10),
        q = m.get(k) ?? { v: 0, n: 0 };
      q.v += t.pnl;
      q.n++;
      m.set(k, q);
    }
    const out: { d: string; v: number; n: number }[] = [],
      now = new Date(api.snap!.now.slice(0, 10) + 'T00:00:00Z'),
      end = +now + (5 - (now.getUTCDay() || 7)) * 864e5;
    for (let t = end - 32 * 864e5; t <= end; t += 864e5) {
      const w = new Date(t).getUTCDay();
      if (w > 0 && w < 6) {
        const d = new Date(t).toISOString().slice(0, 10);
        out.push({ d, ...(m.get(d) ?? { v: 0, n: 0 }) });
      }
    }
    return out;
  }, [done, api.snap]);
  const shade = (v: number) =>
    `color-mix(in srgb, var(${v >= 0 ? '--long' : '--short'}) ${Math.round(18 + 30 * Math.min(1, Math.abs(v) / Math.max(1, api.snap!.day.limit)))}%, var(--panel))`;
  const short = (v: number) => (v < 0 ? '−' : '+') + (Math.abs(v) >= 1000 ? (Math.abs(v) / 1000).toFixed(1) + 'k' : Math.abs(v).toFixed(0));
  useEvery(() => void load(), 2000);
  function by(k: 'setup' | 'hour') {
    const m = new Map<string, Trade[]>();
    for (const t of done) {
      const h = +t.openedAt.slice(11, 13),
        q =
          k === 'setup'
            ? (t.setup ?? 'Other')
            : h < 10
              ? '9:15 to 10:00'
              : h < 12
                ? '10:00 to 12:00'
                : h < 14
                  ? '12:00 to 14:00'
                  : 'After 14:00';
      m.set(q, [...(m.get(q) ?? []), t]);
    }
    return [...m]
      .map(([k, a]) => ({
        k,
        n: a.length,
        win: Math.round((100 * a.filter((t) => t.pnl > 0).length) / a.length),
        v: a.reduce((s, t) => s + t.pnl, 0),
      }))
      .sort((a, b) => b.v - a.v);
  }

  async function load() {
    try {
      setList(await api.call<Trade[]>('trades'));
      setLoaded(true);
    } catch {
      /* next time */
    }
  }

  async function close(id: string) {
    setError('');
    try {
      await api.call('closeTrade', id);
      await api.refresh();
    } catch (e) {
      setError(errorText(e));
    }
    await load();
  }

  async function note(id: string, text: string) {
    await api.call('note', id, text);
    setNoting('');
    await load();
  }

  function csv() {
    const rows = [
      [
        'Opened',
        'Closed',
        'Trade',
        'Setup',
        'Quantity',
        'Entry',
        'Exit',
        'Before charges',
        'Charges',
        'Slippage',
        'Result',
        'Ended',
        'Note',
      ],
      ...done.map((t) => [
        t.openedAt.slice(0, 16),
        String(t.closedAt).slice(0, 16),
        t.label,
        t.setup ?? '',
        t.qty,
        t.entry,
        t.ltp,
        t.gross,
        t.charges,
        t.slip,
        t.pnl,
        how(t),
        t.note ?? '',
      ]),
    ];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob(
        [
          rows
            .map((r) =>
              r
                .map(
                  (v) =>
                    `"${String(v)
                      .replace(/"/g, '""')
                      .replace(/^([=+@])/, "'$1")}"`,
                )
                .join(','),
            )
            .join('\n'),
        ],
        { type: 'text/csv' },
      ),
    );
    a.download = 'paper-trades.csv';
    a.click();
  }
  const s = api.snap!;
  const b = s.day.block;
  return (
    <div className="part c-trades">
      <div className="head">
        <div>
          <h2>{done.length ? 'Paper account: ' + (total >= 0 ? '+' : '') + rupees(total) : 'Your trading journal'}</h2>
          <p className="soft">
            {s.capital ? (
              <>
                {s.day.trades} of {s.day.max} trades used today, {rupees(s.day.pnl)} so far. You stop for the day at a loss of{' '}
                {rupees(s.day.limit)}. No real order is ever sent.
              </>
            ) : (
              'No real order is ever sent.'
            )}
          </p>
        </div>
        {done.length > 0 && <Button onClick={() => csv()}>Save as spreadsheet</Button>}
      </div>
      {b && <Notice>{b}</Notice>}
      {error && <Notice>{error}</Notice>}
      {open.length > 0 && (
        <section className="panel">
          <h3>Running now</h3>
          <p className="soft">
            Live prices, charts and all details are under <a href="#/paper">Paper trades</a>.
          </p>
          <div className="wrap">
            <table>
              <thead>
                <tr>
                  <th className="n">Trade</th>
                  <th>Entry</th>
                  <th>Now</th>
                  <th className="w">Stop</th>
                  <th className="w">Target</th>
                  <th>Result</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {open.map((t) => (
                  <tr key={t.id}>
                    <td className="n">
                      <a href={'#/stock/' + encodeURIComponent(t.symbol)}>{t.label}</a>
                      <small>
                        {about(t)}
                        {t.half && `, half closed at ${price(t.half.px)}`}
                        {t.until && `, stays open until ${day(t.until)} at the latest`}
                      </small>
                    </td>
                    <td>{t.legs ? '' : price(t.entry)}</td>
                    <td>{t.legs ? '' : price(t.ltp)}</td>
                    <td className="w">{t.legs ? (t.stop ? rupees(-t.stop) : 'None') : price(t.stop)}</td>
                    <td className="w">
                      {t.legs ? (t.target ? rupees(t.target) : 'None') : Number.isFinite(t.target) ? price(t.target) : '15:15'}
                    </td>
                    <td>
                      <b className={cx(t.pnl > 0 && 'up', t.pnl < 0 && 'dn')}>{rupees(t.pnl)}</b>
                    </td>
                    <td>
                      <Button onClick={() => close(t.id)}>Close</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {done.length ? (
        <>
          <section className="nums">
            <div className="panel">
              <span>Won</span>
              <b>{stats.win.toFixed(0)}%</b>
              <small>
                {stats.wins} of {done.length}
              </small>
            </div>
            <div className="panel">
              <span>Average trade</span>
              <b className={cx(stats.avg > 0 && 'up', stats.avg < 0 && 'dn')}>{rupees(stats.avg)}</b>
              <small>after charges</small>
            </div>
            <div className="panel">
              <span>Profit factor</span>
              <b>{stats.factor}</b>
              <small>above 1 makes money</small>
            </div>
            <div className="panel">
              <span>Worst fall</span>
              <b className="dn">{rupees(-curve.fall)}</b>
              <small>from the best point</small>
            </div>
            <div className="panel">
              <span>Paid in charges</span>
              <b>{rupees(stats.paid)}</b>
              <small>{stats.share}</small>
            </div>
          </section>
          <div className="cols">
            <section className="panel">
              <h3>Account over time</h3>
              <svg
                className="eq"
                preserveAspectRatio="none"
                role="img"
                viewBox={'0 0 ' + W + ' ' + H}
                aria-label={'Result after ' + done.length + ' trades: ' + rupees(total)}
              >
                <line x1="0" x2={W} y1={curve.zero} y2={curve.zero} />
                <path className={cx('fill', total < 0 && 'neg')} d={curve.area} />
                <path className="ln" d={curve.line} />
              </svg>
              <div className="axis">
                <span>{day(done.at(-1)!.openedAt)}</span>
                <span>{done.length} trades</span>
                <span>{day(done[0].openedAt)}</span>
              </div>
            </section>
            <section className="panel">
              <h3>Day by day</h3>
              <div className="cal" role="table" aria-label="Result per trading day">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((w) => (
                  <span key={w} className="soft sm">
                    {w}
                  </span>
                ))}
                {days.map((d) => (
                  <div
                    key={d.d}
                    className={cx(!d.n && 'no')}
                    title={d.n ? day(d.d) + ': ' + rupees(d.v) + ' in ' + d.n + ' trades' : day(d.d)}
                    style={{ background: d.n ? shade(d.v) : undefined }}
                  >
                    <small>{+d.d.slice(8)}</small>
                    {d.n ? short(d.v) : ''}
                  </div>
                ))}
              </div>
            </section>
            <section className="panel two">
              <div>
                <h3>What works for you</h3>
                <table>
                  <tbody>
                    {by('setup').map((g) => (
                      <tr key={g.k}>
                        <td>{g.k}</td>
                        <td className="soft">
                          {g.n} trade{g.n === 1 ? '' : 's'}, won {g.win}%
                        </td>
                        <td>
                          <b className={cx(g.v > 0 && 'up', g.v < 0 && 'dn')}>{rupees(g.v)}</b>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h3>When you trade best</h3>
                <table>
                  <tbody>
                    {by('hour').map((g) => (
                      <tr key={g.k}>
                        <td>{g.k}</td>
                        <td className="soft">
                          {g.n} trade{g.n === 1 ? '' : 's'}, won {g.win}%
                        </td>
                        <td>
                          <b className={cx(g.v > 0 && 'up', g.v < 0 && 'dn')}>{rupees(g.v)}</b>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
          {done.length < 30 && <p className="soft sm">Under 30 trades, these numbers are mostly luck. Judge a method only after that.</p>}
          <section className="panel">
            <h3>Finished trades</h3>
            <ul>
              {done.slice(0, more).map((t) => (
                <li key={t.id}>
                  <div className="ln1">
                    <a href={'#/stock/' + encodeURIComponent(t.symbol)}>{t.label}</a>
                    <b className={cx(t.pnl > 0 && 'up', t.pnl < 0 && 'dn')}>{rupees(t.pnl)}</b>
                  </div>
                  <p className="soft sm">
                    {day(t.openedAt)}, {about(t)}. {t.legs ? '' : price(t.entry) + ' to ' + price(t.ltp) + '. '}
                    {t.half && `Half closed at ${price(t.half.px)}. `}
                    {how(t)}. Charges {rupees(t.charges)}, slippage {rupees(t.slip)}.
                  </p>
                  {noting === t.id ? (
                    <div className="nt">
                      <Words
                        kind="long"
                        label="Note"
                        placeholder="Why did you take it? What did you learn?"
                        value={draft}
                        onChange={setDraft}
                      />
                      <Button kind="main" onClick={() => note(t.id, draft)}>
                        Save
                      </Button>
                    </div>
                  ) : (
                    <>
                      {t.note && <p className="q">{t.note}</p>}
                      <Button
                        kind="link"
                        className="sm nb"
                        onClick={() => {
                          setNoting(t.id);
                          setDraft(t.note ?? '');
                        }}
                      >
                        {t.note ? 'Edit note' : 'Add a note'}
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {done.length > more && <Button onClick={() => setMore(more + 30)}>Show more</Button>}
          </section>
        </>
      ) : loaded && !open.length ? (
        <section className="panel">
          <h3>Practise with live prices first</h3>
          <p>
            Open a stock and choose Shares, Futures or an option, or build an option strategy. Trades close by themselves at your stop, your
            target or 15:15, with real charges taken off. After a few, this page shows your win rate, your best hours and which setups pay
            you.
          </p>
          <p className="acts">
            <Button kind="main" href="#/signals">
              See today’s signals
            </Button>
            <Button href="#/strategy">Build a strategy</Button>
          </p>
        </section>
      ) : null}
    </div>
  );
}

import { Fragment, useMemo, useState } from 'react';
import { ProofView, cx, day, signed, useApi } from '../api';
import { Button, Notice, Verdict } from '../design/kit';
import { KINDS, Kind, NAMES } from '../engine/signals';
import { useEvery } from '../hooks';
import { VERDICT } from '../parts/Parts';
import { Numbers, RuleProof } from '../parts/RuleProof';
import './Proof.css';
import { HOW } from './Signals';

export function Proof() {
  const api = useApi();
  const [v, setV] = useState<ProofView | null>(null);
  const ticks = [-0.4, -0.2, 0];
  const pad = (m: number) => String(Math.min(99, Math.abs(m))).padStart(2, '0');
  const lo = Math.min(-0.45, ...KINDS.map((k) => v?.kinds[k].low ?? 0)) - 0.02;
  const hi = Math.max(0.15, ...KINDS.map((k) => v?.kinds[k].high ?? 0)) + 0.02;
  const x = (r: number) => ((r - lo) / (hi - lo)) * 100;
  const some = KINDS.some((k: Kind) => (v?.kinds[k].live[0] ?? 0) > 0);
  const title = useMemo(() => {
    if (!v) return '';
    const ok = KINDS.filter((k) => v.kinds[k].verdict === 'works'),
      near = KINDS.filter((k) => v.kinds[k].verdict === 'unproven').length;
    return ok.length
      ? `${ok.map((k) => NAMES[k]).join(' and ')} made money in testing`
      : near
        ? `No signal type is proven yet. ${['', 'One is', 'Two are', 'Three are', 'Four are', 'Five are', 'Six are'][near]} close to break even`
        : 'Every signal type lost money after costs';
  }, [v]);
  const months = useMemo(() => {
    if (!v) return [];
    const [y, m] = v.firstMonth.split('-').map(Number);
    return v.kinds.trend.months.map((_, i) =>
      new Date(y, m - 1 + i, 1).toLocaleDateString('en-IN', {
        month: 'short',
        ...(i === 0 || (m - 1 + i) % 12 === 0 ? { year: '2-digit' } : {}),
      }),
    );
  }, [v]);
  const shade = (m: number) =>
    `color-mix(in srgb, var(${m > 0 ? '--long' : '--short'}) ${Math.min(55, 6 + Math.abs(m) * 1.3)}%, transparent)`;
  useEvery(() => void load(), 2000);
  async function load() {
    try {
      setV(await api.call<ProofView>('proof'));
    } catch {
      /* next time */
    }
  }

  async function run(long = false) {
    await api.call('testHere', long);
    await load();
  }

  async function builtIn() {
    await api.call('useBuiltIn');
    await load();
  }

  return (
    <div className="part c-proof">
      {v ? (
        <>
          <div className="lead">
            <h2>{title}</h2>
            <p>
              Every signal type was replayed on real 5-minute NSE candles of {v.stocks} heavily traded F&O stocks, {day(v.from)}{' '}
              {v.from.slice(0, 4)} to {day(v.to)} {v.to.slice(0, 4)}. Costs and slippage are taken off. The bars show the last {v.lastDays}{' '}
              trading days
              {v.own
                ? '.'
                : ', which played no part in choosing the rules, with one exception: Morning leader was picked from four versions after seeing them, so its result is a little flattering.'}
              {KINDS.every((k) => v.kinds[k].all[2] < 0) && ' Over the whole period every type lost money.'}
            </p>
          </div>
          <section className="panel">
            <div className="row hd">
              <span>Signal type</span>
              <span className="n">Won</span>
              <span className="n">Average</span>
              <span className="scale" aria-hidden="true">
                {ticks.map((t) => (
                  <i key={t} style={{ left: `${x(t)}%` }}>
                    {t === 0 ? 'break even' : signed(t, 1) + 'R'}
                  </i>
                ))}
              </span>
            </div>
            {KINDS.map((k) => {
              const q = v.kinds[k];
              return (
                <div key={k} className="row">
                  <span>
                    <b>{NAMES[k]}</b>
                    <Verdict of={q.verdict}>{VERDICT[q.verdict]}</Verdict>
                    <small>{HOW[k]}</small>
                  </span>
                  <span className="n">
                    {q.last[1].toFixed(0)}%<small>of {q.last[0].toLocaleString('en-IN')}</small>
                  </span>
                  <span className={cx('n', q.last[2] > 0 && 'up', q.last[2] < 0 && 'dn')}>
                    <b>{signed(q.last[2], 2)}R</b>
                  </span>
                  <span className="scale" role="img" aria-label={'Likely between ' + q.low + ' and ' + q.high + ' R'}>
                    <i className="zero" style={{ left: `${x(0)}%` }} />
                    <i className="rng" style={{ left: `${x(q.low)}%`, width: `${x(q.high) - x(q.low)}%` }} />
                    <i className={cx('dot', q.last[2] > 0 && 'up', q.last[2] <= 0 && 'dn')} style={{ left: `${x(q.last[2])}%` }} />
                  </span>
                </div>
              );
            })}
            <p className="soft sm">
              R is the amount risked on a trade. The dot is the average result, the bar is where the true average probably lies. Only a bar
              that sits fully to the right of break even would count as proof.
            </p>
          </section>
          <section className="panel">
            <h3>Month by month</h3>
            <p className="soft sm">Average result per signal, in R. Green made money after costs, red lost.</p>
            <div className="wrap">
              <table>
                <thead>
                  <tr>
                    <th />
                    {months.map((m) => (
                      <th key={m}>{m}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {KINDS.map((k) => (
                    <tr key={k}>
                      <th>{NAMES[k]}</th>
                      {v.kinds[k].months.map((m, i) => (
                        <td key={i} style={{ background: shade(m) }}>
                          {m === 0 ? '0' : (m > 0 ? '+' : '−') + '.' + pad(m)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {v.plan && (
            <section className="panel">
              <h3>The same signals with two exits, as on the Today page</h3>
              <p className="soft sm">
                Half is sold at exit price 1, then the stop loss moves to the entry price. The rest ends at exit price 2, at the stop loss
                or at 15:15. Last part of the test, from {day(v.plan.split)}.
              </p>
              <div className="wrap">
                <table className="plan">
                  <thead>
                    <tr>
                      <th>Signal type</th>
                      <th>Trades</th>
                      <th>Won</th>
                      <th>Average</th>
                      <th>Likely range</th>
                    </tr>
                  </thead>
                  <tbody>
                    {KINDS.map((k) => {
                      const q = v.plan?.kinds[k];
                      return (
                        q && (
                          <tr key={k}>
                            <th>{NAMES[k]}</th>
                            <td>{q.last[0].toLocaleString('en-IN')}</td>
                            <td>{q.last[1].toFixed(0)}%</td>
                            <td className={cx(q.last[2] > 0 && 'up', q.last[2] < 0 && 'dn')}>{signed(q.last[2], 2)}R</td>
                            <td>
                              {signed(q.low, 2)} to {signed(q.high, 2)}
                            </td>
                          </tr>
                        )
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Numbers of={v.plan} />
            </section>
          )}
          <RuleProof />
          <div className="two">
            <section className="panel">
              <h3>Your own live record</h3>
              {some ? (
                <>
                  <p className="soft">
                    Every signal this browser has seen finish, over {v.liveDays} day{v.liveDays === 1 ? '' : 's'}. Nothing is left out.
                  </p>
                  <table className="live">
                    <tbody>
                      {KINDS.map((k) => {
                        const l = v.kinds[k].live;
                        return (
                          <Fragment key={k}>
                            {l[0] > 0 && (
                              <tr>
                                <th>{NAMES[k]}</th>
                                <td>
                                  {l[0]} signal{l[0] === 1 ? '' : 's'}
                                </td>
                                <td>won {l[1].toFixed(0)}%</td>
                                <td className={cx(l[2] > 0 && 'up', l[2] < 0 && 'dn')}>
                                  <b>{signed(l[2], 2)}R</b>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                  <p className="soft sm">Fewer than about 300 signals of one type is mostly luck, good or bad.</p>
                </>
              ) : (
                <p>
                  Signals are recorded here as they finish, winners and losers alike. Keep the site open on trading days to build your own
                  proof.
                </p>
              )}
            </section>
            <section className="panel">
              <h3>Check it yourself</h3>
              <p>
                {v.own
                  ? 'You are looking at a test run in this browser on ' + day(v.ranAt) + '.'
                  : 'Repeat the test in this browser with freshly downloaded prices. It takes a few minutes, and the scanner keeps running.'}
              </p>
              {v.testing ? (
                <p role="status">
                  <b>{v.testing}</b>
                </p>
              ) : (
                <p className="b">
                  <Button kind="main" onClick={() => run()}>
                    Test in my browser
                  </Button>
                  <Button onClick={() => run(true)}>Long test, 18 months</Button>
                  {v.own && (
                    <Button kind="link" onClick={() => builtIn()}>
                      Show the built-in test
                    </Button>
                  )}
                </p>
              )}
              {v.error && <Notice>{v.error}</Notice>}
            </section>
            <section className="panel wide">
              <h3>Why no site can be 100% accurate</h3>
              <p>
                Prices move on news and orders that nobody has seen yet. A right guess half the time still loses, because each round trip
                costs about 0.12% in charges and slippage. SEBI found that 87.7% of individual F&O traders lost money in FY26. Anyone who
                promises sure profit is selling something.
              </p>
            </section>
          </div>
        </>
      ) : (
        <p className="soft">Loading…</p>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Chain, OptionsView, Straddle, big, cx, day, errorText, price, rupees, signed, api as store, useApi } from '../api';
import { Button, Choice, Notice, Seg } from '../design/kit';
import { useLoop, useNow } from '../hooks';
import { Find } from '../parts/Find';
import { span } from '../parts/Paper';
import { Tag } from '../parts/Safety';
import './Options.css';

/** Without a token the options are read one after the other, so they are not all equally new. */
function Oldest({ at }: { at: number }) {
  const now = useNow();
  return <> The oldest price here was read {span(now - at)} ago.</>;
}

export function Options() {
  const api = useApi();
  const quick = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY'];
  const [o, setO] = useState<Chain | null>(null);
  const exp = o?.expiry;
  const [tab, setTab] = useState<'chain' | 'straddle'>('chain');
  const [strad, setStrad] = useState<Straddle | null>(null);
  const says = useMemo(() => {
    if (!strad?.pts.length) return '';
    const a = strad.pts,
      v = a.at(-1)!.v,
      f = a[0].v,
      c = (v / f - 1) * 100;
    return `Straddle at ${price(v)}, ${Math.abs(c) < 1 ? 'about where it opened' : `${c > 0 ? 'up' : 'down'} ${Math.abs(c).toFixed(0)}% since the open`}`;
  }, [strad]);
  const lines = useMemo(() => {
    if (!strad?.pts.length) return null;
    const a = strad.pts,
      all = a.flatMap((q) => [q.v, q.avg]),
      hi = Math.max(...all),
      lo = Math.min(...all),
      d0 = Math.floor(a[0].t / 86400) * 86400 + 33300,
      x = (t: number) => ((t - d0) / 22500) * 800,
      y = (v: number) => 292 - ((v - lo) / (hi - lo || 1)) * 284,
      path = (k: 'v' | 'avg') => a.map((q, i) => `${i ? 'L' : 'M'}${x(q.t).toFixed(1)} ${y(q[k]).toFixed(1)}`).join('');
    return { hi, lo, v: path('v'), avg: path('avg') };
  }, [strad]);
  const [none, setNone] = useState(false);
  const [error, setError] = useState('');
  const [expiry, setExpiry] = useState('');
  const row = api.rows.get(api.symbol);
  const top = Math.max(1, ...(o?.rows ?? []).flatMap((r) => [r.call?.oi ?? 0, r.put?.oi ?? 0]));
  const w = (v = 0) => (v / top) * 100;
  const full = useMemo(() => {
    return !!o && o.loaded >= o.want * 0.8 && o.atm > 0;
  }, [o]);
  const atm = useMemo(() => {
    const r = o?.rows.find((x) => x.strike === o.atm);
    return r?.call?.ltp ? r : null;
  }, [o]);
  useEffect(() => {
    setO(null);
    setNone(false);
    setExpiry('');
  }, [api.symbol]);
  useLoop(
    async (on) => {
      let part = false;
      if (!document.hidden)
        try {
          const v = await api.call<OptionsView>('options', api.symbol, expiry || undefined);
          if (!on()) return null;
          setError('');
          if (v.empty) {
            setNone(true);
            return null;
          }
          setO(v);
          part = v.loaded < v.want;
        } catch (e) {
          if (on()) setError(errorText(e));
        }
      return part ? 700 : store.snap!.fo ? 5000 : 60000;
    },
    [api.symbol, expiry],
  );
  useEffect(() => {
    if (strad?.expiry !== exp || strad?.symbol !== api.symbol) setStrad(null);
  }, [tab, exp, api.symbol]);
  useLoop(
    async (on) => {
      if (tab !== 'straddle' || !exp) return null;
      if (!document.hidden)
        try {
          const v = await api.call<Straddle>('straddle', api.symbol, exp);
          if (on()) setStrad(v);
        } catch (e) {
          if (on()) setError(errorText(e));
        }
      return store.snap!.fo ? 20000 : 120000;
    },
    [tab, exp, api.symbol],
  );

  const s = api.snap!;
  const a = tab === 'chain' && atm;
  const v = strad;
  return (
    <div className="part c-options">
      <div className="head">
        <div>
          <h2>{api.symbol} options</h2>
          {o && (
            <p className="soft">
              Price {price(row?.ltp ?? o.spot)}, lot of {o.lot.toLocaleString('en-IN')} for {day(o.expiry)}
              {s.open && (
                <>
                  {' '}
                  <Tag f={o.fresh} plain />
                </>
              )}
              {s.fo && !s.open && <>. The share market is closed. Futures and options trade until 15:40.</>}
            </p>
          )}
        </div>
        <div className="pick">
          <Seg label="Index">
            {quick.map((x) => (
              <Choice key={x} on={api.symbol === x} onPick={() => api.go('options', x)}>
                {x}
              </Choice>
            ))}
          </Seg>
          <Find hint="Any F&O stock" fnoOnly={true} onPick={(e) => api.go('options', e)} />
        </div>
      </div>
      {error && <Notice>{error}</Notice>}
      {none ? (
        <p className="panel soft">{api.symbol} has no options. Pick a stock from the F&O list above.</p>
      ) : o ? (
        <>
          <div className="row">
            <Seg label="View">
              <Choice on={tab === 'chain'} onPick={() => setTab('chain')}>
                Chain
              </Choice>
              <Choice on={tab === 'straddle'} onPick={() => setTab('straddle')}>
                Straddle chart
              </Choice>
            </Seg>
            <Seg label="Expiry">
              {o.expiries.map((e) => (
                <Choice key={e} on={o.expiry === e} onPick={() => setExpiry(e)}>
                  {day(e)}
                </Choice>
              ))}
            </Seg>
            <Button href="#/strategy">Build a strategy</Button>
          </div>
          {tab === 'chain' && (
            <section className="panel sum">
              {full ? (
                <>
                  <div>
                    <h3>
                      {o.pcr > 1.2
                        ? 'More puts than calls are open'
                        : o.pcr < 0.8
                          ? 'More calls than puts are open'
                          : 'Calls and puts are balanced'}
                    </h3>
                    <p>
                      Put/call ratio {o.pcr}. The biggest call position is at {o.callWall} and the biggest put position at {o.putWall}. Many
                      traders treat these as resistance and support.
                    </p>
                  </div>
                  <div>
                    <h3>
                      Options price in a ±{o.movePct.toFixed(1)}% move by {day(o.expiry)}
                    </h3>
                    <p>
                      The last month’s pace would give about ±{o.usualPct.toFixed(1)}%.{' '}
                      {o.movePct > o.usualPct * 1.15
                        ? 'Options are expensive, so buyers need a bigger move than usual.'
                        : o.movePct < o.usualPct * 0.85
                          ? 'Options are cheap against recent moves.'
                          : 'That is a normal price.'}
                    </p>
                  </div>
                  <div>
                    <h3>Max pain is {o.pain}</h3>
                    <p>If it closed there on expiry, option buyers would lose the most. It is a weak guide until the last day or two.</p>
                  </div>
                </>
              ) : (
                <p className="soft">
                  Loading contracts, {o.loaded} of {o.want}
                </p>
              )}
            </section>
          )}
          {tab === 'straddle' ? (
            <section className="panel strad">
              {v ? (
                <>
                  {v.pts.length > 1 ? (
                    <>
                      <h3>{says}</h3>
                      <p className="soft sm">
                        Buying both the {v.strike} call and put for {day(v.expiry)} costs {rupees(v.pts.at(-1)!.v * v.lot)} a lot. When the
                        line falls, sellers of options are winning. When it rises, the market is moving faster than expected.
                      </p>
                      <div className="plot">
                        <svg viewBox="0 0 800 300" preserveAspectRatio="none" role="img" aria-label={says}>
                          <path className="avg" d={lines!.avg} />
                          <path className="ln" d={lines!.v} />
                        </svg>
                        <span className="t">{price(lines!.hi)}</span>
                        <span className="b">{price(lines!.lo)}</span>
                      </div>
                      <div className="axis">
                        <span>9:15</span>
                        <span>12:20</span>
                        <span>15:30</span>
                      </div>
                      <p className="key">
                        <i className="k1" /> Call plus put price <i className="k2" /> Day average (VWAP)
                      </p>
                    </>
                  ) : (
                    <p className="empty">The straddle chart starts after the first trades of the day.</p>
                  )}
                </>
              ) : (
                <div className="sk" style={{ height: '320px' }} />
              )}
            </section>
          ) : (
            <div className="panel wrap">
              <table>
                <thead>
                  <tr>
                    <th className="w">IV</th>
                    <th className="w">Delta</th>
                    <th>Call positions</th>
                    <th className="w">Change</th>
                    <th>Call</th>
                    <th className="k">Strike</th>
                    <th>Put</th>
                    <th className="w">Change</th>
                    <th className="l">Put positions</th>
                    <th className="w">Delta</th>
                    <th className="w">IV</th>
                  </tr>
                </thead>
                <tbody>
                  {o.rows.map((r) => (
                    <tr key={r.strike} className={cx(r.strike === o.atm && 'atm')}>
                      <td className="w">{r.call?.iv ? r.call!.iv.toFixed(0) : ''}</td>
                      <td className="w">{r.call ? signed(r.call.delta) : ''}</td>
                      <td className="oi">
                        <i className="c" style={{ width: `${w(r.call?.oi)}%` }} />
                        <span>{r.call ? big(r.call.oi) : '…'}</span>
                      </td>
                      <td className={cx('w', (r.call?.chg ?? 0) > 0 && 'up', (r.call?.chg ?? 0) < 0 && 'dn')}>
                        {r.call ? big(r.call.chg) : ''}
                      </td>
                      <td className={cx('px', r.strike < o.spot && 'itm', r.call && !r.call.today && 'none')}>
                        {r.call ? price(r.call.ltp) : ''}
                      </td>
                      <td className="k">{r.strike}</td>
                      <td className={cx('px', r.strike > o.spot && 'itm', r.put && !r.put.today && 'none')}>
                        {r.put ? price(r.put.ltp) : ''}
                      </td>
                      <td className={cx('w', (r.put?.chg ?? 0) > 0 && 'up', (r.put?.chg ?? 0) < 0 && 'dn')}>
                        {r.put ? big(r.put.chg) : ''}
                      </td>
                      <td className="oi l">
                        <i className="p" style={{ width: `${w(r.put?.oi)}%` }} />
                        <span>{r.put ? big(r.put.oi) : '…'}</span>
                      </td>
                      <td className="w">{r.put ? signed(r.put.delta) : ''}</td>
                      <td className="w">{r.put?.iv ? r.put!.iv.toFixed(0) : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {a && (
            <p className="soft sm">
              {o.rows.some((r) => (r.call && !r.call.today) || (r.put && !r.put.today)) && 'Grey prices have not traded today. '}One lot of
              the {a.strike} call costs {rupees(a.call!.ltp * o.lot)} and loses about {rupees(-a.call!.theta * o.lot)} a day to time alone.
              Positions are open interest in shares.{' '}
              {!s.fo
                ? ''
                : s.token
                  ? 'Prices refresh every few seconds.'
                  : 'Without a token each option is read every one to three minutes.'}
              {s.fo && !s.token && o.oldest && <Oldest at={o.oldest} />}
            </p>
          )}
        </>
      ) : !error ? (
        <p className="panel soft">Loading the option chain…</p>
      ) : null}
    </div>
  );
}

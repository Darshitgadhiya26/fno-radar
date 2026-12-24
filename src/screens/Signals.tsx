import { useMemo, useState } from 'react';
import { day, signed, useApi } from '../api';
import { Button, Choice, Notice, Seg, Verdict } from '../design/kit';
import { KINDS, Kind, NAMES } from '../engine/signals';
import { SignalCard, VERDICT } from '../parts/Parts';
import './Signals.css';

export const HOW: Record<Kind, string> = {
  leaders:
    'At 10:15, buy the five F&O stocks that rose most from their open on heavy volume and sell the five that fell most. Hold to 15:15.',
  opening: 'Before 11:00, price closes outside its first 15 minutes’ range on a day with at least 1.5 times the usual volume.',
  level: 'Price closes beyond yesterday’s high or low with extra volume behind it.',
  trend: 'Averages, VWAP, momentum, volume and the Nifty start to point the same way.',
  pullback: 'On a one-sided day, price comes back to VWAP and holds there.',
  snapback: 'Price has run far from VWAP and the first candle turns back.',
};

export function Signals() {
  const api = useApi();
  const [more, setMore] = useState(24);
  const [market, setMarket] = useState<'all' | 'fno' | 'cash'>('all');
  const [on, setOn] = useState(() => new Set<Kind>(KINDS.filter((k) => api.snap!.kinds[k].verdict !== 'loses')));
  const base = useMemo(
    () =>
      api
        .snap!.setups.filter((x) => !x.isIndex || market !== 'cash')
        .filter((x) => market === 'all' || (market === 'fno' ? x.fno : !x.fno)),
    [api.snap, market],
  );
  const shown = base.filter((x) => on.has(x.kind));
  const live = shown.filter((x) => x.state === 'Ready' || x.state === 'Running');
  const done = shown.filter((x) => x.state !== 'Ready' && x.state !== 'Running');
  const wins = done.filter((x) => x.nowR > 0).length;
  const sum = done.reduce((a, x) => a + x.nowR, 0);
  const losing = [...on].some((k) => api.snap!.kinds[k].verdict === 'loses');

  function count(k: Kind) {
    return base.filter((x) => x.kind === k).length || '';
  }

  function flip(k: Kind) {
    setOn((s) => {
      const n = new Set(s);
      if (!n.delete(k)) n.add(k);
      return n;
    });
  }
  const s = api.snap!;
  return (
    <div className="part c-signals">
      <div className="head">
        <div>
          <h2>
            {live.length} signal{live.length === 1 ? '' : 's'} running
          </h2>
          <p className="soft">
            {s.session ? day(s.session, true) : ''}. {s.done} of {s.total} stocks scanned. R is your risk: +1R means you made what you
            risked.
          </p>
        </div>
        <Seg label="Which stocks">
          <Choice on={market === 'all'} onPick={() => setMarket('all')}>
            All stocks
          </Choice>
          <Choice on={market === 'fno'} onPick={() => setMarket('fno')}>
            F&O
          </Choice>
          <Choice on={market === 'cash'} onPick={() => setMarket('cash')}>
            Intraday shares only
          </Choice>
        </Seg>
      </div>
      <div className="kinds" role="group" aria-label="Signal types">
        {KINDS.map((k) => {
          const v = s.kinds[k];
          return (
            <button key={k} aria-pressed={on.has(k)} onClick={() => flip(k)}>
              <span>
                <b>{NAMES[k]}</b> {count(k)}
              </span>
              <Verdict of={v.verdict}>{VERDICT[v.verdict]}</Verdict>
              <small>{HOW[k]}</small>
              <small>
                Won {v.win.toFixed(0)}% of {v.n.toLocaleString('en-IN')}. Average {signed(v.avg, 2)}R after costs.
              </small>
            </button>
          );
        })}
      </div>
      {losing && <Notice>You switched on a type that lost money in testing. It is here to study, not to follow.</Notice>}
      {live.length ? (
        <>
          <div className="grid">
            {live.slice(0, more).map((x) => (
              <SignalCard key={x.id} s={x} />
            ))}
          </div>
          {live.length > more && <Button onClick={() => setMore(more + 24)}>Show more</Button>}
        </>
      ) : (
        <p className="panel soft">
          {s.open
            ? 'Nothing running in the types you picked. Opening breakouts start at 9:30 and morning leaders at 10:15.'
            : 'Signals appear while the market is open.'}
        </p>
      )}
      {done.length > 0 && (
        <>
          <h3>
            Finished: {wins} of {done.length} made money, {signed(sum, 1)}R in total
          </h3>
          <div className="grid">
            {done.slice(0, more).map((x) => (
              <SignalCard key={x.id} s={x} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

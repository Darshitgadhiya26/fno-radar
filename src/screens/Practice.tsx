import { useEffect, useMemo, useRef, useState } from 'react';
import { Replay, clock, cx, day, errorText, price, signed, useApi } from '../api';
import { Button, Notice } from '../design/kit';
import { Chart, Level } from '../parts/Chart';
import './Practice.css';

export function Practice() {
  const api = useApi();
  const [r, setR] = useState<Replay | null>(null);
  const [at, setAt] = useState(0);
  const [pos, setPos] = useState<{ dir: number; entry: number } | null>(null);
  const [closed, setClosed] = useState(0);
  const [count, setCount] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const [tally, setTally] = useState({ n: 0, sum: 0 });
  // The candles seen so far, on a made-up date so the real day stays a secret
  const shown = useMemo(
    () => (r ? r.bars.slice(0, at).map((b) => ({ ...b, t: b.t - Math.floor(r.bars[0].t / 86400) * 86400 + 946857600 })) : []),
    [r, at],
  );
  const now = r?.bars[at - 1]?.c ?? 0;
  const over = !!r && at >= r.bars.length;
  const time = r ? clock(new Date((r.bars[at - 1].t + 300) * 1000).toISOString()) : '';
  const worth = (px: number) => (pos && r ? pos.dir * (px / pos.entry - 1) * 100 - r.costPct : 0);
  const open = worth(now);
  const total = closed + open;
  const move = r ? (r.bars.at(-1)!.c / r.bars[r.start - 1].c - 1) * 100 : 0;
  const levels = useMemo(() => {
    const out: Level[] = [];
    if (r) out.push({ price: r.pdh, title: 'Prev high', color: '--soft' }, { price: r.pdl, title: 'Prev low', color: '--soft' });
    if (pos) out.push({ price: pos.entry, title: pos.dir > 0 ? 'Bought' : 'Sold', color: pos.dir > 0 ? '--long' : '--short', solid: true });
    return out;
  }, [r, pos]);
  useEffect(() => void load(), []);
  const next = useRef(step);
  next.current = step;
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => next.current(), 700);
    return () => clearInterval(t);
  }, [playing]);

  async function load() {
    setPlaying(false);
    setError('');
    setR(null);
    const a = api.snap!.rows.filter((x) => x.fno);
    if (!a.length) {
      setError('Prices are still loading. Try again in a moment.');
      return;
    }
    try {
      const r = await api.call<Replay>('replay', a[Math.floor(Math.random() * a.length)].symbol);
      setAt(r.start);
      setPos(null);
      setClosed(0);
      setCount(0);
      setR(r);
    } catch (e) {
      setError(errorText(e));
    }
  }

  function enter(dir: number) {
    setPos({ dir, entry: now });
    setCount((n) => n + 1);
  }

  function exit() {
    setClosed(total);
    setPos(null);
  }

  function step() {
    if (!r || over) return;
    const i = at + 1;
    setAt(i);
    if (i < r.bars.length) return;
    // The day is over: whatever is open closes at the last price
    const sum = closed + worth(r.bars[i - 1].c);
    setClosed(sum);
    setPos(null);
    setPlaying(false);
    setTally((t) => ({ n: t.n + 1, sum: t.sum + sum }));
  }

  const q = pos;
  return (
    <div className="part c-practice">
      <div className="head">
        <div>
          <h2>Trade a real past day</h2>
          <p className="soft">
            A random stock and day from the last month, hidden until you finish. One candle is 5 minutes. Costs are taken off every trade.
          </p>
        </div>
        {tally.n > 0 && (
          <p className="score">
            {tally.n} day{tally.n === 1 ? '' : 's'} played{' '}
            <b className={cx(tally.sum > 0 && 'up', tally.sum < 0 && 'dn')}>{signed(tally.sum)}%</b>
          </p>
        )}
      </div>
      {error && <Notice>{error}</Notice>}
      {r ? (
        <section className="panel">
          <div className="bar">
            <b>{over ? r.symbol + ', ' + day(r.day) : 'Mystery stock'}</b>
            <span>{time}</span>
            <span>{price(now)}</span>
            <span className="res">
              {q && (
                <>
                  {' '}
                  {q.dir > 0 ? 'Bought' : 'Sold'} at {price(q.entry)}{' '}
                </>
              )}
              <b className={cx(total > 0 && 'up', total < 0 && 'dn')}>{signed(total)}%</b>
            </span>
          </div>
          <div className="chart">
            <Chart bars={shown} view={r.symbol + r.day} levels={levels} />
          </div>
          {over ? (
            <>
              <p className="end" role="status">
                Day over: {signed(closed)}% after costs in {count} trade{count === 1 ? '' : 's'}. The stock itself went {signed(move)}% from
                where you started.
              </p>
              <Button kind="main" onClick={() => load()}>
                Play another day
              </Button>
            </>
          ) : (
            <div className="btns">
              <Button kind="buy" disabled={!!pos} onClick={() => enter(1)}>
                Buy
              </Button>
              <Button kind="sell" disabled={!!pos} onClick={() => enter(-1)}>
                Sell
              </Button>
              <Button disabled={!pos} onClick={() => exit()}>
                Exit trade
              </Button>
              <span className="gap" />
              <Button onClick={() => step()}>Next candle</Button>
              <Button pressed={playing} onClick={() => setPlaying(!playing)}>
                {playing ? 'Pause' : 'Play'}
              </Button>
            </div>
          )}
        </section>
      ) : !error ? (
        <p className="panel soft">Choosing a day…</p>
      ) : null}
    </div>
  );
}

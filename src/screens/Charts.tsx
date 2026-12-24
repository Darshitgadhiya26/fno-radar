import { useEffect, useRef, useState } from 'react';
import { StockView, cx, keep, price, recall, signed, api as store, useApi } from '../api';
import { Button, Choice, Seg } from '../design/kit';
import { useLoop } from '../hooks';
import { Chart, Study } from '../parts/Chart';
import { Find } from '../parts/Find';
import { Flash } from '../parts/Parts';
import './Charts.css';

export function Charts() {
  const api = useApi();
  const none: ReadonlySet<Study> = new Set();
  const frames = [
    ['1', '1 min'],
    ['5', '5 min'],
    ['15', '15 min'],
  ] as const;
  const [n, setN] = useState<number>(() => recall('chartsN', 4));
  const [frame, setFrame] = useState<string>('5');
  const [edit, setEdit] = useState(-1);
  const [views, setViews] = useState<Record<string, StockView>>({});
  const [list, setList] = useState<string[]>(() =>
    recall('charts', [
      'NIFTY',
      'BANKNIFTY',
      ...api
        .snap!.rows.filter((r) => r.fno)
        .sort((a, b) => b.turn - a.turn)
        .slice(0, 4)
        .map((r) => r.symbol),
    ]),
  );
  const shown = list.slice(0, n);
  const row = (s: string) => api.rows.get(s);
  const lv = (v: StockView) => [
    { price: v.levels.prevHigh, title: '', color: '--soft' as const },
    { price: v.levels.prevLow, title: '', color: '--soft' as const },
  ];
  // One chart after another, slowly, so six charts do not use up the request limit
  const step = useRef(0);
  useEffect(() => void (step.current = 0), [shown.join(), frame]);
  useLoop(
    async (on) => {
      const i = step.current++;
      const s = shown[i % shown.length];
      if (!document.hidden)
        try {
          const v = await api.call<StockView>('stock', s, frame);
          if (on()) setViews((x) => ({ ...x, [s + frame]: v }));
        } catch {
          /* next round */
        }
      return i < shown.length ? 0 : store.snap!.open ? 8000 : 60000;
    },
    [shown.join(), frame],
  );
  function size(k: number) {
    setN(k);
    keep('chartsN', String(k));
  }

  function set(i: number, s: string) {
    setList((l) => {
      const a = [...l];
      while (a.length <= i) a.push('NIFTY');
      a[i] = s;
      return a;
    });
    keep('charts', JSON.stringify(list));
    setEdit(-1);
  }

  return (
    <div className="part c-charts">
      <div className="head">
        <div>
          <h2>Watch {n} charts at once</h2>
          <p className="soft">Tap a name to change the stock. Your layout is remembered.</p>
        </div>
        <div className="row">
          <Seg label="Charts">
            {[2, 4, 6].map((k) => (
              <Choice key={k} on={n === k} onPick={() => size(k)}>
                {k}
              </Choice>
            ))}
          </Seg>
          <Seg label="Candle length">
            {frames.map((f) => (
              <Choice key={f[0]} on={frame === f[0]} onPick={() => setFrame(f[0])}>
                {f[1]}
              </Choice>
            ))}
          </Seg>
        </div>
      </div>
      <div className="grid">
        {list.slice(0, n).map((x, i) => {
          const v = views[x + frame];
          return (
            <section key={i} className="panel">
              {edit === i ? (
                <Find hint="Change to" onPick={(e) => set(i, e)} />
              ) : (
                (() => {
                  const r = row(x);
                  return (
                    <div className="bar">
                      <Button kind="link" onClick={() => setEdit(i)}>
                        {x}
                      </Button>
                      {r && (
                        <>
                          <Flash v={r.ltp}>{price(r.ltp)}</Flash>
                          <span className={cx('chg', r.chg > 0 && 'up', r.chg < 0 && 'dn')}>{signed(r.chg)}%</span>
                        </>
                      )}
                      <a href={'#/stock/' + encodeURIComponent(x)}>Open</a>
                    </div>
                  );
                })()
              )}
              <div className="c">
                {v ? (
                  <Chart
                    bars={v.bars}
                    view={x + v.frame}
                    levels={lv(v)}
                    studies={none}
                    last={api.snap!.open ? (row(x)?.ltp ?? null) : undefined}
                  />
                ) : (
                  <div className="sk" style={{ height: '100%' }} />
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

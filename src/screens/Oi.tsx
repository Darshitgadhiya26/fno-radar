import { useMemo, useState } from 'react';
import { OiView, cx, day, signed, useApi } from '../api';
import { Button } from '../design/kit';
import { useEvery } from '../hooks';
import './Oi.css';

const TYPES = [
  { k: 'lb', name: 'Buyers added', term: 'Long build-up', say: 'Price up, positions up. New money bet on a rise.', up: true, add: true },
  { k: 'sc', name: 'Sellers left', term: 'Short covering', say: 'Price up, positions down. Sellers bought back.', up: true, add: false },
  {
    k: 'sb',
    name: 'Sellers added',
    term: 'Short build-up',
    say: 'Price down, positions up. New money bet on a fall.',
    up: false,
    add: true,
  },
  { k: 'lu', name: 'Buyers left', term: 'Long unwinding', say: 'Price down, positions down. Buyers got out.', up: false, add: false },
];

export function OiPage() {
  const api = useApi();
  const [view, setView] = useState<OiView | null>(null);
  const groups = useMemo(
    () =>
      TYPES.map((t) => ({
        ...t,
        rows: (view?.rows ?? [])
          .filter((r) => r.chg !== 0 && r.chg > 0 === t.up && Math.abs(r.oi) >= 1 && r.oi > 0 === t.add)
          .sort((a, b) => Math.abs(b.oi) - Math.abs(a.oi)),
      })),
    [view],
  );
  const wide = Math.max(5, ...(view?.rows ?? []).map((r) => Math.abs(r.oi)));
  const title = useMemo(() => {
    const g = groups,
      n = view?.rows.length ?? 0;
    if (!n) return 'Who is adding, who is leaving?';
    const on = ' on ' + day(view!.day, true);
    const [a, b] = [...g].sort((x, y) => y.rows.length - x.rows.length);
    return a.rows.length > b.rows.length * 1.15 ? `${a.name} in ${a.rows.length} of ${n} stocks${on}` : `No clear side${on}`;
  }, [groups, view]);
  useEvery(() => void api.call<OiView>('oiView').then(setView, () => {}), 700);
  async function scan() {
    await api.call('scanOi');
  }
  const v = view;
  return (
    <div className="part c-oi">
      <div className="head">
        <div>
          <h2>{title}</h2>
          <p className="soft">
            Open positions in the futures of the 50 busiest F&O stocks
            {v?.rows?.length ? ' at the close, against the day before' : ', from the exchange’s final daily count'}.
          </p>
        </div>
        {!v?.rows?.length && (
          <Button kind="main" disabled={v?.busy} onClick={() => scan()}>
            {v?.busy ? 'Reading ' + v!.done + ' of ' + v!.total : 'Read the positions'}
          </Button>
        )}
      </div>
      {v?.busy && (
        <div
          className="pb"
          role="progressbar"
          aria-valuemin={0}
          aria-label="Reading positions"
          aria-valuenow={v!.done}
          aria-valuemax={v!.total}
        >
          <i style={{ width: `${(100 * v!.done) / v!.total}%` }} />
        </div>
      )}
      {v?.rows?.length ? (
        <>
          <div className="cols">
            {groups.map((t) => (
              <section key={t.k} className="panel">
                <h3>
                  <span className={cx(t.up && 'up', !t.up && 'dn')}>{t.name}</span>
                  <span className="soft">{t.rows.length}</span>
                </h3>
                <p className="soft sm">
                  {t.term}. {t.say}
                </p>
                <ul>
                  <li className="th">
                    <span>Stock</span>
                    <span>Positions</span>
                    <span>Price</span>
                    <span>Today</span>
                  </li>
                  {t.rows.slice(0, 14).map((r) => {
                    const now = api.rows.get(r.symbol)?.chg ?? 0;
                    return (
                      <li key={r.symbol}>
                        <a href={'#/stock/' + encodeURIComponent(r.symbol)}>
                          <b>{r.symbol}</b>
                          <span>{signed(r.oi, 1)}%</span>
                          <span className={cx(r.chg > 0 && 'up', r.chg < 0 && 'dn')}>{signed(r.chg, 1)}%</span>
                          <span className={cx(now > 0 && 'up', now < 0 && 'dn')}>{signed(now, 1)}%</span>
                          <i
                            className={cx(t.up && 'up', !t.up && 'dn', !t.add && 'out')}
                            style={{ width: `${(100 * Math.abs(r.oi)) / wide}%` }}
                          />
                        </a>
                      </li>
                    );
                  })}
                  {t.rows.slice(0, 14).length === 0 && <li className="empty">None.</li>}
                </ul>
              </section>
            ))}
          </div>
          <p className="soft sm">
            Positions and price are for {day(v!.day, true)}. Today is the price so far, so you can see whether the move carried on. This
            month and next month are counted together, and changes under 1% are left out. Why not today’s live count? In a check of 8 large
            stocks over 15 days, when the live count showed a clear change, the final count pointed the other way more than half the time.
          </p>
        </>
      ) : !v?.busy ? (
        <section className="panel">
          {v?.at ? (
            <>
              <h3>Counts start fresh after expiry</h3>
              <p>
                The last session was monthly expiry day, so there is nothing fair to compare with. Come back after the next session closes.
              </p>
            </>
          ) : (
            <>
              <h3>See who was behind the last move</h3>
              <p>
                A price rise with new positions tells a different story from a rise caused by sellers giving up. Reading takes a few
                seconds, or about a minute while the site is still loading.
              </p>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}

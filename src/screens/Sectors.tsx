import { useMemo, useState } from 'react';
import { cx, MarketView, Row, signed, useApi } from '../api';
import { useEvery } from '../hooks';
import './Sectors.css';

const QUADS = { lead: 'Leading', weak: 'Losing strength', lag: 'Lagging', imp: 'Improving' } as const;

export function Sectors() {
  const api = useApi();
  const [on, setOn] = useState<string | null>(null);
  const [v, setV] = useState<MarketView | null>(null);
  const rows = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of api.snap!.rows) if (r.fno) m.set(r.sector, [...(m.get(r.sector) ?? []), r]);
    return m;
  }, [api.snap]);
  const list = v?.rotation ?? [];
  const q = (p: { x: number; y: number }): keyof typeof QUADS => (p.x >= 0 ? (p.y >= 0 ? 'lead' : 'weak') : p.y >= 0 ? 'imp' : 'lag');
  const pts = useMemo(() => {
    const l = list,
      mx = Math.max(0.3, ...l.map((s) => Math.abs(s.path.at(-1)!.x))) * 1.35,
      my = Math.max(0.3, ...l.map((s) => Math.abs(s.path.at(-1)!.y))) * 1.3,
      X = (v: number) => 50 + (v / mx) * 50,
      Y = (v: number) => 50 - (v / my) * 50;
    const out = l
      .map((s) => ({
        name: s.name,
        shift: 0,
        x: X(s.path.at(-1)!.x),
        y: Y(s.path.at(-1)!.y),
        d: s.path.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(''),
      }))
      .sort((a, b) => a.y - b.y);
    const at: { x: number; y: number }[] = [];
    for (const s of out) {
      let y = s.y;
      for (const q of at) if (Math.abs(q.x - s.x) < 22 && y < q.y + 4.4) y = q.y + 4.4;
      at.push({ x: s.x, y });
      s.shift = Math.round((y - s.y) * 4.3);
    }
    return out;
  }, [list]);
  const table = useMemo(
    () =>
      [...rows]
        .map(([name, a]) => {
          const r = list.find((x) => x.name === name);
          return {
            name,
            n: a.length,
            up: a.filter((x) => x.chg > 0).length,
            today: a.reduce((s, x) => s + x.chg, 0) / a.length,
            d5: r?.d5 ?? 0,
            q: r ? q(r.path.at(-1)!) : ('lag' as const),
          };
        })
        .sort((a, b) => b.today - a.today),
    [rows, list],
  );
  const members = [...(rows.get(on ?? '') ?? [])].sort((a, b) => b.chg - a.chg);
  const title = useMemo(() => {
    const l = list,
      f = (k: keyof typeof QUADS) =>
        l
          .filter((s) => q(s.path.at(-1)!) === k)
          .sort((a, b) => Math.hypot(b.path.at(-1)!.x, b.path.at(-1)!.y) - Math.hypot(a.path.at(-1)!.x, a.path.at(-1)!.y))
          .slice(0, 2)
          .map((s) => s.name),
      a = f('lead'),
      b = f('lag'),
      be = (n: string[]) => n.join(' and ') + (n.length > 1 ? ' are' : ' is');
    return !l.length
      ? 'Where money is moving'
      : a.length
        ? `${be(a)} leading${b.length ? `, ${be(b)} lagging` : ''}`
        : b.length
          ? `${be(b)} lagging, and nothing leads clearly`
          : 'No sector leads clearly';
  }, [list]);
  useEvery(() => void api.call<MarketView>('market').then(setV, () => {}), 10000);
  function pick(n: string) {
    setOn((x) => (x === n ? null : n));
  }
  const name = on;
  return (
    <div className="part c-sectors">
      <div>
        <h2>{title}</h2>
        <p className="soft">
          Right means stronger than the Nifty, higher means getting stronger. The line behind each dot is its last five sessions.
        </p>
      </div>
      <div className="cols">
        <section className="panel">
          {pts.length ? (
            <div className="map" role="img" aria-label={title}>
              <span className="q tl">Improving</span>
              <span className="q tr">Leading</span>
              <span className="q bl">Lagging</span>
              <span className="q br">Losing strength</span>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                <rect className="a" x="50" y="0" width="50" height="50" />
                <rect className="b" x="0" y="50" width="50" height="50" />
                <line x1="50" x2="50" y1="0" y2="100" />
                <line x1="0" x2="100" y1="50" y2="50" />
                {pts.map((s) => (
                  <path key={s.name} className={cx(on === s.name && 'on', on && on !== s.name && 'off')} d={s.d} />
                ))}
              </svg>
              {pts.map((s) => (
                <button
                  key={s.name}
                  className={cx(on === s.name && 'on', on && on !== s.name && 'off', s.x > 82 && 'flip')}
                  style={{ left: `${s.x}%`, top: `${s.y}%` }}
                  onClick={() => pick(s.name)}
                >
                  <i />
                  <span style={{ translate: '0 ' + s.shift + 'px' }}>{s.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="empty">This picture needs all F&O stocks. It appears about 2 minutes after opening the site.</p>
          )}
        </section>
        <section className="panel">
          <table>
            <thead>
              <tr>
                <th>Sector</th>
                <th>Today</th>
                <th>5 days</th>
                <th className="w">Rising</th>
                <th>Where it is</th>
              </tr>
            </thead>
            <tbody>
              {table.map((s) => (
                <tr key={s.name} className={cx(on === s.name && 'on')} onClick={() => pick(s.name)}>
                  <td>
                    <b>{s.name}</b>
                  </td>
                  <td className={cx(s.today > 0 && 'up', s.today < 0 && 'dn')}>{signed(s.today)}%</td>
                  <td className={cx(s.d5 > 0 && 'up', s.d5 < 0 && 'dn')}>{signed(s.d5, 1)}%</td>
                  <td className="w">
                    {s.up}/{s.n}
                  </td>
                  <td className="soft">{QUADS[s.q]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      {name ? (
        <section className="panel">
          <h3>{name} stocks today</h3>
          <div className="stocks">
            {members.map((r) => (
              <a key={r.symbol} href={'#/stock/' + encodeURIComponent(r.symbol)}>
                <b>{r.symbol}</b>
                <span className={cx('chg', r.chg > 0 && 'up', r.chg < 0 && 'dn')}>{signed(r.chg)}%</span>
              </a>
            ))}
          </div>
        </section>
      ) : (
        <p className="soft">Tap a sector to see its stocks.</p>
      )}
    </div>
  );
}

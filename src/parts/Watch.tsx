import { useMemo } from 'react';
import { cx, price, signed, useApi } from '../api';
import { Flash, Spark } from '../parts/Parts';
import './Watch.css';
/** Always beside the page on wide screens: the watchlist with live prices. */
export function Watch() {
  const api = useApi();
  const rows = useMemo(() => {
    const s = api.snap!,
      m = api.rows;
    return Object.keys(s.sparks).flatMap((k) => {
      const r = m.get(k);
      return r ? [r] : [];
    });
  }, [api.snap, api.rows]);
  const live = useMemo(() => {
    const s = api.snap!;
    return new Set(
      s.setups.filter((x) => (x.state === 'Ready' || x.state === 'Running') && s.kinds[x.kind].verdict !== 'loses').map((x) => x.symbol),
    );
  }, [api.snap]);

  const s = api.snap!;
  return (
    <div className="part c-watch">
      <h2>{s.watch.length ? 'Watchlist' : 'Busiest stocks'}</h2>
      {rows.map((r) => (
        <a
          key={r.symbol}
          href={'#/stock/' + encodeURIComponent(r.symbol)}
          aria-current={api.page === 'stock' && api.symbol === r.symbol ? 'true' : undefined}
        >
          <span className="n">
            <b>{r.symbol}</b>
            {live.has(r.symbol) && <i title="Signal running" />}
            <small>{r.vol.toFixed(1)}× volume</small>
          </span>
          <Spark className={cx(r.chg >= 0 && 'up', r.chg < 0 && 'dn')} v={s.sparks[r.symbol]} prev={r.ltp / (1 + r.chg / 100)} />
          <span className="p">
            <Flash v={r.ltp}>{price(r.ltp)}</Flash>
            <small className={cx(r.chg > 0 && 'up', r.chg < 0 && 'dn')}>{signed(r.chg)}%</small>
          </span>
        </a>
      ))}
      {!s.watch.length && <p className="soft sm">Tap the star on any stock to build your own list here.</p>}
    </div>
  );
}

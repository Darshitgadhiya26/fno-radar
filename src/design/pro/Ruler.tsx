import { useMemo } from 'react';
import { Signal, cx, price } from '../../api';
import './Ruler.css';

/** The trade as a ruler: stop on the left, target on the right, live price as the marker. */
export function Ruler({ s }: { s: Signal }) {
  const entry = Math.min(62, Math.max(30, 100 / (1 + s.rr)));
  const pos = useMemo(() => {
    const r = s.nowR,
      e = entry;
    return Math.min(100, Math.max(0, r < 0 ? e * (1 + r) : e + (r / s.rr) * (100 - e)));
  }, [s, entry]);
  const label = useMemo(() => {
    return `Stop ${s.stop}, entry ${s.entry}, ${s.target ? 'target ' + s.target : 'hold until 15:15'}, price now ${s.ltp}`;
  }, [s]);

  const t = s.target;
  return (
    <div className="part c-ruler">
      <div className="track" role="img" aria-label={label}>
        <span className="loss" style={{ width: `${entry}%` }} />
        <span className="gain" style={{ left: `${entry}%` }} />
        <span className="tick" style={{ left: `${entry}%` }} />
        <span className={cx('dot', s.nowR > 0 && 'good')} style={{ left: `${pos}%` }} />
      </div>
      <div className="nums">
        <span>
          <i>Stop</i> {price(s.stop)}
        </span>
        <span className="mid" style={{ left: `${entry}%` }}>
          <i>Entry</i> {price(s.entry)}
        </span>
        <span>
          {t ? (
            <>
              <i>Target</i> {price(t)}{' '}
            </>
          ) : (
            <>
              <i>Hold to</i> 15:15{' '}
            </>
          )}
        </span>
      </div>
    </div>
  );
}

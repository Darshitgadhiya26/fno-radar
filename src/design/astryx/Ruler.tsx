import { useEffect, useRef, useState } from 'react';
import { Signal, price } from '../../api';

/** The width of a box on the page, kept up to date. */
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver((e) => setWidth(Math.floor(e[0].contentRect.width)));
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

interface Mark {
  at: number;
  top: string;
  val: string;
}
interface Zone {
  from: number;
  to: number;
  kind: 'up' | 'dn' | 'flat';
}
/** One scale for everything: its ends, a few marks, and the yellow marker that always means the price now. */
export function Ruler({
  lo,
  hi,
  now,
  marks,
  zones = [],
  label,
}: {
  lo: number;
  hi: number;
  now: number;
  marks: Mark[];
  zones?: Zone[];
  label: string;
}) {
  const [ref, w] = useWidth();
  const x = (v: number) => Math.min(100, Math.max(0, ((v - lo) / (hi - lo || 1)) * 100));
  // Labels sit under their marks, and move aside so that two never touch
  const size = (m: Mark) => Math.max(m.top.length * 7.6, m.val.length * 8.8) + 2;
  const left: number[] = [];
  marks.forEach((m, i) => {
    left[i] = Math.min(w - size(m), Math.max(0, (x(m.at) / 100) * w - size(m) / 2));
    if (i) left[i] = Math.max(left[i], left[i - 1] + size(marks[i - 1]) + 8);
  });
  for (let i = marks.length - 1, end = w; i >= 0; i--) {
    left[i] = Math.min(left[i], end - size(marks[i]));
    end = left[i] - 8;
  }
  return (
    <div className="ax-ruler" role="img" aria-label={label} ref={ref}>
      <div className="rule">
        {zones.map((z, i) => (
          <i
            key={i}
            className={'zone ' + z.kind}
            style={{ left: `${Math.min(x(z.from), x(z.to))}%`, width: `${Math.abs(x(z.to) - x(z.from))}%` }}
          />
        ))}
        {marks.map((m) => (
          <i key={m.top} className="mark" style={{ left: `${x(m.at)}%` }} />
        ))}
        <b style={{ left: `${x(now)}%` }} />
      </div>
      <div className="ends">
        {w > 0 &&
          marks.map((m, i) => (
            <span key={m.top} style={{ left: left[i], width: size(m), textAlign: x(m.at) < 1 ? 'start' : x(m.at) > 99 ? 'end' : 'center' }}>
              {m.top}
              <strong>{m.val}</strong>
            </span>
          ))}
      </div>
    </div>
  );
}

/** A trade on that scale, counted in R from the stop, so a buy and a sell both read from left to right. */
export function TradeRuler({ s }: { s: Signal }) {
  const end = s.target ? s.rr : Math.max(2, s.nowR);
  return (
    <Ruler
      label={`Stop ${price(s.stop)}, entry ${price(s.entry)}, ${s.target ? 'target ' + price(s.target) : 'hold until 15:15'}, price now ${price(s.ltp)}`}
      lo={-1}
      hi={end}
      now={s.nowR}
      zones={[
        { from: -1, to: 0, kind: 'flat' },
        { from: 0, to: s.nowR, kind: s.nowR > 0 ? 'up' : 'dn' },
      ]}
      marks={[
        { at: -1, top: 'Stop', val: price(s.stop) },
        { at: 0, top: 'Entry', val: price(s.entry) },
        { at: end, top: s.target ? 'Target' : 'Hold to', val: s.target ? price(s.target) : '15:15' },
      ]}
    />
  );
}

import { ReactNode, useEffect, useMemo, useRef } from 'react';
import { Signal, clock, cx, signed, useApi } from '../api';
import { TradeLine, Verdict } from '../design/kit';
import { NAMES } from '../engine/signals';
import { ICONS, IconName } from '../parts/icons';
import './Parts.css';

export function Ico({ n, s = 20, className }: { n: IconName; s?: number; className?: string }) {
  return (
    <span className={cx('part c-ico', className)}>
      <svg
        viewBox="0 0 24 24"
        width={s}
        height={s}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: ICONS[n] }}
      />
    </span>
  );
}

/** A short tint when a price moves, so a change is seen without reading. */
export function Flash({ v, className, children }: { v: number | undefined; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const old = useRef(v);
  useEffect(() => {
    const el = ref.current!;
    if (old.current !== undefined && v !== undefined && v !== old.current) {
      el.classList.remove('fu', 'fd');
      void el.offsetWidth;
      el.classList.add(v > old.current ? 'fu' : 'fd');
    }
    old.current = v;
  }, [v]);
  return (
    <b ref={ref} className={className}>
      {children}
    </b>
  );
}

export const VERDICT = { works: 'Worked in testing', unproven: 'Not proven', loses: 'Lost in testing' } as const;

export function Spark({ v, prev, className }: { v: number[]; prev: number; className?: string }) {
  const box = useMemo(() => {
    const a = [...v, prev],
      lo = Math.min(...a),
      hi = Math.max(...a);
    return (x: number) => 28 - ((x - lo) / (hi - lo || 1)) * 26;
  }, [v, prev]);
  const base = box(prev);
  const pts = useMemo(() => {
    const f = box,
      n = Math.max(38, v.length - 1);
    return v.map((x, i) => `${((i / n) * 100).toFixed(1)},${f(x).toFixed(1)}`).join(' ');
  }, [box, v]);

  return (
    <div className={cx('part c-spark', className)}>
      <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2="100" y1={base} y2={base} />
        <polyline points={pts} />
      </svg>
    </div>
  );
}

export const STATE: Record<string, string> = {
  Ready: 'At entry price',
  Running: 'Running',
  Stop: 'Stop hit',
  Target: 'Target hit',
  Time: 'Closed at 15:15',
  Open: 'Running',
};

export function SignalCard({ s }: { s: Signal }) {
  const api = useApi();

  const x = s;
  const k = api.snap!.kinds[x.kind];
  return (
    <div className="part c-signal">
      <a href={'#/stock/' + encodeURIComponent(x.symbol)}>
        <span className="top">
          <b>{x.symbol}</b>
          <span className={cx('side', x.dir < 0 && 'short')}>{x.dir > 0 ? 'Buy' : 'Sell'}</span>
          <span className={cx('r', x.nowR > 0 && 'up', x.nowR < 0 && 'dn')}>{signed(x.nowR, 1)}R</span>
        </span>
        <span className="sub">
          {NAMES[x.kind]} at {clock(x.time)}. {x.hold ? 'Waiting for fresh prices' : STATE[x.state]}
          {x.exitTime && x.state !== 'Time' ? ' at ' + clock(x.exitTime) : ''}.
        </span>
        <TradeLine s={x} />
        <span className="rec">
          <Verdict of={k.verdict}>{VERDICT[k.verdict]}</Verdict> won {k.win.toFixed(0)}% of {k.n.toLocaleString('en-IN')} tests
        </span>
      </a>
    </div>
  );
}

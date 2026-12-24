import { Token } from '@astryxdesign/core/Token';
import { KeyboardEvent, PointerEvent, useMemo, useState } from 'react';
import { Row, cx, signed, useApi } from '../../api';
import { useWidth } from './Ruler';

const STEP = 0.25;
const EDGE = 4.5;
const BINS = (EDGE * 2) / STEP;
const binOf = (chg: number) => Math.min(BINS - 1, Math.max(0, Math.floor((chg + EDGE) / STEP)));
/** The first and last columns also hold everything beyond the scale. */
function says(b: number) {
  const lo = -EDGE + b * STEP;
  if (b === 0) return `${signed(lo + STEP)}% or lower`;
  if (b === BINS - 1) return `${signed(lo)}% or higher`;
  return `${signed(lo)}% to ${signed(lo + STEP)}%`;
}

/** Every stock is one block, stacked where today's move falls. Slide across to read a column. */
export function Blocks({ rows, sector = null }: { rows: Row[]; sector?: string | null }) {
  const api = useApi();
  const [ref, w] = useWidth();
  const [bin, setBin] = useState(25);
  const cols = useMemo(() => {
    const a: Row[][] = Array.from({ length: BINS }, () => []);
    for (const r of [...rows].sort((p, q) => q.turn - p.turn)) a[binOf(r.chg)].push(r);
    return a;
  }, [rows]);
  const nifty = api.rows.get('NIFTY');
  const most = Math.max(8, ...cols.map((c) => c.length));
  const pw = w / BINS;
  const ph = Math.min(13, Math.max(5, Math.min(pw, 330 / most)));
  const top = 34;
  const H = Math.round(top + most * ph);
  const X = (chg: number) => ((Math.max(-EDGE, Math.min(EDGE, chg)) + EDGE) / STEP) * pw;
  const nx = nifty ? X(nifty.chg) : 0;
  const here = [...cols[bin]].filter((r) => !sector || r.sector === sector).sort((p, q) => q.chg - p.chg);

  const read = (e: PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect();
    setBin(Math.min(BINS - 1, Math.max(0, Math.floor(((e.clientX - b.left) / b.width) * BINS))));
  };
  const key = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    setBin(Math.min(BINS - 1, Math.max(0, bin + d)));
  };
  return (
    <div className="ax-blocks">
      <div
        ref={ref}
        className="plot"
        role="slider"
        tabIndex={0}
        aria-label="Stocks by how far they moved today"
        aria-valuemin={0}
        aria-valuemax={BINS - 1}
        aria-valuenow={bin}
        aria-valuetext={`${says(bin)}: ${here.length} stocks`}
        onKeyDown={key}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          read(e);
        }}
        onPointerMove={(e) => (e.buttons || e.pointerType === 'mouse') && read(e)}
      >
        <svg width={w} height={H + 26} aria-hidden="true">
          {w > 0 && (
            <>
              <rect x={bin * pw} y={0} width={pw} height={H} className="pick" />
              {cols.flatMap((c, i) =>
                c.map((r, j) => (
                  <rect
                    key={r.symbol}
                    x={i * pw + 0.5}
                    y={H - (j + 1) * ph + 0.5}
                    width={Math.max(1, pw - 1)}
                    height={ph - 1}
                    className={cx('b', r.chg > 0 && 'up', r.chg < 0 && 'dn', sector && r.sector !== sector && 'off')}
                  />
                )),
              )}
              {nifty && (
                <>
                  <rect x={nx - 2} y={20} width={4} height={H - 20} className="now" />
                  <text x={Math.min(w - 50, Math.max(50, nx))} y={13} textAnchor="middle" className="cap">
                    Nifty {signed(nifty.chg)}%
                  </text>
                </>
              )}
              <line x1={0} x2={w} y1={H + 0.5} y2={H + 0.5} className="base" />
              {[-4, -2, 0, 2, 4].map((t) => (
                <g key={t}>
                  <line x1={X(t)} x2={X(t)} y1={H} y2={H + 5} className="base" />
                  <text x={X(t)} y={H + 21} textAnchor="middle">
                    {t ? signed(t, 0) + '%' : '0'}
                  </text>
                </g>
              ))}
            </>
          )}
        </svg>
      </div>
      <div className="picked" aria-live="polite">
        <strong>{says(bin)}</strong>
        {here.slice(0, 8).map((r) => (
          <Token key={r.symbol} size="lg" label={r.symbol} onClick={() => api.go('stock', r.symbol)} />
        ))}
        {!here.length && <span>No stock here</span>}
        {here.length > 8 && <span>and {here.length - 8} more</span>}
      </div>
    </div>
  );
}

import { ReactNode, useState } from 'react';
import { PaperTrade, PaperView, clock, cx, day, errorText, price, rupees, signed, useApi } from '../api';
import { Button, Notice } from '../design/kit';
import { DELAYED, LIVE, Seen } from '../engine/health';
import { QUALITY } from '../engine/quality';
import { useCall, useNow } from '../hooks';
import { Bells } from './Idea';
import { Flash } from './Parts';
import './Paper.css';

/** How long, in words: 6 sec, 3 min, 2 h 5 min, 4 days. */
export function span(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} sec`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${Math.floor(h / 24)} day${h < 48 ? '' : 's'}`;
}

/**
 * Says how old a price is and counts on every second. The word in front follows the age of the last trade,
 * the seconds follow the last time this site read the price. A price from a one-minute candle shows its own age instead,
 * because reading it again within that minute does not make it newer.
 */
export function Age({ of: s, plain }: { of: Seen | null | undefined; /** Only the seconds. */ plain?: boolean }) {
  const now = useNow();
  if (!s) return null;
  if (!s.read) return <span className="part c-age old">No price read yet</span>;
  if (s.fresh === 'closed') {
    const at = new Date(s.traded || s.read).toISOString();
    return (
      <span className="part c-age closed">
        {plain ? '' : 'Market closed, '}last trade {clock(at)}
        {at.slice(0, 10) === new Date(now).toISOString().slice(0, 10) ? '' : `, ${day(at)}`}
      </span>
    );
  }
  const trade = now - s.traded;
  // Between two answers of the engine the seconds go on, so the age is worked out here. A broken connection or a strange price comes from the engine
  const state =
    s.fresh === 'off' || s.fresh === 'bad'
      ? s.fresh
      : s.traded > 0 && trade <= LIVE + 2000 && !s.byMinute
        ? 'live'
        : s.traded > 0 && trade <= DELAYED
          ? 'delayed'
          : 'old';
  return (
    <span
      className={cx('part c-age', state)}
      title={s.traded ? `Last trade at ${new Date(s.traded).toISOString().slice(11, 19)}` : undefined}
    >
      <i aria-hidden="true" />
      {!plain && <b>{QUALITY[state]}</b>}
      <span>
        {state === 'bad'
          ? 'a new price is being checked'
          : s.byMinute && s.traded > 0
            ? `${span(trade)} old`
            : `refreshed ${now - s.read < 1500 ? 'now' : `${span(now - s.read)} ago`}`}
      </span>
    </span>
  );
}

const W = 320;
const H = 104;
/** The price since the trade was opened, between its stop loss and its exits. */
function Path({ t }: { t: PaperTrade }) {
  // For an option it is not known where the share stood at the opening, so it gets no entry line
  const start = t.from;
  const levels = [
    { at: t.target, cls: 'win', name: t.x1 ? 'Exit 2' : 'Target' },
    { at: t.safe ? null : t.x1, cls: 'win thin', name: '' },
    { at: start, cls: 'start', name: t.safe ? 'Entry and stop' : 'Entry' },
    { at: t.safe ? null : t.stop, cls: 'risk', name: 'Stop' },
  ].filter((l): l is { at: number; cls: string; name: string } => l.at !== null && l.at > 0);
  if (t.line.length < 2) return null;
  const all = [...t.line, ...levels.map((l) => l.at)];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const y = (v: number) => 6 + (1 - (v - lo) / (hi - lo || 1)) * (H - 12);
  const x = (i: number) => (i / (t.line.length - 1)) * W;
  const to = (list: number[], from: number) => list.map((v, i) => `${i ? 'L' : 'M'}${x(i + from).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const end = t.line.length - 1;
  return (
    <div className="path" aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {levels.map((l) => (
          <line key={l.cls} className={l.cls} x1="0" x2={W} y1={y(l.at)} y2={y(l.at)} />
        ))}
        <path className="before" d={to(t.line.slice(0, t.open + 1), 0)} />
        <path className="run" d={to(t.line.slice(t.open), t.open)} />
      </svg>
      <span className="dot" style={{ top: `${(y(t.line[end]) / H) * 100}%` }} />
      {levels
        .filter((l) => l.name)
        .map((l) => (
          <small key={l.cls} className={l.cls} style={{ top: `${(y(l.at) / H) * 100}%` }}>
            {l.name}
          </small>
        ))}
    </div>
  );
}

const tone = (v: number | null) => cx(v !== null && v > 0 && 'up', v !== null && v < 0 && 'dn');
/** 2.1% away: how far the price still has to go. */
const far = (v: number | null) => (v === null ? '' : `${Math.abs(v).toFixed(1)}% away`);
const amount = (t: { kind: string; qty: number }) =>
  t.kind === 'STOCK' ? `${t.qty.toLocaleString('en-IN')} share${t.qty === 1 ? '' : 's'}` : `${t.qty.toLocaleString('en-IN')} units`;

/** One running paper trade: the result, the price and its age, the way to the stop loss and the exits, and every other number on request. */
export function PaperCard({ t, onChange, children }: { t: PaperTrade; onChange: () => void; children?: ReactNode }) {
  const api = useApi();
  const [all, setAll] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const buy = t.dir > 0;
  const many = t.style === 'strategy';
  const other = t.kind !== 'STOCK' && !many;
  async function close() {
    setBusy(true);
    setError('');
    try {
      await api.call('closeTrade', t.id);
      await api.refresh();
      onChange();
    } catch (e) {
      setError(errorText(e));
      setSure(false);
    }
    setBusy(false);
  }
  const rows: [string, ReactNode][] = [
    ['Came from', t.setup],
    ['Opened', `${day(t.opened, true)} at ${t.opened.slice(11, 19)}, ${span(t.age)} ago`],
    [
      'Closes by itself',
      t.style === 'day'
        ? `at 15:15${api.snap?.open && t.left ? `, in ${span(t.left)}` : ''}, or at the stop loss or ${t.x1 ? 'exits' : 'target'}`
        : t.until && `on ${day(t.until, true)} at the latest`,
    ],
    ...(many ? [] : ([['Value at the entry price', rupees(t.value)]] as [string, ReactNode][])),
    ['Money it ties up', rupees(t.used)],
    ['Before charges', <b className={tone(t.gross)}>{rupees(t.gross)}</b>],
    ['Charges if you close now', rupees(t.charges)],
    ['Slippage, estimated', rupees(t.slip)],
    ...(t.half
      ? ([
          [
            'Closed at exit price 1',
            `${t.half.qty.toLocaleString('en-IN')} at ${price(t.half.px)}${t.half.at ? `, ${clock(t.half.at)}` : ''}`,
          ],
        ] as [string, ReactNode][])
      : []),
    ...(t.hi !== null
      ? ([
          ['Highest since the entry', price(t.hi)],
          ['Lowest since the entry', price(t.lo!)],
        ] as [string, ReactNode][])
      : []),
    ...(other || many
      ? ([
          [
            `Price of ${t.symbol}`,
            <>
              {price(t.under)} <Age of={t.shareSeen} plain />
            </>,
          ],
        ] as [string, ReactNode][])
      : []),
    ['Change today', <span className={tone(t.chg)}>{signed(t.chg)}%</span>],
    ['Yesterday’s close', price(t.prev)],
    ...(t.day
      ? ([
          ['Today’s open', price(t.day.open)],
          ['Today’s highest', price(t.day.high)],
          ['Today’s lowest', price(t.day.low)],
        ] as [string, ReactNode][])
      : []),
    ...(t.vol > 0 ? ([['Shares traded today', t.vol.toLocaleString('en-IN')]] as [string, ReactNode][]) : []),
    ['Last trade on NSE', t.seen.traded ? new Date(t.seen.traded).toISOString().slice(11, 19) : 'None today'],
    ['Price last read', t.seen.read ? new Date(t.seen.read).toISOString().slice(11, 19) : 'Not yet'],
  ];
  return (
    <article className={cx('part c-paper', buy ? 'buy' : 'sell')} aria-label={`Paper ${buy ? 'buy' : 'sell'} ${t.label}`}>
      <header>
        {!many && <span className="side">{buy ? 'BUY' : 'SELL'}</span>}
        <a href={'#/stock/' + encodeURIComponent(t.symbol)}>
          <b>{t.kind === 'STOCK' ? t.symbol : t.label}</b>
          <small>{t.name}</small>
        </a>
        <p className="sum">
          <Flash v={t.pnl} className={tone(t.pnl)}>
            {t.pnl > 0 && '+'}
            {rupees(t.pnl)}
          </Flash>
          <small>after charges</small>
        </p>
      </header>
      {!many && (
        <p className="now">
          <Flash v={t.ltp}>{price(t.ltp)}</Flash>
          {t.move !== null && <span className={tone(t.move)}>{signed(t.move)}%</span>}
          <Age of={t.seen} />
        </p>
      )}
      {many && (
        <>
          <p className="now">
            <Age of={t.seen} />
          </p>
          <ul className="legs">
            {t.legs.map((l) => (
              <li key={`${l.strike}${l.call}${l.dir}`}>
                {l.dir > 0 ? 'Bought' : 'Sold'} {l.qty.toLocaleString('en-IN')} of {l.strike} {l.call ? 'CE' : 'PE'} at {price(l.entry)},
                now <b>{price(l.ltp)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
      {t.waiting && <p className="wait">Reading the prices from the time the site was closed. The result can still change.</p>}
      <Path t={t} />
      <dl className="levels">
        <div>
          <dt>Stop loss</dt>
          <dd className="dn">{many ? (t.stop ? rupees(-t.stop) : 'None') : price(t.stop)}</dd>
          <small>{t.safe ? 'at your entry price' : far(t.toStop)}</small>
        </div>
        {!many && (
          <div>
            <dt>Entry</dt>
            <dd>{price(other && t.from ? t.from : t.entry)}</dd>
            <small>
              {amount(t)}
              {t.half && `, ${(t.qty - t.half.qty).toLocaleString('en-IN')} left`}
            </small>
          </div>
        )}
        {t.x1 !== null && (
          <div>
            <dt>Exit 1</dt>
            <dd className="up">{price(t.x1)}</dd>
            <small>{t.safe ? 'reached' : far(t.toX1)}</small>
          </div>
        )}
        <div>
          <dt>{t.x1 !== null ? 'Exit 2' : 'Target'}</dt>
          <dd className="up">{t.target === null ? 'None' : many ? rupees(t.target) : price(t.target)}</dd>
          <small>{t.target === null ? `runs until ${t.until ? day(t.until) : '15:15'}` : far(t.toTarget)}</small>
        </div>
      </dl>
      {other && (
        <p className="soft sm">
          {t.from === null
            ? 'The stop loss and the target are prices of the share or index.'
            : `These four are prices of the share. The future itself was ${buy ? 'bought' : 'sold'} at ${price(t.entry)}.`}
        </p>
      )}
      {(t.atStop !== null || t.atTarget !== null) && (
        <p className="ends">
          {t.atStop !== null && (
            <span>
              At the stop: <b className={tone(t.atStop)}>{rupees(t.atStop)}</b>
            </span>
          )}
          {t.atTarget !== null && (
            <span>
              At {t.x1 !== null ? 'exit 2' : 'the target'}: <b className={tone(t.atTarget)}>{rupees(t.atTarget)}</b>
            </span>
          )}
        </p>
      )}
      {error && <Notice>{error}</Notice>}
      <div className="acts">
        {sure ? (
          <>
            <Button kind="sell" disabled={busy} onClick={() => void close()}>
              {busy ? 'Closing' : 'Yes, close it now'}
            </Button>
            <Button onClick={() => setSure(false)}>Keep it</Button>
          </>
        ) : (
          <>
            <Button onClick={() => setSure(true)}>Close trade</Button>
            {!many && <Bells symbol={t.symbol} at={[...(t.safe || !t.x1 ? [] : [t.x1]), ...(t.target ? [t.target] : []), t.stop]} />}
            <Button kind="link" pressed={all} onClick={() => setAll(!all)}>
              {all ? 'Less' : 'Details'}
            </Button>
          </>
        )}
      </div>
      {all && (
        <div className="all">
          <dl>
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {children}
        </div>
      )}
    </article>
  );
}

/** When the prices of the open trades come in, and a button for right now. */
export function Pulse({ v, onNow }: { v: PaperView; onNow: () => void }) {
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const api = useApi();
  const oldest = v.open.map((t) => t.seen).sort((a, b) => a.read - b.read)[0];
  const next = v.next === null ? 0 : Math.max(0, Math.ceil((v.next - now) / 1000));
  if (!v.market) return <p className="soft">The market is closed. These are the last prices. Swing trades go on when it opens.</p>;
  return (
    <div className="part c-pulse">
      <Age of={oldest} />
      <span className="soft">
        {v.live
          ? 'Every trade arrives at once.'
          : `A new price comes once a minute. Checked every ${v.every} seconds, next in ${next} sec.`}
      </span>
      {!v.live && (
        <Button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void api.call('refreshPaper').finally(() => {
              setBusy(false);
              onNow();
            });
          }}
        >
          {busy ? 'Refreshing' : 'Refresh now'}
        </Button>
      )}
    </div>
  );
}

/** The running paper trades of one kind, for the pages Today and Swing. Shows nothing when there are none. */
export function PaperNow({ kind, more }: { kind: 'day' | 'swing'; more?: (t: PaperTrade) => ReactNode }) {
  const { value: v, load } = useCall<PaperView>('paper', [], 1000);
  const open = (v?.open ?? []).filter((t) => (kind === 'swing') === (t.style === 'swing'));
  const over = (v?.over ?? []).filter((t) => (kind === 'swing') === t.swing);
  if (!v || !(open.length + over.length)) return null;
  const sum = open.reduce((a, t) => a + t.pnl, 0) + over.reduce((a, t) => a + t.pnl, 0);
  return (
    <section className="part c-papernow">
      <div className="head">
        <h3>Your {kind === 'swing' ? 'swing ' : ''}paper trades</h3>
        <p>
          {open.length} running{over.length > 0 && `, ${over.length} closed today`}: <b className={tone(sum)}>{rupees(sum)}</b>
        </p>
        <Button kind="link" href="#/paper">
          Open Paper trades
        </Button>
      </div>
      {open.length > 0 && (
        <>
          <Pulse v={{ ...v, open }} onNow={() => void load()} />
          <div className="cards">
            {open.map((t) => (
              <PaperCard key={t.id} t={t} onChange={() => void load()}>
                {more?.(t)}
              </PaperCard>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

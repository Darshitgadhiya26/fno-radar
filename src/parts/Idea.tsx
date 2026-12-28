import { ReactNode, useState } from 'react';
import { CallBook, clock, cx, day, errorText, price, rupees, signed, useApi } from '../api';
import { Button, Verdict } from '../design/kit';
import type { Seen } from '../engine/health';
import { Age } from './Paper';
import { VERDICT } from './Parts';
import './Idea.css';

/** What a card on Today, Swing and Long term needs. All three pages use the same card, so a price always stands in the same place. */
export interface IdeaProps {
  symbol: string;
  name: string;
  dir: number;
  /** The rule behind it. */
  label?: string;
  step: { text: string; tone: 'go' | 'wait' | 'good' | 'bad' | 'off' };
  lo: number;
  hi: number;
  x1: number;
  x2: number;
  stop: number;
  ltp: number;
  /** When that price was read. */
  seen?: Seen | null;
  /** Day of the last close, when no price of today was read yet. */
  close?: string | null;
  /** Gain since the entry price, in percent. */
  pct?: number | null;
  rating: number;
  verdict?: 'works' | 'unproven' | 'loses';
  past?: string;
  facts: { text: string; side: number; name?: string }[];
  /** One lot of futures cannot be halved: at exit 1 only the stop moves, and all of it ends at exit 2. */
  whole?: boolean;
  /** How many shares fit, and what that can lose and make. */
  size?: ReactNode;
  news?: ReactNode;
  more?: ReactNode;
  children?: ReactNode;
}

export const rateWord = (n: number, dir = 1) => {
  const w = dir > 0 ? 'buy' : 'sell';
  return n >= 80 ? `Strong ${w}` : n >= 60 ? w[0].toUpperCase() + w.slice(1) : n >= 40 ? 'Neutral' : `Weak ${w}`;
};

/** Stop, entry and exits on one line, with the price of this moment. */
function Track({ p }: { p: IdeaProps }) {
  const from = p.stop;
  const to = p.x2;
  const at = (v: number) => Math.min(100, Math.max(0, ((v - from) / (to - from || 1)) * 100));
  const a = at(p.dir > 0 ? p.lo : p.hi);
  const b = at(p.dir > 0 ? p.hi : p.lo);
  return (
    <div className="track" aria-hidden="true">
      <i className="risk" style={{ width: `${a}%` }} />
      <i className="zone" style={{ left: `${a}%`, width: `${Math.max(1.5, b - a)}%` }} />
      <i className="half" style={{ left: `${at(p.x1)}%` }} />
      <i className="now" style={{ left: `${at(p.ltp)}%` }} />
    </div>
  );
}

export function IdeaCard(p: IdeaProps) {
  const [open, setOpen] = useState(false);
  const buy = p.dir > 0;
  return (
    <article className={cx('part c-idea', buy ? 'buy' : 'sell')} aria-label={`${buy ? 'Buy' : 'Sell'} ${p.symbol}`}>
      <header>
        <span className="side">{buy ? 'BUY' : 'SELL'}</span>
        <a href={'#/stock/' + encodeURIComponent(p.symbol)}>
          <b>{p.symbol}</b>
          <small>{p.name}</small>
        </a>
        <span className={cx('step', p.step.tone)}>{p.step.text}</span>
      </header>
      <dl>
        <div className="in">
          <dt>Entry price</dt>
          <dd>{p.lo === p.hi ? price(p.lo) : `${price(p.lo)} to ${price(p.hi)}`}</dd>
        </div>
        <div>
          <dt>Exit price 1</dt>
          <dd className="up">{price(p.x1)}</dd>
          <small>{p.whole ? 'move the stop loss' : buy ? 'sell half' : 'buy back half'}</small>
        </div>
        <div>
          <dt>Exit price 2</dt>
          <dd className="up">{price(p.x2)}</dd>
          <small>{p.whole ? 'buy back' : buy ? 'sell the rest' : 'buy back the rest'}</small>
        </div>
        <div>
          <dt>Stop loss</dt>
          <dd className="dn">{price(p.stop)}</dd>
          <small>{Math.abs((p.stop / ((p.lo + p.hi) / 2) - 1) * 100).toFixed(1)}% away</small>
        </div>
      </dl>
      <Track p={p} />
      <p className="now">
        {p.close ? 'Last close' : 'Now'} <b>{price(p.ltp)}</b>
        {p.close && <span className="soft"> {day(p.close, true)}</span>}
        {p.pct !== undefined && p.pct !== null && <span className={cx(p.pct > 0 && 'up', p.pct < 0 && 'dn')}> {signed(p.pct, 1)}%</span>}
        <Age of={p.seen} />
        <span className="rate">
          {p.verdict === 'loses' ? 'Checks that fit' : 'Rating'} <b>{p.rating}</b>/100
          {p.verdict !== 'loses' && `, ${rateWord(p.rating, p.dir)}`}
        </span>
      </p>
      {p.label && (
        <p className="tested">
          <span>{p.label}</span>
          {p.verdict && <Verdict of={p.verdict}>{VERDICT[p.verdict]}</Verdict>}
          {p.past && <small>{p.past}</small>}
        </p>
      )}
      {p.news}
      {p.size && <div className="size">{p.size}</div>}
      <div className="acts">
        {p.children}
        <Button kind="link" onClick={() => setOpen(!open)} pressed={open}>
          {open ? 'Show less' : 'Why, and other ratings'}
        </Button>
      </div>
      {open && (
        <Reasons facts={p.facts} symbol={p.symbol}>
          {p.more}
        </Reasons>
      )}
    </article>
  );
}

/** What speaks for a call and what against it, and the ratings of other sites. */
export function Reasons({ facts, symbol, children }: { facts: IdeaProps['facts']; symbol: string; children?: ReactNode }) {
  const good = facts.filter((f) => f.side > 0);
  const poor = facts.filter((f) => f.side < 0);
  return (
    <div className="part c-why">
      <div>
        <h4>For it</h4>
        <ul className="good">{good.length ? good.map((f) => <li key={f.text}>{f.text}</li>) : <li>Nothing clear</li>}</ul>
      </div>
      <div>
        <h4>Against it</h4>
        <ul className="poor">{poor.length ? poor.map((f) => <li key={f.text}>{f.text}</li>) : <li>Nothing clear</li>}</ul>
      </div>
      {children}
      <Outside symbol={symbol} />
    </div>
  );
}

const enc = encodeURIComponent;
/**
 * Ratings from other sites, in their own official widgets. They run in closed frames, so they never see this page or the token,
 * and this page cannot read their numbers either. That is why they stand beside the app's rating and are not mixed into it.
 */
export function Outside({ symbol }: { symbol: string }) {
  const api = useApi();
  const [on, setOn] = useState(false);
  const tv = symbol.replace(/[&-]/g, '_');
  const setup = {
    interval: '1D',
    width: '100%',
    height: '100%',
    isTransparent: true,
    symbol: 'BSE:' + tv,
    showIntervalTabs: true,
    displayMode: 'single',
    colorTheme: api.theme,
    // The same fields that TradingView's own embed script adds
    utm_source: location.hostname,
    utm_medium: 'widget',
    utm_campaign: 'technical-analysis',
    'page-uri': location.host + location.pathname,
  };
  return (
    <section className="part c-outside">
      <h4>Ratings from other sites</h4>
      {on ? (
        <div className="frames">
          <figure>
            <iframe
              title={`TradingView rating of ${symbol}`}
              src={`https://www.tradingview-widget.com/embed-widget/technical-analysis/?locale=en#${enc(JSON.stringify(setup))}`}
              loading="lazy"
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            />
            <figcaption>
              <a href={`https://in.tradingview.com/symbols/NSE-${enc(tv)}/technicals/`} target="_blank" rel="noopener">
                TradingView
              </a>
              , from the chart, BSE prices at the end of the day
            </figcaption>
          </figure>
          <figure>
            <iframe
              title={`Trendlyne checklist of ${symbol}`}
              src={`https://trendlyne.com/web-widget/checklist-widget/Poppins/${enc(symbol)}/?posCol=00A25B&primaryCol=006AFF&negCol=EB3B00&neuCol=F7941E`}
              loading="lazy"
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            />
            <figcaption>
              <a href={`https://trendlyne.com/equity/${enc(symbol)}/stock-page/`} target="_blank" rel="noopener">
                Trendlyne
              </a>
              , from the company
            </figcaption>
          </figure>
        </div>
      ) : (
        <Button onClick={() => setOn(true)}>Show TradingView and Trendlyne</Button>
      )}
      <p className="soft sm">
        Loads from those sites and tells them which share you look at. Read more on{' '}
        <a href={`https://www.screener.in/company/${enc(symbol)}/`} target="_blank" rel="noopener">
          Screener
        </a>{' '}
        or{' '}
        <a href={`https://www.nseindia.com/get-quotes/equity?symbol=${enc(symbol)}`} target="_blank" rel="noopener">
          NSE
        </a>
        .
      </p>
    </section>
  );
}

/** The three pages belong to the owner. A visitor of a public site sees this. */
export function Locked({ what }: { what: string }) {
  return (
    <div className="part c-locked">
      <h2>{what} is for you only</h2>
      <p>
        This site can be opened by anyone who has the address. Buy and sell calls that the public can read may need a SEBI registration, so
        they stay closed until the app knows it is you. Do one of these two:
      </p>
      <ol>
        <li>
          <b>Add your free Upstox token in this browser.</b> It also brings company results, news and tick-by-tick prices. The Long term
          page needs it in any case.
          <span>
            <Button kind="main" href="#/settings">
              Open Settings
            </Button>
          </span>
        </li>
        <li>
          <b>Or turn the Vercel login on again.</b> In Vercel open the project, then Settings, Deployment Protection, and switch on Require
          Log In. The app notices it by itself.
        </li>
      </ol>
    </div>
  );
}

/** Three alerts in one tap: at both exits and at the stop loss. */
export function Bells({ symbol, at }: { symbol: string; at: number[] }) {
  const api = useApi();
  const [msg, setMsg] = useState('');
  const mine = (api.snap?.alerts ?? []).filter(
    (a) => a.symbol === symbol && !a.done && at.some((p) => Math.abs(a.price - p) < 0.01),
  ).length;
  async function set() {
    try {
      for (const p of at) await api.call('addAlert', symbol, p);
      await api.refresh();
      setMsg('');
    } catch (e) {
      setMsg(errorText(e));
    }
  }
  return (
    <>
      {mine >= at.length ? <span className="soft sm">Alerts are set</span> : <Button onClick={() => void set()}>Set price alerts</Button>}
      {msg && <span className="dn sm">{msg}</span>}
    </>
  );
}

const HOW: Record<string, string> = {
  Time: 'Time was over',
  Stop: 'Stop loss',
  Entry: 'Closed at the entry price after exit 1',
  'Exit 2': 'Exit price 2',
};
/** Every call that was shown, with its end. Nothing can be removed. */
export function CallLog({ book, long }: { book: CallBook; long?: boolean }) {
  return (
    <section className="panel part c-calllog">
      <h3>Record of calls</h3>
      {!book.count ? (
        <p className="soft">
          Every call that you see here is written down with its price, and later with its end. Bad calls stay in the list too.
        </p>
      ) : (
        <>
          <p>
            {book.count} call{book.count === 1 ? '' : 's'}, {book.finished} finished.{' '}
            {book.finished > 0 && (
              <>
                {book.won} made money. Average <b className={cx(book.avg > 0 && 'up', book.avg < 0 && 'dn')}>{signed(book.avg, 2)}%</b>{' '}
                after costs
                {long && <>, the Nifty in the same days {signed(book.nifty, 2)}%</>}.
              </>
            )}
            {book.finished < 100 && ' Fewer than 100 finished calls say little.'}
          </p>
          <div className="wrap">
            <table>
              <thead>
                <tr>
                  <th>Share</th>
                  <th>Result</th>
                  <th>Call</th>
                  <th>When</th>
                  <th>Price</th>
                </tr>
              </thead>
              <tbody>
                {book.rows.map((c) => (
                  <tr key={c.id}>
                    <th>
                      <a href={'#/stock/' + encodeURIComponent(c.symbol)}>{c.symbol}</a>
                    </th>
                    <td>
                      {!c.end ? (
                        <span className="soft">Running</span>
                      ) : (
                        <>
                          {c.end.pct !== null && (
                            <b className={cx(c.end.pct > 0 && 'up', c.end.pct < 0 && 'dn')}>{signed(c.end.pct, 1)}% </b>
                          )}
                          <span className="soft">{HOW[c.end.how] ?? c.end.how}</span>
                        </>
                      )}
                    </td>
                    <td className={c.dir > 0 ? 'up' : 'dn'}>{c.dir > 0 ? 'Buy' : 'Sell'}</td>
                    <td>
                      {day(c.at)}, {clock(c.at)}
                    </td>
                    <td>{price(c.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/** Loads while daily prices come in. */
export function Reading({ v }: { v: { busy: boolean; done: number; total: number; error: string | null } }) {
  return (
    <div className="part c-reading" role="status">
      <h2>{v.error ? 'Daily prices did not load' : 'Reading daily prices'}</h2>
      <p className="soft">
        {v.error ??
          (v.total ? `${v.done} of ${v.total} shares. The first time takes a minute or two, later only the new day is read.` : 'Starting.')}
      </p>
      {v.total > 0 && !v.error && (
        <i>
          <b style={{ width: `${(100 * v.done) / v.total}%` }} />
        </i>
      )}
    </div>
  );
}

export const money = (loss: number, gain: number) => (
  <>
    can lose <b className="dn">{rupees(loss)}</b>, can make <b className="up">{rupees(gain)}</b> after charges
  </>
);

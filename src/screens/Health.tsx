import { useState } from 'react';
import { CompanyState, HealthView, clock, cx, day, price, useApi } from '../api';
import { Button, Notice } from '../design/kit';
import { useCall, useEvery } from '../hooks';
import { Fresh } from '../engine/health';
import { Tag } from '../parts/Safety';
import './Health.css';

const time = (t: string | null, now: string) =>
  !t ? 'Not yet' : t.slice(0, 10) === now.slice(0, 10) ? t.slice(11, 19) : `${day(t)}, ${clock(t)}`;
const span = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 90
    ? `${s} seconds`
    : s < 5400
      ? `${Math.round(s / 60)} minutes`
      : s < 172800
        ? `${Math.round(s / 3600)} hours`
        : `${Math.round(s / 86400)} days`;
};

/** What each state means, in the order from good to bad. */
const STATES: [Fresh, string][] = [
  ['live', 'trade by trade, the last one within a minute'],
  ['delayed', 'up to 15 minutes old, or one price a minute'],
  ['old', 'older, or no trade today'],
  ['off', 'the price service does not answer'],
  ['bad', 'a strange price is being checked'],
  ['none', 'no price came in yet'],
  ['closed', 'last price of the session'],
];
/** What the price source really offers, checked in its documentation on 28 December 2026. Nothing here is guessed when it is missing. */
const OFFER: [string, 'yes' | 'token' | 'no', string][] = [
  ['Prices, candles, volume, VWAP, open interest', 'yes', 'one price a minute'],
  ['Every trade at once', 'token', 'live connection'],
  ['Buyer, seller, spread and NSE limits', 'token', 'shares, futures, options'],
  ['Greeks and volatility of options from the exchange feed', 'token', 'without it the app works out delta and theta itself'],
  ['Results, news, owners, dividends', 'token', 'large shares'],
  ['Buying and selling of foreign and Indian funds', 'token', 'planned'],
  ['Delivery volume', 'no', 'Upstox does not offer it'],
  ['Calendar of results and economic events', 'no', 'Upstox does not offer it'],
  ['Years of past option prices', 'no', 'only with a paid Upstox plan'],
];
const mb = (v: number | null) => (v === null ? 'Unknown' : v < 1e6 ? 'under 1 MB' : `${Math.round(v / 1e6).toLocaleString('en-IN')} MB`);

const companyText = (c: CompanyState | null, token: boolean) =>
  !c?.reach
    ? 'Checking'
    : !c.reach.company
      ? 'This browser is not allowed to read them'
      : !token
        ? 'Ready, needs the free token'
        : c.text
          ? c.text
          : c.have
            ? `${c.have} of ${c.of} companies${c.reading ? ', reading more' : ''}`
            : c.reach.company < 300
              ? 'Ready. They load when you open Long term'
              : `Upstox answered with error ${c.reach.company}`;

export function Health() {
  const api = useApi();
  const [h, setH] = useState<HealthView | null>(null);
  const [all, setAll] = useState(false);
  useEvery(() => void api.call<HealthView>('health').then(setH, () => {}), 1500);
  const { value: co } = useCall<CompanyState>('companyState', [], 4000);
  const s = api.snap!;
  if (!h) return <p className="soft">Checking…</p>;
  const f = s.fresh;
  const title = !h.online
    ? 'This device is offline'
    : s.phase === 'error'
      ? 'Prices did not load'
      : !h.loaded
        ? 'Prices are loading'
        : !h.open
          ? 'The market is closed. These are its last prices'
          : h.hold
            ? 'Prices are not good enough for signals'
            : f === 'live'
              ? h.ticks
                ? 'Prices are live, trade by trade'
                : 'The Nifty is live, other stocks follow within minutes'
              : f === 'delayed'
                ? h.age !== null && h.age < 120000
                  ? 'Prices are about one minute behind'
                  : 'Prices are a few minutes behind'
                : f === 'off'
                  ? 'The price service does not answer'
                  : 'Prices are old';
  const link =
    h.link.state === 'on'
      ? 'Connected'
      : h.link.state === 'connecting'
        ? 'Connecting'
        : h.link.state === 'waiting'
          ? `Reconnecting in ${h.link.retryIn} seconds, try ${h.link.tries}`
          : h.token
            ? 'Resting until the market opens'
            : 'Not in use';
  const rows: [string, string][] = [
    ['Where prices come from', 'NSE, through Upstox'],
    ['Connection', !h.online ? 'Offline' : f === 'off' ? 'No answer right now' : h.okAt ? 'Working' : 'No answer yet'],
    ['Last answer from Upstox', time(h.okAt, s.now)],
    ['Newest trade seen', time(h.last, s.now)],
    ['Age of that trade', h.age === null ? 'Unknown' : span(h.age)],
    ['Trade-by-trade connection (WebSocket)', link],
    ...(h.token
      ? ([
          ['Last message on it', time(h.link.heardAt, s.now)],
          ['Reconnects today', String(h.link.restarts)],
          ['Late or repeated ticks ignored', String(h.late + h.twice)],
        ] as [string, string][])
      : []),
    [
      'Time for one answer',
      h.speed
        ? `usually ${h.speed.usual.toLocaleString('en-IN')} ms, slowest ${h.speed.slow.toLocaleString('en-IN')} ms`
        : 'Not measured yet',
    ],
    ...(h.tokenEnds ? ([['Your token ends on', day(new Date(h.tokenEnds).toISOString(), true)]] as [string, string][]) : []),
    ...(h.status.NSE_EQ ? ([['NSE says about shares', h.status.NSE_EQ]] as [string, string][]) : []),
    ...(h.status.NSE_FO ? ([['NSE says about futures and options', h.status.NSE_FO]] as [string, string][]) : []),
    ['Company results and news', companyText(co, h.token)],
    ['Requests in 30 minutes', `${Math.max(0, h.used).toLocaleString('en-IN')} of ${h.limit.toLocaleString('en-IN')}`],
    [
      'This device’s clock',
      h.skew === null
        ? 'Could not be checked'
        : Math.abs(h.skew) < 5000
          ? 'Correct'
          : `${span(Math.abs(h.skew))} ${h.skew > 0 ? 'ahead' : 'behind'}`,
    ],
  ];
  return (
    <div className="part c-health">
      <div>
        <h2>{title}</h2>
        <p className="soft">New signals and paper trades are only allowed on fresh prices.</p>
      </div>
      {h.hold && <Notice>{h.hold}</Notice>}
      {h.failed && (!h.okAt || h.failed.at > h.okAt) && (
        <Notice>
          At {clock(h.failed.at)}: {h.failed.text}
        </Notice>
      )}
      <div className="cols">
        <section className="panel">
          <h3>Connection</h3>
          <dl>
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {!h.token && (
            <p className="soft sm">
              Without a token Upstox hands out each minute about 25 seconds after it ends, so prices are half a minute to one and a half
              minutes old. The free, read-only token brings every trade at once. <a href="#/settings">Add it in Settings</a>.
            </p>
          )}
        </section>
        <section className="panel">
          <h3>
            {h.loaded} of {h.total} stocks and indices loaded
          </h3>
          <dl>
            {STATES.filter(([k]) => (h.open ? k !== 'closed' : k === 'closed' || h.count[k] > 0)).map(([k, says]) => (
              <div key={k}>
                <dt>
                  <Tag f={k} plain />
                  <span className="soft">{says}</span>
                </dt>
                <dd>{h.count[k]}</dd>
              </div>
            ))}
          </dl>
          {h.failing.length > 0 && (
            <>
              <p>
                {h.failing.length} did not load: {h.failing.slice(0, all ? 200 : 6).join(', ')}
                {!all && h.failing.length > 6 && (
                  <>
                    {' '}
                    <Button kind="link" onClick={() => setAll(true)}>
                      and {h.failing.length - 6} more
                    </Button>
                  </>
                )}
              </p>
              <p>
                <Button onClick={() => void api.call('reload')}>Read them again</Button>
              </p>
            </>
          )}
          {h.gaps.length > 0 && (
            <>
              <h3>Candles are missing</h3>
              <p className="soft sm">New signals in these stocks wait until the candles are complete.</p>
              <ul>
                {h.gaps.slice(0, 12).map((g) => (
                  <li key={g.symbol}>
                    <a href={'#/stock/' + encodeURIComponent(g.symbol)}>{g.symbol}</a>
                    <span className={cx(g.missing > g.want / 2 && 'dn')}>
                      {g.missing} of {g.want}
                    </span>
                  </li>
                ))}
              </ul>
              {h.gaps.length > 12 && <p className="soft sm">And {h.gaps.length - 12} more.</p>}
            </>
          )}
          {h.open && !h.failing.length && !h.gaps.length && h.loaded > 0 && (
            <p className="up">No stock failed and no candles are missing.</p>
          )}
          {h.waits && (
            <p className="soft sm">
              {h.waits.n} smaller stock{h.waits.n === 1 ? ' waits' : 's wait'}
              {h.waits.minutes ? ` about ${h.waits.minutes} minute${h.waits.minutes === 1 ? '' : 's'}` : ''}. Upstox allows 2,000 requests
              in 30 minutes, and indices, F&O stocks and open paper trades come first.
            </p>
          )}
        </section>
        <section className="panel">
          <h3>{h.refusals ? `${h.refusals} strange price${h.refusals === 1 ? ' was' : 's were'} not used` : 'Strange prices'}</h3>
          <p className="soft sm">
            A price far from the last one, outside the limits of NSE or with a time in the future is held back until a second, later trade
            says the same. Until then no signal and no paper trade uses it, and no stop loss is hit by it.
          </p>
          {h.refused.length > 0 ? (
            <dl>
              {h.refused.map((r, i) => (
                <div key={i}>
                  <dt>
                    {r.at.slice(11, 19)} {r.symbol}
                  </dt>
                  <dd>
                    {price(r.ltp)}, last was {price(r.last)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="up">None since you opened the site.</p>
          )}
          {h.damaged > 0 && <p>{h.damaged.toLocaleString('en-IN')} damaged candles were left out.</p>}
        </section>
        <section className="panel">
          <h3>Your saved data</h3>
          {h.storage.text ? <Notice>{h.storage.text}</Notice> : <p className="up">Trades, settings and calls are being saved.</p>}
          <dl>
            <div>
              <dt>Used in this browser</dt>
              <dd>{mb(h.storage.used)}</dd>
            </div>
            <div>
              <dt>Protected from automatic cleaning</dt>
              <dd>{h.storage.kept === null ? 'Unknown' : h.storage.kept ? 'Yes' : 'No'}</dd>
            </div>
          </dl>
          <p className="soft sm">
            {h.storage.kept === false && 'The browser may delete it when the device runs out of space. '}
            Save a backup in <a href="#/settings">Settings</a> from time to time.
          </p>
        </section>
        <section className="panel">
          <h3>What this app can get</h3>
          <dl>
            {OFFER.map(([name, can, says]) => (
              <div key={name}>
                <dt>
                  {name}
                  <span className="soft sm">{says}</span>
                </dt>
                <dd className={cx(can === 'no' && 'soft')}>
                  {can === 'yes' ? 'Yes' : can === 'token' ? (h.token ? 'Yes' : 'Needs the token') : 'Unavailable'}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="panel">
          <h3>Diary</h3>
          <p className="soft sm">
            What went wrong and what came back. It holds no token, no amounts and no trades, and stays in this browser.
          </p>
          {h.diary.length > 0 ? (
            <ol>
              {h.diary.map((l, i) => (
                <li key={i}>
                  <b>{l.at.slice(0, 10) === s.now.slice(0, 10) ? l.at.slice(11, 19) : `${day(l.at)}, ${clock(l.at)}`}</b> {l.text}
                  {l.n > 1 && <span className="soft"> {l.n} times</span>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="soft">Nothing yet.</p>
          )}
        </section>
      </div>
      <p className="soft sm">Version {__VERSION__}</p>
    </div>
  );
}

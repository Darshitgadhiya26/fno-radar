import { useState } from 'react';
import { CompanyState, HealthView, clock, cx, day, useApi } from '../api';
import { Button, Notice } from '../design/kit';
import { useCall, useEvery } from '../hooks';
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
                ? 'Prices are a few minutes behind'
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
    ['Connection', !h.online ? 'Offline' : h.okAt ? 'Working' : 'No answer yet'],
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
              A free, read-only Upstox token turns on the trade-by-trade connection. <a href="#/settings">Add it in Settings</a>.
            </p>
          )}
        </section>
        <section className="panel">
          <h3>
            {h.loaded} of {h.total} stocks and indices loaded
          </h3>
          <dl>
            {(['live', 'delayed', 'old', 'closed'] as const)
              .filter((k) => h.count[k] > 0 || (h.open && k !== 'closed'))
              .map((k) => (
                <div key={k}>
                  <dt>
                    <Tag f={k} plain />
                    <span className="soft">
                      {k === 'live'
                        ? 'last trade within a minute'
                        : k === 'delayed'
                          ? 'last trade 1 to 15 minutes ago'
                          : k === 'old'
                            ? 'older, or no trade today'
                            : 'last price of the session'}
                    </span>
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
        </section>
      </div>
    </div>
  );
}

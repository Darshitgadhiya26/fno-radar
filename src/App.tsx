import { Component, ComponentType, ReactNode, useEffect } from 'react';
import { Page, useApi } from './api';
import { Button, Frame, MarketScreen, Notice } from './design/kit';
import { focusSearch } from './design/nav';
import { Ico } from './parts/Parts';
import { Alerts } from './screens/Alerts';
import { Charts } from './screens/Charts';
import { Costs } from './screens/Costs';
import { Health } from './screens/Health';
import { Learn } from './screens/Learn';
import { Long } from './screens/Long';
import { OiPage } from './screens/Oi';
import { Options } from './screens/Options';
import { Paper } from './screens/Paper';
import { Practice } from './screens/Practice';
import { Proof } from './screens/Proof';
import { Risk } from './screens/Risk';
import { Sectors } from './screens/Sectors';
import { SettingsPage } from './screens/Settings';
import { Signals } from './screens/Signals';
import { Stock } from './screens/Stock';
import { Stocks } from './screens/Stocks';
import { Strategy } from './screens/Strategy';
import { Swing } from './screens/Swing';
import { Today } from './screens/Today';
import { Trades } from './screens/Trades';

const SCREENS: Record<Page, ComponentType> = {
  market: MarketScreen,
  today: Today,
  swing: Swing,
  long: Long,
  paper: Paper,
  signals: Signals,
  stocks: Stocks,
  stock: Stock,
  options: Options,
  strategy: Strategy,
  charts: Charts,
  sectors: Sectors,
  oi: OiPage,
  learn: Learn,
  risk: Risk,
  trades: Trades,
  practice: Practice,
  alerts: Alerts,
  costs: Costs,
  proof: Proof,
  health: Health,
  settings: SettingsPage,
};

/** If one page breaks, only that page shows a message. The menu and every other page keep working. */
class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  componentDidCatch(e: unknown) {
    console.error(e);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="wait" role="alert">
        <h2>This page had a problem</h2>
        <p>Your trades and settings are safe. The other pages still work.</p>
        <Button kind="main" onClick={() => this.setState({ broken: false })}>
          Try again
        </Button>
      </div>
    );
  }
}

export function App() {
  const api = useApi();
  const s = api.snap;
  const w = s?.warning;
  const Screen = SCREENS[api.page];
  useEffect(() => {
    // "/" or Ctrl+K jumps to the search box
    const key = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      if ((e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        focusSearch();
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  return (
    <Frame>
      {api.stopped && <Notice>The scanner stopped. Reload the page.</Notice>}
      {w && <Notice>{w}</Notice>}
      {!s || (s.phase !== 'ready' && !['settings', 'learn', 'risk', 'health'].includes(api.page)) ? (
        <>
          {s?.phase === 'error' ? (
            <div className="wait" role="alert">
              <h2>{s?.trouble === 'tab' ? 'Open in another tab' : s?.trouble === 'offline' ? 'You are offline' : 'Prices did not load'}</h2>
              <p>{s?.text}</p>
              <Button kind="main" onClick={() => api.call('retry')}>
                {s?.trouble === 'tab' ? 'Use this tab' : 'Try again now'}
              </Button>
              {s?.trouble !== 'tab' && (
                <p className="soft">{s!.retryIn > 0 ? 'Trying again by itself in ' + s!.retryIn + ' seconds.' : 'Trying again.'}</p>
              )}
              {(s?.trouble === 'refused' || s?.trouble === 'unreachable') && (
                <p className="soft">
                  <a
                    href="https://api.upstox.com/v3/historical-candle/intraday/NSE_INDEX%7CNifty%2050/minutes/15"
                    target="_blank"
                    rel="noopener"
                  >
                    Test Upstox on this device
                  </a>
                  . If a page of numbers opens, your network is fine and only this site is being refused.
                </p>
              )}
            </div>
          ) : (
            <>
              <p className="soft" role="status">
                {s?.text || 'Starting'}…
              </p>
              <div className="skel" aria-hidden="true">
                <i className="sk" />
                <i className="sk" />
                <i className="sk" />
                <i className="sk" />
                <i className="sk big" />
                <i className="sk half" />
                <i className="sk half" />
              </div>
            </>
          )}
        </>
      ) : (
        <>
          {s.phase === 'ready' && s.done < s.total * 0.96 && api.page !== 'learn' && (s.done < 225 || api.page === 'stocks') && (
            <div
              className="prog"
              role="progressbar"
              aria-label="Loading stocks"
              aria-valuemin={0}
              aria-valuenow={s.done}
              aria-valuemax={s.total}
            >
              <span>
                Loading {s.done} of {s.total} stocks.{' '}
                {s.full
                  ? 'The rest follows when the price service allows it again.'
                  : s.done < 225
                    ? 'F&O stocks come first and take about 2 minutes.'
                    : 'Stocks outside F&O fill in over the next hour, busiest first.'}
              </span>
              <i>
                <b style={{ width: `${(100 * s.done) / s.total}%` }} />
              </i>
            </div>
          )}
          {api.page === 'market' && !api.learnt && (
            <div className="panel new">
              <p>
                <b>New here? Learn this app in 10 minutes.</b>
                <br />
                <span lang="gu">નવા છો? 10 મિનિટમાં આ એપ શીખો.</span>
              </p>
              <Button kind="main" href="#/learn">
                Learn, <span lang="gu">શીખો</span>
              </Button>
              <Button kind="icon" label="Hide this" onClick={api.markLearnt}>
                <Ico n="close" s={18} />
              </Button>
            </div>
          )}
          <Guard key={api.page + api.symbol}>
            <Screen />
          </Guard>
        </>
      )}
    </Frame>
  );
}

import { ReactNode, useEffect, useRef, useState } from 'react';
import { cx, price, signed, useApi } from '../../api';
import { Find } from '../../parts/Find';
import { Flash, Ico } from '../../parts/Parts';
import { Tag } from '../../parts/Safety';
import { Watch } from '../../parts/Watch';
import { Button } from '../kit';
import { GROUPS, TABS, useNav } from '../nav';
import './Frame.css';

/** A dark menu on the left, prices along the top, the watchlist on wide screens, and five tabs on a phone. */
export function Frame({ children }: { children: ReactNode }) {
  const api = useApi();
  const s = api.snap;
  const { menu, first, rest, here, strip, counts, state, open, fresh } = useNav();
  const [more, setMore] = useState(false);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    const shut = (e: KeyboardEvent) => e.key === 'Escape' && setMore(false);
    addEventListener('keydown', shut);
    return () => removeEventListener('keydown', shut);
  }, []);
  return (
    <div className={cx('part c-root', 'm-' + menu)}>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to the page
      </a>
      <aside className="rail">
        <a className="logo" href="#/market">
          <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
            <circle cx="16" cy="16" r="13" fill="none" stroke="#ffc24b" strokeWidth="2.4" />
            <circle cx="16" cy="16" r="6.5" fill="none" stroke="#ffc24b" strokeWidth="2" opacity=".55" />
            <path d="M16 16 25 7" stroke="#ffc24b" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="21.5" cy="19.5" r="2.6" fill="#45d6a0" />
          </svg>
          <span>FNO Radar</span>
        </a>
        <nav aria-label="Main">
          {GROUPS.map((g) => (
            <div key={g.name}>
              <h2>{g.name}</h2>
              {g.tabs.map((t) => (
                <a key={t.id} href={'#/' + t.id} aria-current={here === t.id ? 'page' : undefined} title={t.name}>
                  <Ico n={t.id} />
                  <span>{t.name}</span>
                  {!!counts[t.id] && <b aria-label={counts[t.id] + ' running'}>{counts[t.id]}</b>}
                </a>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="body">
        <header>
          <a className="mark" href="#/market">
            FNO Radar
          </a>
          <Find hint="Find a stock or page" pages={TABS} onPick={(e) => api.go('stock', e)} />
          <div className="tick">
            <span className="state">
              <i className={cx(open && 'on')} />
              {state}
            </span>
            {fresh && (
              <a href="#/health" aria-label="Data Health">
                <Tag f={fresh} at={strip[0]?.at} />
              </a>
            )}
            {strip.map((i) => (
              <a key={i.symbol} href={'#/stock/' + encodeURIComponent(i.symbol)}>
                {i.name} <Flash v={i.ltp}>{price(i.ltp)}</Flash>
                <span className={cx(i.chg > 0 && 'up', i.chg < 0 && 'dn')}>{signed(i.chg)}%</span>
              </a>
            ))}
          </div>
          <Button
            kind="icon"
            label="Learn how this page works"
            title="Learn how this page works"
            href={'#/learn/' + (api.page === 'learn' ? 'start' : api.page)}
          >
            <Ico n="help" />
          </Button>
          <Button
            kind="icon"
            className="theme"
            label={api.theme === 'dark' ? 'Use the light theme' : 'Use the dark theme'}
            onClick={() => api.flip()}
          >
            <Ico n={api.theme === 'dark' ? 'sun' : 'moon'} />
          </Button>
        </header>
        <main id="main" tabIndex={-1} ref={main}>
          {children}
        </main>
        <footer>Prices come from NSE through Upstox. For your own study, not investment advice. This site cannot place orders.</footer>
      </div>
      {s?.phase === 'ready' && (
        <aside className="side" aria-label="Watchlist">
          <Watch />
        </aside>
      )}
      <nav className="phone" aria-label="Main">
        {more && (
          <>
            <button className="veil" aria-label="Close the menu" onClick={() => setMore(false)} />
            <div className="sheet">
              {rest.map((t) => (
                <a key={t.id} href={'#/' + t.id} aria-current={here === t.id ? 'page' : undefined} onClick={() => setMore(false)}>
                  <Ico n={t.id} s={24} />
                  {t.name}
                </a>
              ))}
              <button
                onClick={() => {
                  api.flip();
                  setMore(false);
                }}
              >
                <Ico n={api.theme === 'dark' ? 'sun' : 'moon'} s={24} />
                {api.theme === 'dark' ? 'Light' : 'Dark'} theme
              </button>
            </div>
          </>
        )}
        {first.map((t) => (
          <a key={t.id} href={'#/' + t.id} aria-current={here === t.id ? 'page' : undefined} onClick={() => setMore(false)}>
            <Ico n={t.id} s={22} />
            {t.short}
            {!!counts[t.id] && t.id === 'paper' && <b aria-label={counts[t.id] + ' running'}>{counts[t.id]}</b>}
          </a>
        ))}
        <button className={cx(rest.some((t) => t.id === here) && 'cur')} aria-expanded={more} onClick={() => setMore(!more)}>
          <Ico n="more" s={22} />
          More
        </button>
      </nav>
      <div className="toasts" aria-live="assertive">
        {api.toasts.map((t) => (
          <div key={t.id}>
            <a
              href={t.to ? '#/' + t.to : t.symbol ? '#/stock/' + encodeURIComponent(t.symbol) : '#/signals'}
              onClick={() => api.drop(t.id)}
            >
              <b>{t.title}</b>
              <span>{t.text}</span>
            </a>
            <Button kind="icon" label="Close" onClick={() => api.drop(t.id)}>
              <Ico n="close" s={18} />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

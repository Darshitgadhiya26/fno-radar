import { AppShell } from '@astryxdesign/core/AppShell';
import { BottomSheet } from '@astryxdesign/core/BottomSheet';
import { Drawer, DrawerHeader } from '@astryxdesign/core/Drawer';
import { Heading } from '@astryxdesign/core/Heading';
import { List, ListItem } from '@astryxdesign/core/List';
import { Tab, TabList, TabMenu } from '@astryxdesign/core/TabList';
import { TopNav, TopNavHeading } from '@astryxdesign/core/TopNav';
import library from '@astryxdesign/core/astryx.css?inline';
import reset from '@astryxdesign/core/reset.css?inline';
import { Theme } from '@astryxdesign/core/theme';
import { ReactNode, useInsertionEffect, useState } from 'react';
import { Page, cx, price, signed, useApi } from '../../api';
import { Find } from '../../parts/Find';
import { Flash, Ico } from '../../parts/Parts';
import { Tag } from '../../parts/Safety';
import { Watch } from '../../parts/Watch';
import { Button } from '../kit';
import { GROUPS, TABS, useNav } from '../nav';
import { theme } from './theme';

/** The library's own styles are on the page only while this design is, so they never reach the other one. */
function useLibrary() {
  useInsertionEffect(() => {
    const style = document.createElement('style');
    style.textContent = reset + library;
    document.head.append(style);
    return () => style.remove();
  }, []);
}

/** A white bar with tabs along the top, full-width pages, and a tab bar at the bottom on a phone. In Settings the menu can go to the bottom or the side for good. */
export function Frame({ children }: { children: ReactNode }) {
  useLibrary();
  const api = useApi();
  const { menu, first, rest, here, strip, counts, state, open, fresh } = useNav();
  const [more, setMore] = useState(false);
  const [watch, setWatch] = useState(false);
  const ready = api.snap?.phase === 'ready';
  const [main, analyse, you] = GROUPS;
  const badge = (id: Page) => (counts[id] ? <span className="ax-count">{counts[id]}</span> : undefined);
  const visit = (id: string) => {
    setMore(false);
    location.hash = '#/' + id;
  };
  const sun = <Ico n={api.theme === 'dark' ? 'sun' : 'moon'} />;
  const dark = api.theme === 'dark' ? 'Use the light theme' : 'Use the dark theme';
  return (
    <Theme theme={theme} mode={api.theme}>
      <div className={cx('ax', 'm-' + menu)}>
        {menu === 'side' && (
          <nav className="ax-side" aria-label="Main">
            <div className="all">
              {GROUPS.map((g) => (
                <div key={g.name}>
                  <h2>{g.name}</h2>
                  {g.tabs.map((t) => (
                    <a key={t.id} href={'#/' + t.id} aria-current={here === t.id ? 'page' : undefined}>
                      <Ico n={t.id} />
                      {t.name}
                      {badge(t.id)}
                    </a>
                  ))}
                </div>
              ))}
            </div>
            <div className="few">
              {first.map((t) => (
                <a key={t.id} href={'#/' + t.id} aria-current={here === t.id ? 'page' : undefined}>
                  <Ico n={t.id} s={22} />
                  {t.short}
                </a>
              ))}
              <button className={cx(rest.some((t) => t.id === here) && 'cur')} aria-expanded={more} onClick={() => setMore(true)}>
                <Ico n="more" s={22} />
                More
              </button>
            </div>
          </nav>
        )}
        <AppShell
          height="auto"
          variant="surface"
          mobileNav={false}
          topNav={
            <div className="ax-top" role="banner">
              <TopNav
                label="Main"
                heading={<TopNavHeading heading="FNO Radar" headingHref="#/market" />}
                startContent={
                  <div className="ax-tabs">
                    <TabList value={here} onChange={visit}>
                      {main.tabs.map((t) => (
                        <Tab key={t.id} value={t.id} label={t.short} href={'#/' + t.id} endContent={badge(t.id)} />
                      ))}
                      <TabMenu label={analyse.name} options={analyse.tabs.map((t) => ({ value: t.id, label: t.name }))} />
                      <TabMenu label={you.name} options={you.tabs.map((t) => ({ value: t.id, label: t.name }))} />
                    </TabList>
                  </div>
                }
                endContent={
                  <div className="ax-end">
                    <Find hint="Find a stock or page" pages={TABS} onPick={(s) => api.go('stock', s)} />
                    {ready && (
                      <Button kind="icon" label="Watchlist" title="Watchlist" onClick={() => setWatch(true)}>
                        <Ico n="star" />
                      </Button>
                    )}
                    <Button
                      kind="icon"
                      label="Learn how this page works"
                      title="Learn how this page works"
                      href={'#/learn/' + (api.page === 'learn' ? 'start' : api.page)}
                    >
                      <Ico n="help" />
                    </Button>
                    <span className="ax-wide">
                      <Button kind="icon" label={dark} title={dark} onClick={api.flip}>
                        {sun}
                      </Button>
                    </span>
                  </div>
                }
              />
              <div className="ax-strip">
                <span>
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
                    {i.name} <Flash v={i.ltp}>{price(i.ltp)}</Flash>{' '}
                    <span className={cx(i.chg > 0 && 'up', i.chg < 0 && 'dn')}>{signed(i.chg)}%</span>
                  </a>
                ))}
              </div>
            </div>
          }
        >
          <div className="ax-page">{children}</div>
          <footer>Prices come from NSE through Upstox. For your own study, not investment advice. This site cannot place orders.</footer>
        </AppShell>
        <div className="ax-dock">
          <TabList
            size="lg"
            layout="fill"
            value={more || rest.some((t) => t.id === here) ? 'more' : here}
            onChange={(v) => (v === 'more' ? setMore(true) : visit(v))}
          >
            {first.map((t) => (
              <Tab key={t.id} value={t.id} label={t.short} href={'#/' + t.id} endContent={t.id === 'paper' ? badge(t.id) : undefined} />
            ))}
            <Tab value="more" label="More" />
          </TabList>
        </div>
        <BottomSheet isOpen={more} onOpenChange={setMore} label="More pages" height="hug" padding={4}>
          <div className="ax-more">
            {GROUPS.map((g) => (
              <List key={g.name} density="compact" header={<Heading level={3}>{g.name}</Heading>}>
                {g.tabs.map((t) => (
                  <ListItem
                    key={t.id}
                    label={t.name}
                    startContent={<Ico n={t.id} />}
                    isSelected={here === t.id}
                    onClick={() => visit(t.id)}
                  />
                ))}
              </List>
            ))}
          </div>
          <Button
            onClick={() => {
              api.flip();
              setMore(false);
            }}
          >
            {sun} {dark}
          </Button>
        </BottomSheet>
        <Drawer isOpen={watch} onOpenChange={setWatch} label="Watchlist" width={360} padding={4}>
          <DrawerHeader title={api.snap?.watch.length ? 'Watchlist' : 'Busiest stocks'} onOpenChange={setWatch} />
          {watch && (
            <div onClick={(e) => (e.target as Element).closest('a') && setWatch(false)}>
              <Watch />
            </div>
          )}
        </Drawer>
        <div className="ax-toasts" aria-live="assertive">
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
    </Theme>
  );
}

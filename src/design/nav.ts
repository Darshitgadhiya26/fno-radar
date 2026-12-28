import { useMemo } from 'react';
import { Page, clock, day, useApi } from '../api';
import type { IconName } from '../parts/icons';

/** `short` is for the bar at the bottom of a phone. */
const T = (id: Page & IconName, name: string, short = name) => ({ id, name, short });

export const GROUPS = [
  {
    name: 'Trade',
    tabs: [
      T('market', 'Market'),
      T('today', 'Today'),
      T('swing', 'Swing'),
      T('long', 'Long term'),
      T('paper', 'Paper trades', 'Paper'),
      T('signals', 'Signals'),
      T('stocks', 'Stocks'),
      T('options', 'Options'),
    ],
  },
  {
    name: 'Analyse',
    tabs: [T('strategy', 'Strategy builder'), T('charts', 'Multi chart'), T('sectors', 'Sectors'), T('oi', 'OI build-up')],
  },
  {
    name: 'You',
    tabs: [
      T('learn', 'Learn'),
      T('risk', 'Risk Manager'),
      T('trades', 'Journal'),
      T('practice', 'Practice'),
      T('alerts', 'Alerts'),
      T('costs', 'Costs'),
      T('proof', 'Track record'),
      T('health', 'Data Health'),
      T('settings', 'Settings'),
    ],
  },
];

export const TABS = GROUPS.flatMap((g) => g.tabs);

/** What every top bar and menu needs to know, whatever it looks like. */
export function useNav() {
  const { snap, page, menu, dock } = useApi();
  const first = dock.map((p) => TABS.find((t) => t.id === p)!);
  const rest = TABS.filter((t) => !dock.includes(t.id));
  const here = page === 'stock' ? 'stocks' : page;
  const strip = (snap?.indices ?? []).filter((i) => ['NIFTY', 'BANKNIFTY', 'VIX'].includes(i.symbol));
  const running = useMemo(
    () =>
      snap ? snap.setups.filter((x) => (x.state === 'Ready' || x.state === 'Running') && snap.kinds[x.kind].verdict !== 'loses').length : 0,
    [snap],
  );
  /** Small numbers beside a page name: signals and paper trades that run now. */
  const counts: Partial<Record<Page, number>> = { signals: running, paper: snap?.day.open ?? 0 };
  const state = !snap
    ? 'Starting'
    : snap.open
      ? `Open, ${clock(snap.now)}`
      : `${snap.why ? snap.why + ', c' : 'C'}losed. Opens ${day(snap.next, true)}, ${clock(snap.next)}`;
  return { menu, first, rest, here, strip, counts, state, open: !!snap?.open, fresh: snap?.open ? snap.fresh : null };
}
/** Puts the cursor in the search box of the top bar. */
export function focusSearch() {
  const box = document.querySelector<HTMLInputElement>('header input, [role=banner] input');
  box?.focus();
  box?.select();
}

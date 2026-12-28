import { useSyncExternalStore } from 'react';
import type { Desk } from './engine/desk';
import type { Scanner } from './engine/scanner';
import { keep, recall } from './format';

export * from './format';

/** The screens and the engine share one set of types, so they cannot drift apart. */
type Out<K extends keyof Scanner> = Scanner[K] extends (...a: never[]) => infer R ? Awaited<R> : never;
export type Snap = Out<'snapshot'>;
export type Row = Snap['rows'][number];
export type Signal = Snap['setups'][number];
export type StockView = Out<'stock'>;
export type Candle = StockView['bars'][number];
export type Chain = Extract<Out<'options'>, { empty: false }>;
export type OptionsView = Out<'options'>;
export type ProofView = Out<'proofView'>;
export type Trade = Out<'trades'>[number];
export type Settings = Out<'settings'> & { token?: string; forget?: boolean };
export type Replay = Out<'replay'>;
export type Oi = Out<'oi'>;
export type Hit = Out<'search'>[number];
export type MarketView = Out<'market'>;
export type Habits = Out<'habits'>;
export type OiView = Out<'oiView'>;
export type Straddle = Out<'straddle'>;
export type TradeCheck = Out<'checkTake'>;
export type HealthView = Out<'health'>;
type Open<T> = Exclude<T, { locked: true }>;
export type TodayView = Out<'todayView'>;
export type TodayCard = Open<TodayView>['buys'][number];
export type SwingView = Out<'swingView'>;
type SwingReady = Extract<Open<SwingView>, { ready: true }>;
export type SwingCard = SwingReady['buys'][number];
export type SwingOwn = SwingReady['own'][number];
export type PaperView = Out<'paper'>;
export type PaperTrade = PaperView['open'][number];
export type LongView = Out<'longView'>;
export type LongRow = Extract<Open<LongView>, { ready: true }>['rows'][number];
export type ShareView = Out<'share'>;
export type SwingProofView = ReturnType<Desk['proofView']>;
export type CallBook = ReturnType<Desk['record']>;
export type CompanyState = ReturnType<Desk['companyState']>;

export const PAGES = [
  'market',
  'today',
  'swing',
  'long',
  'paper',
  'signals',
  'stocks',
  'stock',
  'options',
  'strategy',
  'charts',
  'sectors',
  'oi',
  'risk',
  'trades',
  'practice',
  'alerts',
  'costs',
  'proof',
  'health',
  'settings',
  'learn',
] as const;
export type Page = (typeof PAGES)[number];
/** The two looks a person can choose in Settings. */
export const DESIGNS = ['pro', 'astryx'] as const;
export type Design = (typeof DESIGNS)[number];
export type Theme = 'dark' | 'light';
/** Where the menu stands. Automatic follows the design: at the bottom on a phone, at the side or on top on a computer. */
export const MENUS = ['auto', 'bottom', 'side'] as const;
export type Menu = (typeof MENUS)[number];
/** The five pages that are always one tap away. The rest is under More. */
export const FIRST: Page[] = ['market', 'today', 'swing', 'long', 'paper'];
export interface Toast {
  id: number;
  title: string;
  text: string;
  symbol: string;
  /** The page that a tap opens, when it is not a stock. */
  to?: Page;
}

interface State {
  snap: Snap | null;
  stopped: boolean;
  page: Page;
  symbol: string;
  /** What the Learn page shows, and whether this person has opened it before. */
  topic: string;
  learnt: boolean;
  theme: Theme;
  design: Design;
  menu: Menu;
  dock: Page[];
  toasts: Toast[];
  rows: Map<string, Row>;
}

const root = document.documentElement;
const savedMenu = () => recall<string>('menu', 'auto');
/** Five different pages that exist. Anything else is ignored. A choice of four, from before the page Paper trades, keeps its order and gets that page. */
function goodDock(v: unknown): Page[] | null {
  if (!Array.isArray(v) || (v.length !== 4 && v.length !== 5) || new Set(v).size !== v.length) return null;
  if (!v.every((p) => PAGES.includes(p as Page) && p !== 'stock')) return null;
  const list = v as Page[];
  return list.length === 5 ? list : [...list, list.includes('paper') ? FIRST.find((p) => !list.includes(p))! : 'paper'];
}
const data: State = {
  snap: null,
  stopped: false,
  page: 'market',
  symbol: 'NIFTY',
  topic: 'start',
  learnt: recall('learnt', false),
  theme: root.dataset.theme === 'light' ? 'light' : 'dark',
  design: root.dataset.design === 'astryx' ? 'astryx' : 'pro',
  menu: MENUS.find((m) => m === savedMenu()) ?? 'auto',
  dock: goodDock(recall<unknown>('dock', null)) ?? FIRST,
  toasts: [],
  rows: new Map(),
};

// ---------- the engine, off the main thread
const waiting = new Map<number, { ok: (v: unknown) => void; fail: (e: Error) => void }>();
let lastId = 0;
let audio: AudioContext | undefined;
/** In the one-file version the engine travels inside the page itself. */
function make() {
  const code = document.getElementById('engine')?.textContent;
  return code
    ? new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))
    : new Worker(new URL('./engine/engine.worker.ts', import.meta.url), { type: 'module' });
}
const worker = make();
worker.onmessage = ({ data: m }) => {
  const w = waiting.get(m.id);
  waiting.delete(m.id);
  if (m.error) w?.fail(new Error(m.error));
  else w?.ok(m.value);
};
worker.onerror = () => patch({ stopped: true });

/** Asks the engine for something by name. */
let asked = false;
/** Asks the browser not to clean this site's data away by itself. Only after something worth keeping was made, because some browsers ask the person. */
function protect(name: string) {
  if (asked || !/^(take|saveSettings|addOwn|note|restore)/.test(name)) return;
  asked = true;
  void navigator.storage?.persist?.().catch(() => {});
}
function call<T = void>(name: string, ...args: unknown[]) {
  protect(name);
  return new Promise<T>((ok, fail) => {
    const id = ++lastId;
    waiting.set(id, { ok: ok as (v: unknown) => void, fail });
    worker.postMessage({ id, name, args });
  });
}
async function refresh() {
  try {
    const s = await call<Snap>('snapshot');
    patch({ snap: s, rows: new Map([...s.indices, ...s.rows].map((r) => [r.symbol, r])) });
    s.events.forEach((e) => tell(e, s.sound, s.voice));
  } catch {
    /* the next poll tries again */
  }
}
async function poll() {
  await refresh();
  const s = api.snap;
  setTimeout(poll, document.hidden ? 15000 : s?.phase !== 'ready' ? 300 : s.ticks ? 1000 : 2000);
}

// ---------- things any screen can do
function go(page: Page, symbol?: string) {
  location.hash = '#/' + page + (symbol ? '/' + encodeURIComponent(symbol) : '');
}
/** The colour of the phone's own bar at the top, so it matches the page. */
const BAR: Record<Design, Record<Theme, string>> = {
  pro: { dark: '#0a1120', light: '#12264a' },
  astryx: { dark: '#1a1a19', light: '#ffffff' },
};
function look(change: { theme?: Theme; design?: Design }) {
  const theme = change.theme ?? api.theme;
  const design = change.design ?? api.design;
  root.dataset.theme = theme;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', BAR[design][theme]);
  keep('theme', theme);
  keep('design', design);
  patch({ theme, design });
}
/** Where the menu stands and which pages come first in it. */
function setMenu(change: { menu?: Menu; dock?: Page[] }) {
  const menu = change.menu ?? api.menu;
  const dock = goodDock(change.dock) ?? api.dock;
  keep('menu', JSON.stringify(menu));
  keep('dock', JSON.stringify(dock));
  patch({ menu, dock });
}
const flip = () => look({ theme: api.theme === 'dark' ? 'light' : 'dark' });
function markLearnt() {
  keep('learnt', 'true');
  patch({ learnt: true });
}
/** Reads text aloud with the voice built into the phone or computer. */
function say(text: string) {
  if (!('speechSynthesis' in window)) return false;
  speechSynthesis.cancel();
  const plain = text
    .replace(/−/g, 'minus ')
    .replace(/\+(?=\d)/g, 'plus ')
    .replace(/F&O/g, 'F and O')
    .replace(/₹([\d,.]+)/g, '$1 rupees');
  const u = new SpeechSynthesisUtterance(plain);
  u.lang = 'en-IN';
  u.rate = 1.02;
  speechSynthesis.speak(u);
  return true;
}
/** A short message in the corner. */
function message(title: string, text: string, symbol = '', to?: Page) {
  const id = ++lastId;
  patch({ toasts: [...api.toasts.filter((x) => x.title !== title || x.text !== text).slice(-2), { id, title, text, symbol, to }] });
  setTimeout(() => drop(id), 12000);
}
function tell(e: { title: string; text: string; symbol: string; to?: Page }, sound: boolean, voice: boolean) {
  message(e.title, e.text, e.symbol, e.to);
  if (sound && audio) {
    const a = audio;
    const g = a.createGain();
    g.connect(a.destination);
    g.gain.setValueAtTime(0.08, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.5);
    [660, 880].forEach((f, i) => {
      const o = a.createOscillator();
      o.frequency.value = f;
      o.connect(g);
      o.start(a.currentTime + i * 0.14);
      o.stop(a.currentTime + 0.5);
    });
  }
  if (voice) say(e.title);
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(e.title, { body: e.text });
    } catch {
      /* phones need an installed app for this */
    }
  }
}
function drop(id: number) {
  patch({ toasts: api.toasts.filter((x) => x.id !== id) });
}

// ---------- the store
const actions = { call, refresh, go, look, setMenu, flip, markLearnt, say, drop, message };
export type Api = State & typeof actions;
/** Always the newest state. Screens use useApi(); loops and timers that outlive one drawing read this. */
export let api: Api = { ...data, ...actions };
const listeners = new Set<() => void>();
function patch(change: Partial<State>) {
  api = { ...api, ...change };
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
export const useApi = () => useSyncExternalStore(subscribe, () => api);
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Reload the page.');

export function start() {
  const route = () => {
    const [, p, s] = location.hash.split('/');
    const page = PAGES.find((x) => x === p) ?? 'market';
    patch({ page, ...(page === 'learn' ? { topic: s ?? 'start' } : s ? { symbol: decodeURIComponent(s) } : {}) });
    scrollTo(0, 0);
  };
  addEventListener('hashchange', route);
  route();
  document.addEventListener('visibilitychange', () => {
    void call('hidden', document.hidden);
    if (!document.hidden) void refresh();
  });
  // Browsers only allow sound after the person has touched the page
  addEventListener(
    'pointerdown',
    () => {
      try {
        audio ??= new AudioContext();
      } catch {
        /* no sound here */
      }
    },
    { once: true },
  );
  void call('start');
  void poll();
}

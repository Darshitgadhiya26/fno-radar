import { Injectable, computed, signal } from '@angular/core';
import type { Scanner } from '../engine/scanner';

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

export const PAGES = ['market', 'signals', 'stocks', 'stock', 'options', 'strategy', 'charts', 'sectors', 'oi', 'trades', 'practice', 'alerts', 'costs', 'proof', 'settings', 'learn'] as const;
export type Page = (typeof PAGES)[number];

@Injectable({ providedIn: 'root' })
export class Api {
  private worker = this.make();
  private waiting = new Map<number, { ok: (v: unknown) => void; fail: (e: Error) => void }>();
  private id = 0; private audio?: AudioContext;
  readonly snap = signal<Snap | null>(null);
  readonly stopped = signal(false);
  readonly page = signal<Page>('market');
  readonly symbol = signal('NIFTY');
  /** What the Learn page shows, and whether this person has opened it before. */
  readonly topic = signal('start'); readonly learnt = signal(recall('learnt', false));
  readonly theme = signal<'dark' | 'light'>(document.documentElement.dataset['theme'] === 'light' ? 'light' : 'dark');
  readonly toasts = signal<{ id: number; title: string; text: string; symbol: string }[]>([]);
  readonly rows = computed(() => { const s = this.snap(); return new Map<string, Row>(s ? [...s.indices, ...s.rows].map((r) => [r.symbol, r]) : []); });

  constructor() {
    this.worker.onmessage = ({ data }) => { const w = this.waiting.get(data.id); this.waiting.delete(data.id); if (data.error) w?.fail(new Error(data.error)); else w?.ok(data.value); };
    this.worker.onerror = () => this.stopped.set(true);
    const route = () => { const [, p, s] = location.hash.split('/'); const page = PAGES.find((x) => x === p) ?? 'market'; if (page === 'learn') this.topic.set(s ?? 'start'); else if (s) this.symbol.set(decodeURIComponent(s)); this.page.set(page); scrollTo(0, 0); };
    addEventListener('hashchange', route); route();
    document.addEventListener('visibilitychange', () => { void this.call('hidden', document.hidden); if (!document.hidden) void this.refresh(); });
    // Browsers only allow sound after the person has touched the page
    addEventListener('pointerdown', () => { try { this.audio ??= new AudioContext(); } catch { /* no sound here */ } }, { once: true });
    void this.call('start'); void this.poll();
  }
  /** In the one-file version the engine travels inside the page itself. */
  private make() {
    const code = document.getElementById('engine')?.textContent;
    return code ? new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))) : new Worker(new URL('../engine/engine.worker', import.meta.url), { type: 'module' });
  }

  call<T = void>(name: string, ...args: unknown[]) {
    return new Promise<T>((ok, fail) => { const id = ++this.id; this.waiting.set(id, { ok: ok as (v: unknown) => void, fail }); this.worker.postMessage({ id, name, args }); });
  }
  go(page: Page, symbol?: string) { location.hash = '#/' + page + (symbol ? '/' + encodeURIComponent(symbol) : ''); }
  async refresh() { try { const s = await this.call<Snap>('snapshot'); this.snap.set(s); s.events.forEach((e) => this.tell(e, s.sound, s.voice)); } catch { /* the next poll tries again */ } }
  private async poll() { await this.refresh(); setTimeout(() => this.poll(), document.hidden ? 15000 : this.snap()?.phase !== 'ready' ? 300 : this.snap()?.ticks ? 1000 : 2000); }

  flip() { const t = this.theme() === 'dark' ? 'light' : 'dark'; document.documentElement.dataset['theme'] = t; document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#0a1120' : '#12264a'); keep('theme', t); this.theme.set(t); }
  /** Reads text aloud with the voice built into the phone or computer. */
  say(text: string) { if (!('speechSynthesis' in window)) return false; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text.replace(/−/g, 'minus ').replace(/\+(?=\d)/g, 'plus ').replace(/F&O/g, 'F and O').replace(/₹([\d,.]+)/g, '$1 rupees')); u.lang = 'en-IN'; u.rate = 1.02; speechSynthesis.speak(u); return true; }
  private tell(e: { title: string; text: string; symbol: string }, sound: boolean, voice: boolean) {
    const id = ++this.id; this.toasts.update((t) => [...t.slice(-2), { id, ...e }]); setTimeout(() => this.drop(id), 12000);
    if (sound && this.audio) { const a = this.audio, g = a.createGain(); g.connect(a.destination); g.gain.setValueAtTime(0.08, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.5); [660, 880].forEach((f, i) => { const o = a.createOscillator(); o.frequency.value = f; o.connect(g); o.start(a.currentTime + i * 0.14); o.stop(a.currentTime + 0.5); }); }
    if (voice) this.say(e.title);
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') try { new Notification(e.title, { body: e.text }); } catch { /* phones need an installed app for this */ }
  }
  drop(id: number) { this.toasts.update((t) => t.filter((x) => x.id !== id)); }
  static error(e: unknown) { return e instanceof Error ? e.message : 'Something went wrong. Reload the page.'; }
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }), two = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const rupees = (v: number) => (v < 0 ? '−₹' : '₹') + inr.format(Math.abs(v));
export const signed = (v: number, d = 2) => { const t = Math.abs(v).toFixed(d); return (+t === 0 ? '' : v > 0 ? '+' : '−') + t; };
export const price = (v: number) => two.format(v);
export const crore = (v: number) => (v >= 1 ? '₹' + inr.format(v) + ' Cr' : 'under ₹1 Cr');
export const big = (v: number) => { const a = Math.abs(v), t = a >= 1e7 ? (a / 1e7).toFixed(1) + ' Cr' : a >= 1e5 ? (a / 1e5).toFixed(1) + ' L' : a >= 1e3 ? (a / 1e3).toFixed(0) + 'K' : a.toFixed(0); return (v < 0 ? '−' : '') + t; };
/** Times are IST without an offset, so read the clock text directly. */
export const clock = (t: string) => t.slice(11, 16);
export const day = (t: string, week = false) => new Date(t.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(week ? { weekday: 'short' } : {}) });
/** Small choices remembered in this browser. Some phones block storage, and then they last until the page closes. */
const kept = new Map<string, string>();
export function keep(key: string, value: string) { kept.set(key, value); try { localStorage.setItem(key, value); } catch { /* kept for this visit */ } }
export function recall<T>(key: string, fallback: T): T { try { const v = localStorage.getItem(key) ?? kept.get(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } }
export const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

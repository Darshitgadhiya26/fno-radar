import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { Alerts } from './alerts';
import { Api, Page, clock, day, keep, price, signed } from './api';
import { Charts } from './charts';
import { Costs } from './costs';
import { Find } from './find';
import { IconName } from './icons';
import { Learn } from './learn';
import { Market } from './market';
import { OiPage } from './oi';
import { Options } from './options';
import { Flash, Ico } from './parts';
import { Practice } from './practice';
import { Proof } from './proof';
import { Sectors } from './sectors';
import { SettingsPage } from './settings';
import { Signals } from './signals';
import { Stock } from './stock';
import { Stocks } from './stocks';
import { Strategy } from './strategy';
import { Trades } from './trades';
import { Watch } from './watch';

const T = (id: Page & IconName, name: string) => ({ id, name });
const GROUPS = [{ name: 'Trade', tabs: [T('market', 'Market'), T('signals', 'Signals'), T('stocks', 'Stocks'), T('options', 'Options')] }, { name: 'Analyse', tabs: [T('strategy', 'Strategy builder'), T('charts', 'Multi chart'), T('sectors', 'Sectors'), T('oi', 'OI build-up')] }, { name: 'You', tabs: [T('learn', 'Learn'), T('trades', 'Journal'), T('practice', 'Practice'), T('alerts', 'Alerts'), T('costs', 'Costs'), T('proof', 'Track record'), T('settings', 'Settings')] }];

@Component({
  selector: 'app-root', imports: [Alerts, Charts, Costs, Find, Flash, Ico, Learn, Market, OiPage, Options, Practice, Proof, Sectors, SettingsPage, Signals, Stock, Stocks, Strategy, Trades, Watch], changeDetection: ChangeDetectionStrategy.OnPush, host: { '(document:keydown)': 'key($event)' },
  template: `
    @let s = api.snap();
    <a class="skip" href="#main" (click)="$event.preventDefault(); main.focus()">Skip to the page</a>
    <aside class="rail">
      <a class="logo" href="#/market"><svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="none" stroke="#ffc24b" stroke-width="2.4" /><circle cx="16" cy="16" r="6.5" fill="none" stroke="#ffc24b" stroke-width="2" opacity=".55" /><path d="M16 16 25 7" stroke="#ffc24b" stroke-width="2.6" stroke-linecap="round" /><circle cx="21.5" cy="19.5" r="2.6" fill="#45d6a0" /></svg><span>FNO Radar</span></a>
      <nav aria-label="Main">@for (g of groups; track g.name) { <div><h2>{{ g.name }}</h2>@for (t of g.tabs; track t.id) { <a [href]="'#/' + t.id" [attr.aria-current]="here() === t.id ? 'page' : null" [title]="t.name"><app-ico [n]="t.id" /><span>{{ t.name }}</span>@if (t.id === 'signals' && count()) { <b [attr.aria-label]="count() + ' running'">{{ count() }}</b> }</a> }</div> }</nav>
    </aside>
    <div class="body">
      <header>
        <a class="mark" href="#/market">FNO Radar</a>
        <app-find [pages]="tabs" hint="Find a stock or page" (pick)="api.go('stock', $event)" />
        <div class="tick">
          <span class="state"><i [class.on]="s?.open"></i>{{ state() }}</span>
          @for (i of strip(); track i.symbol) { <a [href]="'#/stock/' + enc(i.symbol)">{{ i.name }} <b [flash]="i.ltp">{{ p(i.ltp) }}</b> <span [class.up]="i.chg > 0" [class.dn]="i.chg < 0">{{ sg(i.chg) }}%</span></a> }
        </div>
        <a class="icon" [href]="'#/learn/' + (api.page() === 'learn' ? 'start' : api.page())" aria-label="Learn how this page works" title="Learn how this page works"><app-ico n="help" /></a>
        <button class="icon theme" (click)="api.flip()" [attr.aria-label]="api.theme() === 'dark' ? 'Use the light theme' : 'Use the dark theme'"><app-ico [n]="api.theme() === 'dark' ? 'sun' : 'moon'" /></button>
      </header>
      <main id="main" #main tabindex="-1">
        @if (api.stopped()) { <p class="warn">The scanner stopped. Reload the page.</p> }
        @if (s?.warning; as w) { <p class="warn">{{ w }}</p> }
        @if (!s || (s.phase !== 'ready' && api.page() !== 'settings' && api.page() !== 'learn')) {
          @if (s?.phase === 'error') { <div class="wait" role="alert"><h2>{{ s?.trouble === 'tab' ? 'Open in another tab' : s?.trouble === 'offline' ? 'You are offline' : 'Prices did not load' }}</h2><p>{{ s?.text }}</p>
            <button class="btn main" (click)="api.call('retry')">{{ s?.trouble === 'tab' ? 'Use this tab' : 'Try again now' }}</button>@if (s?.trouble !== 'tab') { <p class="soft">{{ s!.retryIn > 0 ? 'Trying again by itself in ' + s!.retryIn + ' seconds.' : 'Trying again.' }}</p> }
            @if (s?.trouble === 'refused' || s?.trouble === 'unreachable') { <p class="soft"><a href="https://api.upstox.com/v3/historical-candle/intraday/NSE_INDEX%7CNifty%2050/minutes/15" target="_blank" rel="noopener">Test Upstox on this device</a>. If a page of numbers opens, your network is fine and only this site is being refused.</p> }</div> }
          @else { <p class="soft" role="status">{{ s?.text || 'Starting' }}…</p><div class="skel" aria-hidden="true"><i class="sk"></i><i class="sk"></i><i class="sk"></i><i class="sk"></i><i class="sk big"></i><i class="sk half"></i><i class="sk half"></i></div> }
        } @else {
          @if (s.phase === 'ready' && s.done < s.total * 0.96 && api.page() !== 'learn' && (s.done < 225 || api.page() === 'stocks')) { <div class="prog" role="progressbar" aria-label="Loading stocks" [attr.aria-valuenow]="s.done" aria-valuemin="0" [attr.aria-valuemax]="s.total"><span>Loading {{ s.done }} of {{ s.total }} stocks. {{ s.done < 225 ? 'F&O stocks come first and take about 2 minutes.' : 'Stocks outside F&O fill in over the next hour, busiest first.' }}</span><i><b [style.width.%]="(100 * s.done) / s.total"></b></i></div> }
          @if (api.page() === 'market' && !api.learnt()) { <div class="panel new"><p><b>New here? Learn this app in 10 minutes.</b><br /><span lang="gu">નવા છો? 10 મિનિટમાં આ એપ શીખો.</span></p><a class="btn main" href="#/learn">Learn, <span lang="gu">શીખો</span></a><button class="icon" aria-label="Hide this" (click)="skip()"><app-ico n="close" [s]="18" /></button></div> }
          @switch (api.page()) { @case ('market') { <app-market /> } @case ('signals') { <app-signals /> } @case ('stocks') { <app-stocks /> } @case ('stock') { <app-stock /> } @case ('options') { <app-options /> } @case ('strategy') { <app-strategy /> } @case ('charts') { <app-charts /> } @case ('sectors') { <app-sectors /> } @case ('oi') { <app-oi /> } @case ('learn') { <app-learn /> } @case ('trades') { <app-trades /> } @case ('practice') { <app-practice /> } @case ('alerts') { <app-alerts /> } @case ('costs') { <app-costs /> } @case ('proof') { <app-proof /> } @case ('settings') { <app-settings-page /> } }
        }
      </main>
      <footer>Prices come from NSE through Upstox. For your own study, not investment advice. This site cannot place orders.</footer>
    </div>
    @if (s?.phase === 'ready') { <aside class="side" aria-label="Watchlist"><app-watch /></aside> }
    <nav class="phone" aria-label="Main">
      @if (more()) { <button class="veil" aria-label="Close the menu" (click)="more.set(false)"></button><div class="sheet">@for (t of tabs.slice(4); track t.id) { <a [href]="'#/' + t.id" [attr.aria-current]="here() === t.id ? 'page' : null" (click)="more.set(false)"><app-ico [n]="t.id" [s]="24" />{{ t.name }}</a> }<button (click)="api.flip(); more.set(false)"><app-ico [n]="api.theme() === 'dark' ? 'sun' : 'moon'" [s]="24" />{{ api.theme() === 'dark' ? 'Light' : 'Dark' }} theme</button></div> }
      @for (t of tabs.slice(0, 4); track t.id) { <a [href]="'#/' + t.id" [attr.aria-current]="here() === t.id ? 'page' : null" (click)="more.set(false)"><app-ico [n]="t.id" [s]="22" />{{ t.name }}</a> }<button [attr.aria-expanded]="more()" [class.cur]="tabs.slice(4).some(isHere)" (click)="more.set(!more())"><app-ico n="more" [s]="22" />More</button>
    </nav>
    <div class="toasts" aria-live="assertive">@for (t of api.toasts(); track t.id) { <div><a [href]="t.symbol ? '#/stock/' + enc(t.symbol) : '#/signals'" (click)="api.drop(t.id)"><b>{{ t.title }}</b><span>{{ t.text }}</span></a><button class="icon" aria-label="Close" (click)="api.drop(t.id)"><app-ico n="close" [s]="18" /></button></div> }</div>`,
  styles: `
    :host { display: grid; grid-template-columns: 216px minmax(0, 1fr) 306px; min-height: 100dvh; align-items: start; } .skip { position: absolute; left: 8px; top: -60px; z-index: 90; background: var(--ink); color: var(--bg); padding: 10px 16px; border-radius: var(--c); } .skip:focus { top: 8px; }
    .rail { position: sticky; top: 0; height: 100dvh; overflow-y: auto; background: var(--rail); color: var(--rail-ink); padding: 16px 12px; display: grid; gap: 14px; align-content: start; scrollbar-width: none; border-right: 1px solid var(--line); } .logo { display: flex; align-items: center; gap: 10px; color: #fff; text-decoration: none; font-size: 1.22rem; font-weight: 750; font-stretch: 118%; padding: 2px 8px 6px; white-space: nowrap; }
    .rail nav { display: grid; gap: 14px; } .rail h2 { font-size: .88rem; font-weight: 500; font-stretch: 100%; color: inherit; opacity: .75; padding: 0 10px 4px; } .rail nav a { display: flex; align-items: center; gap: 12px; min-height: 38px; padding: 4px 10px; border-radius: var(--c); text-decoration: none; white-space: nowrap; transition: background .15s; } .rail nav a:hover { background: rgb(255 255 255 / .07); color: #fff; } .rail [aria-current] { background: rgb(255 255 255 / .1); color: #fff; font-weight: 600; box-shadow: inset 3px 0 0 #ffc24b; } .rail nav b { margin-left: auto; background: #ffc24b; color: #12264a; border-radius: 99px; padding: 0 8px; font-size: .84rem; font-weight: 700; }
    .body { min-width: 0; } header { position: sticky; top: 0; z-index: 40; display: flex; align-items: center; gap: 14px; padding: 10px 22px; background: color-mix(in srgb, var(--bg) 92%, transparent); backdrop-filter: blur(10px); border-bottom: 1px solid var(--line); } .mark { display: none; } app-find { flex: 0 1 300px; } header > .icon { margin-left: auto; }
    .tick { display: flex; gap: 18px; overflow-x: auto; scrollbar-width: none; white-space: nowrap; align-items: center; } .tick a { text-decoration: none; color: var(--soft); } .tick b { color: var(--ink); font-weight: 650; border-radius: 4px; padding: 0 3px; } .state { color: var(--soft); } .state i { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: var(--soft); margin-right: 8px; } .state i.on { background: var(--long); }
    main { padding: 18px 22px 8px; display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); max-width: 1560px; margin: 0 auto; outline: 0; } footer { color: var(--soft); font-size: .9rem; padding: 14px 22px 30px; max-width: 1560px; margin: 0 auto; } .wait { padding: 14vh 0; text-align: center; max-width: 54ch; margin: 0 auto; display: grid; gap: 14px; justify-items: center; }
    .skel { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; } .sk { height: 92px; } .sk.big { grid-column: 1 / -1; height: 340px; } .sk.half { grid-column: span 2; height: 240px; } .prog { font-size: .92rem; color: var(--soft); display: grid; gap: 6px; } .prog i { height: 4px; border-radius: 2px; background: var(--line); overflow: hidden; } .prog b { display: block; height: 100%; background: var(--brand); transition: width .5s; }
    .side { position: sticky; top: 0; height: 100dvh; overflow-y: auto; border-left: 1px solid var(--line); padding: 20px 10px; background: var(--panel); } .phone { display: none; }
    .toasts { position: fixed; right: 18px; bottom: 18px; z-index: 80; display: grid; gap: 10px; width: min(370px, calc(100vw - 28px)); } .toasts div { background: var(--raise); border: 1px solid var(--line); border-radius: var(--r); display: flex; align-items: start; box-shadow: var(--shade), inset 4px 0 0 var(--brand); overflow: hidden; } .toasts a { flex: 1; padding: 11px 4px 12px 18px; text-decoration: none; display: grid; } .toasts span { color: var(--soft); }
    @media (max-width: 1500px) { :host { grid-template-columns: 216px minmax(0, 1fr); } .side { display: none; } }
    @media (max-width: 1120px) { :host { grid-template-columns: 64px minmax(0, 1fr); } .rail { padding-inline: 8px; } .rail span, .rail h2 { display: none; } .rail nav a { justify-content: center; padding: 4px; position: relative; } .rail nav b { position: absolute; top: 0; right: 0; padding: 0 5px; } }
    header > .theme { margin-left: 0; } .new { display: flex; align-items: center; gap: 12px 16px; flex-wrap: wrap; border-color: var(--brand); } .new p { flex: 1 1 240px; }
    @media (max-width: 760px) {
      .theme { display: none; } .new .btn { flex: 1; }
      :host { display: block; } .rail { display: none; } header { flex-wrap: wrap; gap: 6px 10px; padding: 8px 12px; } .mark { display: block; font-weight: 750; font-stretch: 116%; font-size: 1.12rem; text-decoration: none; white-space: nowrap; } app-find { flex: 1; min-width: 0; } header > .icon { margin: 0; } .tick { order: 5; flex: 1 0 100%; font-size: .92rem; } main { padding: 12px 12px 8px; gap: 12px; } footer { padding: 14px 12px 100px; } .toasts { right: 14px; bottom: 84px; } .skel { grid-template-columns: 1fr 1fr; }
      .phone { display: grid; grid-template-columns: repeat(5, 1fr); position: fixed; inset: auto 0 0; z-index: 70; background: var(--panel); border-top: 1px solid var(--line); padding-bottom: env(safe-area-inset-bottom); } .phone > a, .phone > button:not(.veil) { background: none; border: 0; color: var(--soft); text-decoration: none; min-height: 58px; padding: 7px 2px; display: grid; justify-items: center; align-content: center; gap: 2px; font-size: .84rem; position: relative; } .phone > [aria-current], .phone > .cur, .phone > [aria-expanded='true'] { color: var(--ink) !important; font-weight: 650; } .phone > [aria-current]::before, .phone > .cur::before { content: ''; position: absolute; top: -1px; width: 34px; height: 3px; border-radius: 0 0 3px 3px; background: var(--brand); }
      .veil { position: fixed; inset: 0; background: rgb(0 0 0 / .5); border: 0; } .sheet { position: absolute; left: 0; right: 0; bottom: 100%; background: var(--panel); border-top: 1px solid var(--line); border-radius: 18px 18px 0 0; padding: 16px 12px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; } .sheet a, .sheet button { border: 0; padding: 4px; color: inherit; display: grid; justify-items: center; align-content: center; gap: 6px; min-height: 76px; border-radius: var(--r); text-decoration: none; background: var(--raise); font-size: .92rem; text-align: center; } .sheet [aria-current] { box-shadow: inset 0 0 0 2px var(--brand); } }`,
})
export class App {
  api = inject(Api); groups = GROUPS; tabs = GROUPS.flatMap((g) => g.tabs); more = signal(false); isHere = (t: { id: Page }) => t.id === this.here(); enc = encodeURIComponent; p = price; sg = signed; private find = viewChild(Find);
  here = computed(() => (this.api.page() === 'stock' ? 'stocks' : this.api.page())); strip = computed(() => (this.api.snap()?.indices ?? []).filter((i) => ['NIFTY', 'BANKNIFTY', 'VIX'].includes(i.symbol)));
  count = computed(() => { const s = this.api.snap(); return s ? s.setups.filter((x) => (x.state === 'Ready' || x.state === 'Running') && s.kinds[x.kind].verdict !== 'loses').length : 0; });
  state = computed(() => { const s = this.api.snap(); if (!s) return 'Starting'; const at = clock(s.now); return s.open ? `Open, ${at}` : `${s.why ? s.why + ', c' : 'C'}losed. Opens ${day(s.next, true)}, ${clock(s.next)}`; });
  skip() { keep('learnt', 'true'); this.api.learnt.set(true); }
  key(e: KeyboardEvent) { const t = e.target as HTMLElement, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName); if ((e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); this.find()?.focus(); } else if (e.key === 'Escape') this.more.set(false); }
}

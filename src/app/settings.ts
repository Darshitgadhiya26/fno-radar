import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Api, Settings, rupees } from './api';

type Num = { [K in keyof Settings]-?: Settings[K] extends number ? K : never }[keyof Settings];
const FIELDS: { k: Num; n: string; u: string; step: number }[] = [
  { k: 'capital', n: 'Trading capital', u: '₹', step: 1000 }, { k: 'riskPct', n: 'Risk on one trade', u: '% of capital', step: 0.1 }, { k: 'dailyLossPct', n: 'Stop for the day after losing', u: '% of capital', step: 0.1 }, { k: 'maxTradesPerDay', n: 'Most trades in a day', u: '', step: 1 },
  { k: 'brokerage', n: 'Your broker’s charge per order', u: '₹', step: 1 }, { k: 'costPct', n: 'Cost used when testing signals', u: '% of value', step: 0.01 }, { k: 'testDays', n: 'Days in “Test in my browser”', u: 'days', step: 30 }, { k: 'testStocks', n: 'Stocks in that test', u: '', step: 10 },
];

@Component({
  selector: 'app-settings-page', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = api.snap(); @if (v(); as v) {
      <h2>Settings</h2>
      <section class="panel">
        <h3>{{ v.hasToken ? (s?.ticks ? 'Tick-by-tick prices are on' : 'Your Upstox token is saved') : 'Tick-by-tick prices, optional' }}</h3>
        <p>Live prices already work without any login. They refresh every few seconds for the stock you are looking at and every few minutes for the rest. A free Upstox Analytics Token makes every price move with each trade and fills the option chain at once.</p>
        @if (!v.hasToken) { <ol><li>Open an Upstox account, or log in at <a href="https://account.upstox.com/developer/apps" target="_blank" rel="noopener">account.upstox.com/developer/apps</a>.</li><li>Go to the Analytics tab and choose Generate Token. It is free, read-only and lasts one year.</li><li>Paste it here.</li></ol> }
        <div class="f"><input type="password" autocomplete="off" aria-label="Upstox Analytics Token" [placeholder]="v.hasToken ? 'Saved. Paste a new one to replace it' : 'Analytics Token'" (input)="token = $any($event.target).value" /><button class="btn main" (click)="save()">Save</button>@if (v.hasToken) { <button class="link" (click)="save(true)">Remove token</button> }</div>
        <p class="soft sm">The token stays in this browser and goes only to Upstox. An Analytics Token cannot place orders, and neither can this site.</p>
      </section>
      <section class="panel">
        <h3>Your trading rules</h3><p class="soft">With these rules one trade risks {{ rs(v.capital * v.riskPct / 100) }} and the day ends at a loss of {{ rs(v.capital * v.dailyLossPct / 100) }}.</p>
        <div class="grid">@for (f of fields; track f.k) { <label><span>{{ f.n }}</span><span class="i"><input type="number" inputmode="decimal" [step]="f.step" [value]="v[f.k]" (input)="set(f.k, $any($event.target).valueAsNumber)" />{{ f.u }}</span></label> }</div>
        <label class="c"><input type="checkbox" [checked]="v.signalAlerts" (change)="set('signalAlerts', $any($event.target).checked)" /> Tell me about new signals, except types that lost in testing</label>
        <label class="c"><input type="checkbox" [checked]="v.sound" (change)="set('sound', $any($event.target).checked)" /> Play a sound with alerts</label>
        <label class="c"><input type="checkbox" [checked]="v.voice" (change)="set('voice', $any($event.target).checked); $any($event.target).checked && api.say('Voice alerts are on.')" /> Speak alerts aloud</label>
        <p><button class="btn main" (click)="save()">Save</button></p>
      </section>
      @if (msg()) { <p [class]="bad() ? 'warn' : 'up'" role="status">{{ msg() }}</p> }
    }`,
  styles: `:host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; max-width: 860px; } section { display: grid; gap: 10px; } ol { margin: 0; padding-left: 22px; } .f { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; } .f input { flex: 1 1 240px; } .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 26px; } label { display: grid; gap: 3px; } .i { display: flex; gap: 8px; align-items: center; color: var(--soft); } .i input { width: 130px; color: var(--ink); } .c { display: flex; gap: 10px; align-items: center; } @media (max-width: 760px) { .grid { grid-template-columns: 1fr; } }`,
})
export class SettingsPage {
  api = inject(Api); rs = rupees; fields = FIELDS; v = signal<Settings | null>(null); msg = signal(''); bad = signal(false); token = '';
  constructor() { void this.load(); }
  private async load() { this.v.set(await this.api.call<Settings>('settings')); }
  set(k: keyof Settings, x: unknown) { this.v.update((v) => v && { ...v, [k]: x }); }
  async save(forget = false) { try { await this.api.call('saveSettings', { ...this.v(), token: this.token, forget }); this.token = ''; this.bad.set(false); this.msg.set(forget ? 'Token removed.' : 'Saved.'); await this.load(); } catch (e) { this.bad.set(true); this.msg.set(Api.error(e)); } }
}

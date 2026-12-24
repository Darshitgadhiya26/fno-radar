import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { KINDS, Kind, NAMES } from '../engine/signals';
import { Api, ProofView, day, signed } from './api';
import { VERDICT } from './parts';
import { HOW } from './signals';

@Component({
  selector: 'app-proof', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (v(); as v) {
      <div class="lead"><h2>{{ title() }}</h2>
        <p>Every signal type was replayed on real 5-minute NSE candles of {{ v.stocks }} heavily traded F&amp;O stocks, {{ dy(v.from) }} {{ v.from.slice(0, 4) }} to {{ dy(v.to) }} {{ v.to.slice(0, 4) }}. Costs and slippage are taken off. The bars show the last {{ v.lastDays }} trading days{{ v.own ? '.' : ', which played no part in choosing the rules, with one exception: Morning leader was picked from four versions after seeing them, so its result is a little flattering.' }}</p></div>
      <section class="panel">
        <div class="row hd"><span>Signal type</span><span class="n">Won</span><span class="n">Average</span><span class="scale" aria-hidden="true">@for (t of ticks; track t) { <i [style.left.%]="x(t)">{{ t === 0 ? 'break even' : sg(t, 1) + 'R' }}</i> }</span></div>
        @for (k of kinds; track k) { @let q = v.kinds[k];
          <div class="row"><span><b>{{ names[k] }}</b> <span class="verdict" [class]="q.verdict">{{ verdict[q.verdict] }}</span><small>{{ how[k] }}</small></span>
            <span class="n">{{ q.last[1].toFixed(0) }}%<small>of {{ q.last[0].toLocaleString('en-IN') }}</small></span><span class="n" [class.up]="q.last[2] > 0" [class.dn]="q.last[2] < 0"><b>{{ sg(q.last[2], 2) }}R</b></span>
            <span class="scale" role="img" [attr.aria-label]="'Likely between ' + q.low + ' and ' + q.high + ' R'"><i class="zero" [style.left.%]="x(0)"></i><i class="rng" [style.left.%]="x(q.low)" [style.width.%]="x(q.high) - x(q.low)"></i><i class="dot" [class.up]="q.last[2] > 0" [class.dn]="q.last[2] <= 0" [style.left.%]="x(q.last[2])"></i></span></div> }
        <p class="soft sm">R is the amount risked on a trade. The dot is the average result, the bar is where the true average probably lies. Only a bar that sits fully to the right of break even would count as proof.</p>
      </section>
      <section class="panel">
        <h3>Month by month</h3><p class="soft sm">Average result per signal, in R. Green made money after costs, red lost.</p>
        <div class="wrap"><table><thead><tr><th></th>@for (m of months(); track m) { <th>{{ m }}</th> }</tr></thead><tbody>@for (k of kinds; track k) { <tr><th>{{ names[k] }}</th>@for (m of v.kinds[k].months; track $index) { <td [style.background]="shade(m)">{{ m === 0 ? '0' : (m > 0 ? '+' : '−') + '.' + pad(m) }}</td> }</tr> }</tbody></table></div>
      </section>
      <div class="two">
        <section class="panel">
          <h3>Your own live record</h3>
          @if (some()) { <p class="soft">Every signal this browser has seen finish, over {{ v.liveDays }} day{{ v.liveDays === 1 ? '' : 's' }}. Nothing is left out.</p>
            <table class="live"><tbody>@for (k of kinds; track k) { @let l = v.kinds[k].live; @if (l[0]) { <tr><th>{{ names[k] }}</th><td>{{ l[0] }} signal{{ l[0] === 1 ? '' : 's' }}</td><td>won {{ l[1].toFixed(0) }}%</td><td [class.up]="l[2] > 0" [class.dn]="l[2] < 0"><b>{{ sg(l[2], 2) }}R</b></td></tr> } }</tbody></table> <p class="soft sm">Fewer than about 300 signals of one type is mostly luck, good or bad.</p> }
          @else { <p>Signals are recorded here as they finish, winners and losers alike. Keep the site open on trading days to build your own proof.</p> }
        </section>
        <section class="panel">
          <h3>Check it yourself</h3>
          <p>{{ v.own ? 'You are looking at a test run in this browser on ' + dy(v.ranAt) + '.' : 'Repeat the test in this browser with freshly downloaded prices. It takes a few minutes, and the scanner keeps running.' }}</p>
          @if (v.testing) { <p role="status"><b>{{ v.testing }}</b></p> } @else { <p class="b"><button class="btn main" (click)="run()">Test in my browser</button> @if (v.own) { <button class="link" (click)="builtIn()">Show the built-in test</button> }</p> }
          @if (v.error) { <p class="warn">{{ v.error }}</p> }
        </section>
        <section class="panel wide"><h3>Why no site can be 100% accurate</h3><p>Prices move on news and orders that nobody has seen yet. A right guess half the time still loses, because each round trip costs about 0.12% in charges and slippage. SEBI found that 87.7% of individual F&amp;O traders lost money in FY26. Anyone who promises sure profit is selling something.</p></section>
      </div>
    } @else { <p class="soft">Loading…</p> }`,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; } .lead p { max-width: 78ch; margin-top: 6px; } .row { display: grid; grid-template-columns: minmax(0, 1.25fr) 74px 84px minmax(0, 1fr); gap: 16px; align-items: center; padding: 10px 0; border-top: 1px solid var(--line); } .hd { border: 0; padding: 0 0 6px; color: var(--soft); font-size: .92rem; } .verdict { margin-left: 8px; } small { display: block; color: var(--soft); font-size: .88rem; line-height: 1.3; } .n { text-align: right; }
    .scale { position: relative; height: 26px; } .hd .scale { height: 20px; } .hd i { position: absolute; transform: translateX(-50%); font-style: normal; white-space: nowrap; font-size: .84rem; } .zero { position: absolute; top: -12px; bottom: -12px; width: 2px; margin-left: -1px; background: var(--ink); } .rng { position: absolute; top: 9px; height: 8px; background: var(--soft); opacity: .45; } .dot { position: absolute; top: 5px; width: 16px; height: 16px; margin-left: -8px; border-radius: 50%; background: currentColor; border: 3px solid var(--panel); }
    .wrap { overflow-x: auto; margin-top: 6px; } table { border-collapse: collapse; width: 100%; } .wrap th { font-weight: 400; color: var(--soft); font-size: .84rem; padding: 4px 6px; white-space: nowrap; } tbody th { text-align: left; color: var(--ink) !important; font-size: .95rem !important; } .wrap td { text-align: center; padding: 5px 4px; font-size: .88rem; border: 1px solid var(--panel); min-width: 40px; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; align-items: start; } .two section { display: grid; gap: 8px; } .wide { grid-column: 1 / -1; } .wide p { max-width: 82ch; } .live td, .live th { padding: 5px 8px 5px 0; border-top: 1px solid var(--line); text-align: right; font-weight: inherit; } .live th { text-align: left; font-weight: 600; } .b { display: flex; gap: 16px; align-items: center; }
    @media (max-width: 860px) { .two { grid-template-columns: 1fr; } .row { grid-template-columns: 1fr 58px 66px; gap: 6px 10px; } .row .scale { grid-column: 1 / -1; margin-inline: 8px; } .zero { top: -2px; bottom: -2px; } .hd .scale { display: block; } }`,
})
export class Proof {
  private api = inject(Api); kinds = KINDS; names = NAMES; how = HOW; verdict = VERDICT; sg = signed; dy = day; v = signal<ProofView | null>(null); ticks = [-0.4, -0.2, 0]; pad = (m: number) => String(Math.min(99, Math.abs(m))).padStart(2, '0');
  private lo = computed(() => Math.min(-0.45, ...KINDS.map((k) => this.v()!.kinds[k].low)) - 0.02); private hi = computed(() => Math.max(0.15, ...KINDS.map((k) => this.v()!.kinds[k].high)) + 0.02); x = (r: number) => ((r - this.lo()) / (this.hi() - this.lo())) * 100;
  some = computed(() => KINDS.some((k: Kind) => this.v()!.kinds[k].live[0] > 0));
  title = computed(() => { const v = this.v()!, ok = KINDS.filter((k) => v.kinds[k].verdict === 'works'), near = KINDS.filter((k) => v.kinds[k].verdict === 'unproven').length; return ok.length ? `${ok.map((k) => NAMES[k]).join(' and ')} made money in testing` : near ? `No signal type is proven yet. ${['', 'One is', 'Two are', 'Three are', 'Four are', 'Five are', 'Six are'][near]} close to break even` : 'Every signal type lost money after costs'; });
  months = computed(() => { const v = this.v()!, [y, m] = v.firstMonth.split('-').map(Number); return v.kinds.trend.months.map((_, i) => new Date(y, m - 1 + i, 1).toLocaleDateString('en-IN', { month: 'short', ...(i === 0 || (m - 1 + i) % 12 === 0 ? { year: '2-digit' } : {}) })); });
  shade = (m: number) => `color-mix(in srgb, var(${m > 0 ? '--long' : '--short'}) ${Math.min(55, 6 + Math.abs(m) * 1.3)}%, transparent)`;
  constructor() { void this.load(); const t = setInterval(() => this.load(), 2000); inject(DestroyRef).onDestroy(() => clearInterval(t)); }
  private async load() { try { this.v.set(await this.api.call<ProofView>('proof')); } catch { /* next time */ } }
  async run() { await this.api.call('testHere'); await this.load(); } async builtIn() { await this.api.call('useBuiltIn'); await this.load(); }
}

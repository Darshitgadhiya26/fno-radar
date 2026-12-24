import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { KINDS, Kind, NAMES } from '../engine/signals';
import { Api, day, signed } from './api';
import { SignalCard, VERDICT } from './parts';

export const HOW: Record<Kind, string> = {
  leaders: 'At 10:15, buy the five F&O stocks that rose most from their open on heavy volume and sell the five that fell most. Hold to 15:15.',
  opening: 'Before 11:00, price closes outside its first 15 minutes’ range on a day with at least 1.5 times the usual volume.',
  level: 'Price closes beyond yesterday’s high or low with extra volume behind it.',
  trend: 'Averages, VWAP, momentum, volume and the Nifty start to point the same way.',
  pullback: 'On a one-sided day, price comes back to VWAP and holds there.',
  snapback: 'Price has run far from VWAP and the first candle turns back.',
};

@Component({
  selector: 'app-signals', imports: [SignalCard], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = api.snap()!;
    <div class="head">
      <div><h2>{{ live().length }} signal{{ live().length === 1 ? '' : 's' }} running</h2><p class="soft">{{ s.session ? dy(s.session, true) : '' }}. {{ s.done }} of {{ s.total }} stocks scanned. R is your risk: +1R means you made what you risked.</p></div>
      <div class="seg"><button [attr.aria-pressed]="market() === 'all'" (click)="market.set('all')">All stocks</button><button [attr.aria-pressed]="market() === 'fno'" (click)="market.set('fno')">F&amp;O</button><button [attr.aria-pressed]="market() === 'cash'" (click)="market.set('cash')">Intraday shares only</button></div>
    </div>
    <div class="kinds" role="group" aria-label="Signal types">
      @for (k of kinds; track k) { @let v = s.kinds[k];
        <button [attr.aria-pressed]="on().has(k)" (click)="flip(k)"><span><b>{{ names[k] }}</b> {{ count(k) }}</span><span class="verdict" [class]="v.verdict">{{ verdict[v.verdict] }}</span><small>{{ how[k] }}</small><small>Won {{ v.win.toFixed(0) }}% of {{ v.n.toLocaleString('en-IN') }}. Average {{ sg(v.avg, 2) }}R after costs.</small></button> }
    </div>
    @if (losing()) { <p class="warn">You switched on a type that lost money in testing. It is here to study, not to follow.</p> }
    @if (live().length) { <div class="grid">@for (x of live().slice(0, more()); track x.id) { <app-signal [s]="x" /> }</div> @if (live().length > more()) { <button class="btn" (click)="more.set(more() + 24)">Show more</button> } }
    @else { <p class="panel soft">{{ s.open ? 'Nothing running in the types you picked. Opening breakouts start at 9:30 and morning leaders at 10:15.' : 'Signals appear while the market is open.' }}</p> }
    @if (done().length) {
      <h3>Finished: {{ wins() }} of {{ done().length }} made money, {{ sg(sum(), 1) }}R in total</h3>
      <div class="grid">@for (x of done().slice(0, more()); track x.id) { <app-signal [s]="x" /> }</div>
    }`,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; } .head { display: flex; justify-content: space-between; gap: 8px 24px; flex-wrap: wrap; align-items: end; }
    .kinds { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; } .kinds button { text-align: left; background: none; border: 1px solid var(--line); border-radius: var(--r); padding: 10px 14px; display: grid; grid-template-columns: 1fr auto; gap: 3px 10px; align-content: start; } .kinds [aria-pressed='true'] { background: var(--panel); border-color: var(--brand); box-shadow: 0 0 0 1px var(--brand); } small { grid-column: 1 / -1; font-size: .88rem; line-height: 1.35; color: var(--soft); }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 10px; } .btn { justify-self: start; }
    @media (max-width: 1000px) { .kinds { grid-template-columns: 1fr 1fr; } } @media (max-width: 760px) { .kinds { grid-template-columns: 1fr; gap: 6px; } .kinds [aria-pressed='false'] small { display: none; } .grid { grid-template-columns: 1fr; } }`,
})
export class Signals {
  api = inject(Api); kinds = KINDS; names = NAMES; verdict = VERDICT; how = HOW; sg = signed; dy = day; more = signal(24); market = signal<'all' | 'fno' | 'cash'>('all');
  on = signal(new Set<Kind>(KINDS.filter((k) => this.api.snap()!.kinds[k].verdict !== 'loses')));
  private base = computed(() => this.api.snap()!.setups.filter((x) => !x.isIndex || this.market() !== 'cash').filter((x) => this.market() === 'all' || (this.market() === 'fno' ? x.fno : !x.fno)));
  private shown = computed(() => this.base().filter((x) => this.on().has(x.kind)));
  live = computed(() => this.shown().filter((x) => x.state === 'Ready' || x.state === 'Running')); done = computed(() => this.shown().filter((x) => x.state !== 'Ready' && x.state !== 'Running'));
  wins = computed(() => this.done().filter((x) => x.nowR > 0).length); sum = computed(() => this.done().reduce((a, x) => a + x.nowR, 0)); losing = computed(() => [...this.on()].some((k) => this.api.snap()!.kinds[k].verdict === 'loses'));
  count(k: Kind) { return this.base().filter((x) => x.kind === k).length || ''; }
  flip(k: Kind) { this.on.update((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; }); }
}

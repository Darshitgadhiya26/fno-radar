import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Api, OiView, clock, signed } from './api';

const TYPES = [
  { k: 'lb', name: 'Buyers adding', term: 'Long build-up', say: 'Price up, positions up. New money is betting on a rise.', up: true, add: true }, { k: 'sc', name: 'Sellers leaving', term: 'Short covering', say: 'Price up, positions down. Sellers are buying back.', up: true, add: false },
  { k: 'sb', name: 'Sellers adding', term: 'Short build-up', say: 'Price down, positions up. New money is betting on a fall.', up: false, add: true }, { k: 'lu', name: 'Buyers leaving', term: 'Long unwinding', say: 'Price down, positions down. Buyers are getting out.', up: false, add: false },
];

@Component({
  selector: 'app-oi', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let v = view();
    <div class="head"><div><h2>{{ title() }}</h2><p class="soft">Open positions in the futures of the 50 busiest F&amp;O stocks, compared with yesterday’s close.@if (v?.at; as t) { Checked at {{ c(t) }}. }</p></div><button class="btn main" [disabled]="v?.busy" (click)="scan()">{{ v?.busy ? 'Reading ' + v!.done + ' of ' + v!.total : v?.rows?.length ? 'Check again' : 'Check positions now' }}</button></div>
    @if (v?.busy) { <div class="pb" role="progressbar" [attr.aria-valuenow]="v!.done" aria-valuemin="0" [attr.aria-valuemax]="v!.total" aria-label="Reading positions"><i [style.width.%]="(100 * v!.done) / v!.total"></i></div> }
    @if (v?.rows?.length) {
      <div class="cols">@for (t of groups(); track t.k) { <section class="panel"><h3><span [class.up]="t.up" [class.dn]="!t.up">{{ t.name }}</span> <span class="soft">{{ t.rows.length }}</span></h3><p class="soft sm">{{ t.term }}. {{ t.say }}</p>
        <ul><li class="th"><span>Stock</span><span>Positions</span><span>Price</span></li>@for (r of t.rows.slice(0, 14); track r.symbol) { <li><a [href]="'#/stock/' + enc(r.symbol)"><b>{{ r.symbol }}</b><span>{{ sg(r.oi, 1) }}%</span><span [class.up]="r.chg > 0" [class.dn]="r.chg < 0">{{ sg(r.chg, 1) }}%</span><i [class.up]="t.up" [class.dn]="!t.up" [class.out]="!t.add" [style.width.%]="(100 * abs(r.oi)) / wide()"></i></a></li> } @empty { <li class="empty">None right now.</li> }</ul></section> }</div>
      <p class="soft sm">The bar shows how far open positions moved since yesterday. Changes under 1% are left out. In the week before expiry, this month and next month are counted together, because traders move from one to the other. During the day positions usually sit a little above yesterday’s close, since intraday traders add to them, so look at who moved most.</p>
    } @else if (!v?.busy) { <section class="panel"><h3>See who is behind today’s moves</h3><p>A price rise with new positions tells a different story from a rise caused by sellers giving up. This check uses 100 to 200 price requests, so it runs only when you ask.</p></section> }`,
  styles: `:host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; } .head { display: flex; justify-content: space-between; align-items: end; gap: 12px 24px; flex-wrap: wrap; } .cols { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; align-items: start; } section { display: grid; gap: 8px; } ul { list-style: none; margin: 0; padding: 0; } li a { display: grid; grid-template-columns: minmax(0, 1fr) 58px 54px; gap: 4px 8px; align-items: center; padding: 7px 0; text-decoration: none; border-top: 1px solid var(--line); text-align: right; } .th { display: grid; grid-template-columns: minmax(0, 1fr) 62px 54px; gap: 8px; text-align: right; color: var(--soft); font-size: .88rem; padding-bottom: 4px; } .th :first-child { text-align: left; } li a:hover { background: var(--raise); } li b { text-align: left; overflow: hidden; text-overflow: ellipsis; font-weight: 650; } li i { grid-column: 1 / -1; height: 6px; background: currentColor; border-radius: 3px; } li .out { background: none; border: 1.5px solid currentColor; } h3 { display: flex; gap: 8px; } .pb { height: 5px; background: var(--line); border-radius: 3px; overflow: hidden; } .pb i { display: block; height: 100%; background: var(--brand); transition: width .3s; } @media (max-width: 1300px) { .cols { grid-template-columns: 1fr 1fr; } } @media (max-width: 760px) { .cols { grid-template-columns: minmax(0, 1fr); } li a { padding: 10px 0; } }`,
})
export class OiPage {
  api = inject(Api); c = clock; sg = signed; abs = Math.abs; enc = encodeURIComponent; view = signal<OiView | null>(null);
  groups = computed(() => TYPES.map((t) => ({ ...t, rows: (this.view()?.rows ?? []).filter((r) => r.chg !== 0 && r.chg > 0 === t.up && Math.abs(r.oi) >= 1 && r.oi > 0 === t.add).sort((a, b) => Math.abs(b.oi) - Math.abs(a.oi)) }))); wide = computed(() => Math.max(5, ...(this.view()?.rows ?? []).map((r) => Math.abs(r.oi))));
  title = computed(() => { const g = this.groups(), n = this.view()?.rows.length ?? 0; if (!n) return 'Who is adding, who is leaving?'; const [a, , b] = g; return a.rows.length > b.rows.length * 1.3 ? `Buyers are adding in ${a.rows.length} of ${n} stocks` : b.rows.length > a.rows.length * 1.3 ? `Sellers are adding in ${b.rows.length} of ${n} stocks` : 'Buyers and sellers are evenly matched'; });
  constructor() { const f = async () => { try { this.view.set(await this.api.call<OiView>('oiView')); } catch { /* next time */ } }; void f(); const t = setInterval(f, 700); inject(DestroyRef).onDestroy(() => clearInterval(t)); }
  async scan() { await this.api.call('scanOi'); }
}

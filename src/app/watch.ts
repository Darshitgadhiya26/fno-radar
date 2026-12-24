import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Api, price, signed } from './api';
import { Flash, Spark } from './parts';

/** Always beside the page on wide screens: the watchlist with live prices. */
@Component({
  selector: 'app-watch', imports: [Spark, Flash], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = api.snap()!;
    <h2>{{ s.watch.length ? 'Watchlist' : 'Busiest stocks' }}</h2>
    @for (r of rows(); track r.symbol) {
      <a [href]="'#/stock/' + enc(r.symbol)" [attr.aria-current]="api.page() === 'stock' && api.symbol() === r.symbol ? 'true' : null"><span class="n"><b>{{ r.symbol }}</b>@if (live().has(r.symbol)) { <i title="Signal running"></i> }<small>{{ r.vol.toFixed(1) }}× volume</small></span><app-spark [class.up]="r.chg >= 0" [class.dn]="r.chg < 0" [v]="s.sparks[r.symbol]" [prev]="r.ltp / (1 + r.chg / 100)" /><span class="p"><b [flash]="r.ltp">{{ p(r.ltp) }}</b><small [class.up]="r.chg > 0" [class.dn]="r.chg < 0">{{ sg(r.chg) }}%</small></span></a>
    }
    @if (!s.watch.length) { <p class="soft sm">Tap the star on any stock to build your own list here.</p> }`,
  styles: `:host { display: grid; align-content: start; gap: 2px; } h2 { font-size: 1.05rem; padding: 0 10px 8px; } a { display: grid; grid-template-columns: minmax(0, 1fr) 56px 86px; gap: 10px; align-items: center; padding: 7px 10px; text-decoration: none; border-radius: var(--c); } a:hover, a[aria-current] { background: var(--raise); } b { font-weight: 650; } small { display: block; font-size: .84rem; color: var(--soft); line-height: 1.2; } small.up { color: var(--long); } small.dn { color: var(--short); } .n { white-space: nowrap; min-width: 0; } .n b { display: inline-block; vertical-align: bottom; max-width: calc(100% - 16px); overflow: hidden; text-overflow: ellipsis; } .p { text-align: right; } .p b { border-radius: 4px; padding: 0 3px; margin-right: -3px; } i { display: inline-block; width: 7px; height: 7px; background: var(--brand); rotate: 45deg; margin-left: 7px; } p { padding: 10px; }`,
})
export class Watch {
  api = inject(Api); p = price; sg = signed; enc = encodeURIComponent;
  rows = computed(() => { const s = this.api.snap()!, m = this.api.rows(); return Object.keys(s.sparks).flatMap((k) => { const r = m.get(k); return r ? [r] : []; }); });
  live = computed(() => { const s = this.api.snap()!; return new Set(s.setups.filter((x) => (x.state === 'Ready' || x.state === 'Running') && s.kinds[x.kind].verdict !== 'loses').map((x) => x.symbol)); });
}

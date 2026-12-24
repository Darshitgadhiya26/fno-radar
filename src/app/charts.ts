import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { Api, StockView, keep, price, recall, signed } from './api';
import { Chart, Study } from './chart';
import { Find } from './find';
import { Flash } from './parts';

@Component({
  selector: 'app-charts', imports: [Chart, Find, Flash], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="head"><div><h2>Watch {{ n() }} charts at once</h2><p class="soft">Tap a name to change the stock. Your layout is remembered.</p></div>
      <div class="row"><div class="seg" role="group" aria-label="Charts">@for (k of [2, 4, 6]; track k) { <button [attr.aria-pressed]="n() === k" (click)="size(k)">{{ k }}</button> }</div><div class="seg" role="group" aria-label="Candle length">@for (f of frames; track f[0]) { <button [attr.aria-pressed]="frame() === f[0]" (click)="frame.set(f[0])">{{ f[1] }}</button> }</div></div></div>
    <div class="grid">@for (x of list().slice(0, n()); track $index; let i = $index) {
      <section class="panel">@if (edit() === i) { <app-find hint="Change to" (pick)="set(i, $event)" /> } @else { <div class="bar"><button class="link" (click)="edit.set(i)">{{ x }}</button>@if (row(x); as r) { <b [flash]="r.ltp">{{ p(r.ltp) }}</b><span class="chg" [class.up]="r.chg > 0" [class.dn]="r.chg < 0">{{ sg(r.chg) }}%</span> }<a [href]="'#/stock/' + enc(x)">Open</a></div> }
        <div class="c">@if (views()[x + frame()]; as v) { <app-chart [bars]="v.bars" [view]="x + v.frame" [levels]="lv(v)" [studies]="none" [last]="api.snap()!.open ? row(x)?.ltp ?? null : null" /> } @else { <div class="sk" style="height: 100%"></div> }</div></section> }</div>`,
  styles: `:host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; } .head, .row { display: flex; justify-content: space-between; gap: 10px 20px; flex-wrap: wrap; align-items: end; } .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 12px; } section { padding: 10px 12px !important; display: grid; gap: 6px; min-width: 0; } .bar { display: flex; gap: 12px; align-items: center; min-height: 40px; } .bar .link { font-size: 1.1rem; font-weight: 700; color: var(--ink); text-decoration-style: dotted; } .bar a { margin-left: auto; color: var(--accent); } .bar b { border-radius: 4px; padding: 0 4px; } .c { height: 290px; min-width: 0; }`,
})
export class Charts {
  api = inject(Api); p = price; sg = signed; enc = encodeURIComponent; none: ReadonlySet<Study> = new Set(); frames = [['1', '1 min'], ['5', '5 min'], ['15', '15 min']] as const; n = signal<number>(recall('chartsN', 4)); frame = signal<string>('5'); edit = signal(-1); views = signal<Record<string, StockView>>({});
  list = signal<string[]>(recall('charts', ['NIFTY', 'BANKNIFTY', ...this.api.snap()!.rows.filter((r) => r.fno).sort((a, b) => b.turn - a.turn).slice(0, 4).map((r) => r.symbol)])); private shown = computed(() => this.list().slice(0, this.n()));
  row = (s: string) => this.api.rows().get(s); lv = (v: StockView) => [{ price: v.levels.prevHigh, title: '', color: '--soft' as const }, { price: v.levels.prevLow, title: '', color: '--soft' as const }];
  constructor() {
    let live = true; inject(DestroyRef).onDestroy(() => (live = false));
    // One chart after another, slowly, so six charts do not use up the request limit
    effect((stop) => { const a = this.shown(), f = this.frame(); let on = true; stop(() => (on = false)); untracked(async () => { for (let i = 0; live && on; i++) { const s = a[i % a.length], first = i < a.length; if (!document.hidden) try { const v = await this.api.call<StockView>('stock', s, f); if (on) this.views.update((x) => ({ ...x, [s + f]: v })); } catch { /* next round */ } await new Promise((r) => setTimeout(r, first ? 0 : this.api.snap()!.open ? 8000 : 60000)); } }); });
  }
  size(k: number) { this.n.set(k); keep('chartsN', String(k)); } set(i: number, s: string) { this.list.update((l) => { const a = [...l]; while (a.length <= i) a.push('NIFTY'); a[i] = s; return a; }); keep('charts', JSON.stringify(this.list())); this.edit.set(-1); }
}

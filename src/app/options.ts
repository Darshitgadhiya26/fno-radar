import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Api, Chain, OptionsView, Straddle, big, day, price, rupees, signed } from './api';
import { Find } from './find';

@Component({
  selector: 'app-options', imports: [Find], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = api.snap()!;
    <div class="head"><div><h2>{{ api.symbol() }} options</h2>@if (o(); as o) { <p class="soft">Price {{ p(row()?.ltp ?? o.spot) }}, lot of {{ o.lot.toLocaleString('en-IN') }}</p> }</div>
      <div class="pick"><div class="seg">@for (x of quick; track x) { <button [attr.aria-pressed]="api.symbol() === x" (click)="api.go('options', x)">{{ x }}</button> }</div><app-find hint="Any F&O stock" [fnoOnly]="true" (pick)="api.go('options', $event)" /></div></div>
    @if (error()) { <p class="warn">{{ error() }}</p> }
    @if (none()) { <p class="panel soft">{{ api.symbol() }} has no options. Pick a stock from the F&amp;O list above.</p> }
    @else if (o(); as o) {
      <div class="row"><div class="seg"><button [attr.aria-pressed]="tab() === 'chain'" (click)="tab.set('chain')">Chain</button><button [attr.aria-pressed]="tab() === 'straddle'" (click)="tab.set('straddle')">Straddle chart</button></div><div class="seg" role="group" aria-label="Expiry">@for (e of o.expiries; track e) { <button [attr.aria-pressed]="o.expiry === e" (click)="expiry.set(e)">{{ dy(e) }}</button> }</div><a class="btn" href="#/strategy">Build a strategy</a></div>
      @if (tab() === 'chain') { <section class="panel sum">
        @if (full()) {
          <div><h3>{{ o.pcr > 1.2 ? 'More puts than calls are open' : o.pcr < 0.8 ? 'More calls than puts are open' : 'Calls and puts are balanced' }}</h3><p>Put/call ratio {{ o.pcr }}. The biggest call position is at {{ o.callWall }} and the biggest put position at {{ o.putWall }}. Many traders treat these as resistance and support.</p></div>
          <div><h3>Options price in a ±{{ o.movePct.toFixed(1) }}% move by {{ dy(o.expiry) }}</h3><p>The last month’s pace would give about ±{{ o.usualPct.toFixed(1) }}%. {{ o.movePct > o.usualPct * 1.15 ? 'Options are expensive, so buyers need a bigger move than usual.' : o.movePct < o.usualPct * 0.85 ? 'Options are cheap against recent moves.' : 'That is a normal price.' }}</p></div>
          <div><h3>Max pain is {{ o.pain }}</h3><p>If it closed there on expiry, option buyers would lose the most. It is a weak guide until the last day or two.</p></div>
        } @else { <p class="soft">Loading contracts, {{ o.loaded }} of {{ o.want }}</p> }
      </section> }
      @if (tab() === 'straddle') {
        <section class="panel strad">@if (strad(); as v) { @if (v.pts.length > 1) {
          <h3>{{ says() }}</h3><p class="soft sm">Buying both the {{ v.strike }} call and put for {{ dy(v.expiry) }} costs {{ rs(v.pts.at(-1)!.v * v.lot) }} a lot. When the line falls, sellers of options are winning. When it rises, the market is moving faster than expected.</p>
          <div class="plot"><svg viewBox="0 0 800 300" preserveAspectRatio="none" role="img" [attr.aria-label]="says()"><path class="avg" [attr.d]="lines().avg" /><path class="ln" [attr.d]="lines().v" /></svg><span class="t">{{ p(lines().hi) }}</span><span class="b">{{ p(lines().lo) }}</span></div><div class="axis"><span>9:15</span><span>12:20</span><span>15:30</span></div><p class="key"><i class="k1"></i> Call plus put price <i class="k2"></i> Day average (VWAP)</p>
        } @else { <p class="empty">The straddle chart starts after the first trades of the day.</p> } } @else { <div class="sk" style="height: 320px"></div> }</section>
      } @else { <div class="panel wrap"><table>
        <thead><tr><th class="w">IV</th><th class="w">Delta</th><th>Call positions</th><th class="w">Change</th><th>Call</th><th class="k">Strike</th><th>Put</th><th class="w">Change</th><th class="l">Put positions</th><th class="w">Delta</th><th class="w">IV</th></tr></thead>
        <tbody>@for (r of o.rows; track r.strike) { <tr [class.atm]="r.strike === o.atm">
          <td class="w">{{ r.call?.iv ? r.call!.iv.toFixed(0) : '' }}</td><td class="w">{{ r.call ? sg(r.call.delta) : '' }}</td><td class="oi"><i class="c" [style.width.%]="w(r.call?.oi)"></i><span>{{ r.call ? b(r.call.oi) : '…' }}</span></td><td class="w" [class.up]="(r.call?.chg ?? 0) > 0" [class.dn]="(r.call?.chg ?? 0) < 0">{{ r.call ? b(r.call.chg) : '' }}</td><td class="px" [class.itm]="r.strike < o.spot">{{ r.call ? p(r.call.ltp) : '' }}</td>
          <td class="k">{{ r.strike }}</td><td class="px" [class.itm]="r.strike > o.spot">{{ r.put ? p(r.put.ltp) : '' }}</td><td class="w" [class.up]="(r.put?.chg ?? 0) > 0" [class.dn]="(r.put?.chg ?? 0) < 0">{{ r.put ? b(r.put.chg) : '' }}</td><td class="oi l"><i class="p" [style.width.%]="w(r.put?.oi)"></i><span>{{ r.put ? b(r.put.oi) : '…' }}</span></td><td class="w">{{ r.put ? sg(r.put.delta) : '' }}</td><td class="w">{{ r.put?.iv ? r.put!.iv.toFixed(0) : '' }}</td>
        </tr> }</tbody></table></div> }
      @if (tab() === 'chain' && atm(); as a) { <p class="soft sm">One lot of the {{ a.strike }} call costs {{ rs(a.call!.ltp * o.lot) }} and loses about {{ rs(-a.call!.theta * o.lot) }} a day to time alone. Positions are open interest in shares. {{ s.token ? 'Prices refresh every few seconds.' : 'Without a token, contracts refresh about once a minute.' }}</p> }
    } @else if (!error()) { <p class="panel soft">Loading the option chain…</p> }`,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; } .head { display: flex; justify-content: space-between; gap: 10px 30px; flex-wrap: wrap; align-items: end; } .pick { display: flex; gap: 8px 20px; align-items: center; flex-wrap: wrap; } app-find { width: 210px; }
    .row { display: flex; gap: 10px 14px; flex-wrap: wrap; align-items: center; } .row .btn { margin-left: auto; } @media (max-width: 760px) { .row .btn { margin-left: 0; } } .strad { display: grid; gap: 10px; } .plot { position: relative; height: 300px; } .plot svg { width: 100%; height: 100%; display: block; } .ln, .avg { fill: none; stroke: var(--amber); stroke-width: 2.4; vector-effect: non-scaling-stroke; stroke-linejoin: round; } .avg { stroke: var(--accent); stroke-width: 1.6; stroke-dasharray: 5 4; } .plot span { position: absolute; right: 0; background: var(--raise); border-radius: 5px; padding: 0 7px; font-size: .88rem; } .t { top: 0; } .b { bottom: 0; } .axis { display: flex; justify-content: space-between; } .axis, .key { color: var(--soft); font-size: .88rem; } .key i { display: inline-block; width: 18px; height: 3px; vertical-align: middle; margin-right: 4px; } .k1 { background: var(--amber); } .k2 { background: var(--accent); margin-left: 14px; } .sum { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px 28px; } .wrap { padding: 0; overflow-x: auto; } table { width: 100%; border-collapse: collapse; } th { font-weight: 400; color: var(--soft); font-size: .92rem; padding: 9px 10px; text-align: right; } td { text-align: right; padding: 5px 10px; border-top: 1px solid var(--line); white-space: nowrap; } th.k, td.k { text-align: center; } td.k { font-weight: 700; background: var(--wash); } th.l, td.l { text-align: left; } th.l ~ th, td.l ~ td, .k + th, .k + td { text-align: left; } td.l ~ td, .k ~ td { text-align: left; }
    .px { font-weight: 600; } .itm { background: color-mix(in srgb, var(--amber-bg) 60%, transparent); } .atm td { border-block: 2px solid var(--ink); } .oi { position: relative; min-width: 120px; } .oi i { position: absolute; top: 4px; bottom: 4px; right: 0; background: var(--short-bg); } .oi.l i { right: auto; left: 0; background: var(--long-bg); } .oi span { position: relative; }
    @media (max-width: 860px) { .w { display: none; } .sum { grid-template-columns: 1fr; } td, th { padding-inline: 7px; } .oi { min-width: 74px; } .pick, app-find { width: 100%; } }`,
})
export class Options {
  api = inject(Api); p = price; dy = day; rs = rupees; sg = signed; b = big; quick = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY'];
  private exp = computed(() => this.o()?.expiry);
  tab = signal<'chain' | 'straddle'>('chain'); strad = signal<Straddle | null>(null);
  says = computed(() => { const a = this.strad()!.pts, v = a.at(-1)!.v, f = a[0].v, c = (v / f - 1) * 100; return `Straddle at ${price(v)}, ${Math.abs(c) < 1 ? 'about where it opened' : `${c > 0 ? 'up' : 'down'} ${Math.abs(c).toFixed(0)}% since the open`}`; });
  lines = computed(() => { const a = this.strad()!.pts, all = a.flatMap((q) => [q.v, q.avg]), hi = Math.max(...all), lo = Math.min(...all), d0 = Math.floor(a[0].t / 86400) * 86400 + 33300, x = (t: number) => ((t - d0) / 22500) * 800, y = (v: number) => 292 - ((v - lo) / (hi - lo || 1)) * 284, path = (k: 'v' | 'avg') => a.map((q, i) => `${i ? 'L' : 'M'}${x(q.t).toFixed(1)} ${y(q[k]).toFixed(1)}`).join(''); return { hi, lo, v: path('v'), avg: path('avg') }; });
  o = signal<Chain | null>(null); none = signal(false); error = signal(''); expiry = signal(''); row = computed(() => this.api.rows().get(this.api.symbol()));
  private top = computed(() => Math.max(1, ...(this.o()?.rows ?? []).flatMap((r) => [r.call?.oi ?? 0, r.put?.oi ?? 0]))); w = (v = 0) => (v / this.top()) * 100;
  full = computed(() => { const o = this.o(); return !!o && o.loaded >= o.want * 0.8 && o.atm > 0; }); atm = computed(() => { const o = this.o(), r = o?.rows.find((x) => x.strike === o.atm); return r?.call?.ltp ? r : null; });
  constructor() {
    effect((stop) => { const e = this.exp(), sym = this.api.symbol(); if (this.tab() !== 'straddle' || !e) return; let live = true, timer = 0; const run = async () => { if (!live) return; if (!document.hidden) try { const v = await this.api.call<Straddle>('straddle', sym, e); if (live) this.strad.set(v); } catch (x) { if (live) this.error.set(Api.error(x)); } if (live) timer = window.setTimeout(run, this.api.snap()!.open ? 20000 : 120000); }; untracked(() => { if (this.strad()?.expiry !== e || this.strad()?.symbol !== sym) this.strad.set(null); }); timer = window.setTimeout(run); stop(() => { live = false; clearTimeout(timer); }); });
    effect(() => { this.api.symbol(); untracked(() => { this.o.set(null); this.none.set(false); this.expiry.set(''); }); });
    effect((stop) => {
      const sym = this.api.symbol(), exp = this.expiry(); let live = true, timer = 0;
      const run = async () => { if (!live) return; let part = false; if (!document.hidden) try { const v = await this.api.call<OptionsView>('options', sym, exp || undefined); if (!live) return; this.error.set(''); if (v.empty) { this.none.set(true); return; } this.o.set(v); part = v.loaded < v.want; } catch (e) { if (live) this.error.set(Api.error(e)); } if (live) timer = window.setTimeout(run, part ? 700 : this.api.snap()!.open ? 5000 : 60000); };
      timer = window.setTimeout(run); stop(() => { live = false; clearTimeout(timer); });
    });
  }
}

import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Api, MarketView, Row, day, price, signed } from './api';
import { Flash, Ico, SignalCard, Spark } from './parts';
import { Swarm } from './swarm';

const LISTS = [['up', 'Rising'], ['down', 'Falling'], ['vol', 'Volume'], ['high', 'At high'], ['low', 'At low']] as const;

@Component({
  selector: 'app-market', imports: [Flash, Ico, Spark, Swarm, SignalCard], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = api.snap()!;
    <section class="brief panel">
      <div><h2>{{ headline() }}</h2><p>{{ lines().join(' ') }}</p><button class="btn" (click)="listen()"><app-ico n="speak" [s]="18" /> {{ talking() ? 'Stop' : 'Listen' }}</button></div>
      @if (range(); as r) { <div class="rng" role="img" [attr.aria-label]="'Nifty expected range ' + p(r.lo) + ' to ' + p(r.hi) + ', now ' + p(r.now)">
        <h3>Nifty’s normal range today</h3><div class="bar"><i class="band"></i><i class="mid"></i><i class="now" [style.left.%]="r.at"></i></div><div class="ends"><span>{{ p0(r.lo) }}</span><span>{{ p0(r.prev) }}<small>yesterday</small></span><span>{{ p0(r.hi) }}</span></div><p class="soft sm">{{ r.text }}</p></div> }
    </section>
    <section class="tiles" aria-label="Indices">
      @for (i of s.indices; track i.symbol) { <a [href]="'#/stock/' + enc(i.symbol)"><span>{{ i.name }}</span><b [flash]="i.ltp">{{ p(i.ltp) }}</b><i class="chg" [class.up]="i.chg > 0" [class.dn]="i.chg < 0">{{ sg(i.chg) }}%</i><app-spark [class.up]="i.chg >= 0" [class.dn]="i.chg < 0" [v]="i.spark" [prev]="i.ltp / (1 + i.chg / 100)" /></a> }
      @for (k of 'xxxxxx'.slice(s.indices.length); track $index) { <div class="sk"></div> }
    </section>
    <section class="panel swarm">
      <div class="head"><h3>Every {{ fno() ? 'F&O' : 'other busy' }} stock, right now</h3><div class="seg"><button [attr.aria-pressed]="fno()" (click)="fno.set(true)">F&amp;O</button><button [attr.aria-pressed]="!fno()" (click)="fno.set(false)">Others</button></div></div>
      <app-swarm [rows]="pool()" [sector]="sector()" />
      @if (s.open && !s.ticks && s.age) { <p class="soft sm">Most of these prices are under {{ s.age }} minute{{ s.age === 1 ? '' : 's' }} old. Open a stock for its live price, or <a href="#/settings">switch on tick-by-tick prices</a>.</p> }
    </section>
    <div class="cols">
      <section class="panel">
        <h3>Movers</h3>
        <div class="seg">@for (l of lists; track l[0]) { <button [attr.aria-pressed]="list() === l[0]" (click)="list.set(l[0])">{{ l[1] }}</button> }</div>
        <table><tbody>@for (r of movers(); track r.symbol) { <tr (click)="api.go('stock', r.symbol)"><td><a [href]="'#/stock/' + enc(r.symbol)">{{ r.symbol }}</a></td><td>{{ p(r.ltp) }}</td><td><span class="chg" [class.up]="r.chg > 0" [class.dn]="r.chg < 0">{{ sg(r.chg) }}%</span></td><td class="soft" title="Volume compared with the usual at this time">{{ r.vol.toFixed(1) }}×</td></tr> } @empty { <tr><td class="empty">No stock fits right now.</td></tr> }</tbody></table>
      </section>
      <section class="panel">
        <h3>{{ tide().title }}</h3><p class="soft sm">Share of F&amp;O stocks above yesterday’s close, through the day.</p>
        @if (tide().n > 1) { <svg class="tide" viewBox="0 0 100 60" preserveAspectRatio="none" role="img" [attr.aria-label]="tide().title"><rect [attr.width]="tide().w" height="60" class="bad" /><path [attr.d]="tide().area" class="good" /><line x1="0" x2="100" y1="30" y2="30" /><path [attr.d]="tide().line" class="edge" /></svg><div class="axis"><span>9:15</span><span>Half</span><span>15:30</span></div> }
        <h3 class="gap">Sectors</h3>
        <ul>@for (g of sectors(); track g.name) { <li><button [attr.aria-pressed]="sector() === g.name" (click)="pick(g.name)"><span>{{ g.name }}</span><span class="b2"><i [class.neg]="g.avg < 0" [style.width.%]="(50 * abs(g.avg)) / wide()" [style.left.%]="g.avg < 0 ? 50 - (50 * abs(g.avg)) / wide() : 50"></i></span><b [class.up]="g.avg > 0" [class.dn]="g.avg < 0">{{ sg(g.avg) }}%</b><span class="soft">{{ g.up }}/{{ g.n }} up</span></button></li> }</ul><p><a class="link" href="#/sectors">See where money is moving</a></p>
      </section>
      <section class="sig">
        <div class="head"><h3>Signals running now</h3><a class="link" href="#/signals">All signals</a></div>
        @for (x of best(); track x.id) { <app-signal [s]="x" /> } @empty { <p class="panel soft">{{ s.open ? 'None of the better signal types is running. Morning leaders are picked at 10:15, opening breakouts from 9:30.' : 'Signals appear while the market is open.' }}</p> }
      </section>
    </div>`,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
    .brief { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(260px, 1fr); gap: 20px 40px; align-items: center; padding: 20px 22px; } .brief > div { display: grid; gap: 10px; justify-items: start; } .brief p { max-width: 72ch; } .rng { width: 100%; justify-items: stretch !important; } .bar { position: relative; height: 30px; } .band { position: absolute; inset: 10px 12.5%; background: var(--line); border-radius: 5px; } .bar::before { content: ''; position: absolute; inset: 14px 0; background: var(--line); opacity: .6; } .mid { position: absolute; left: 50%; top: 5px; bottom: 5px; width: 2px; margin-left: -1px; background: var(--soft); } .now { position: absolute; top: 4px; width: 22px; height: 22px; margin-left: -11px; border-radius: 50%; background: var(--brand); border: 5px solid var(--panel); box-shadow: 0 0 0 2px var(--brand); transition: left .6s; } .ends { display: grid; grid-template-columns: 1fr 1fr 1fr; padding: 0 6%; font-weight: 600; } .ends :nth-child(2) { text-align: center; } .ends :last-child { text-align: right; } small { display: block; color: var(--soft); font-weight: 400; font-size: .84rem; line-height: 1; }
    .tiles { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; } .tiles a { background: var(--panel); border: 1px solid var(--line); border-radius: var(--r); padding: 11px 14px 13px; text-decoration: none; display: grid; grid-template-columns: 1fr auto; gap: 2px 6px; align-items: baseline; } .tiles .sk { min-height: 104px; } .tide { background: var(--raise); } .cols .seg button { padding-inline: 10px; } .tiles a:hover { border-color: var(--accent); } .tiles a > span { color: var(--soft); font-size: .92rem; } .tiles b { font-size: 1.24rem; font-weight: 650; grid-row: 2; grid-column: 1 / -1; justify-self: start; border-radius: 4px; padding: 0 3px; margin-left: -3px; } .tiles i { font-style: normal; font-size: .9rem; padding: 0 6px; } .tiles app-spark { grid-column: 1 / -1; margin-top: 6px; }
    .head { display: flex; justify-content: space-between; align-items: center; gap: 6px 20px; flex-wrap: wrap; } .swarm { display: grid; gap: 6px; } .cols { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; align-items: start; } .cols .panel { display: grid; gap: 8px; } .sig { display: grid; gap: 10px; } .gap { margin-top: 8px; }
    td { padding: 6px 0 6px 8px; text-align: right; border-top: 1px solid var(--line); } tr:first-child td { border: 0; } td:first-child { text-align: left; padding-left: 0; } td a { font-weight: 650; text-decoration: none; } tr { cursor: pointer; } tr:hover td { background: var(--raise); }
    .tide { width: 100%; height: 120px; display: block; border-radius: 6px; } .tide .bad { fill: var(--short-bg); } .tide .good { fill: var(--long-bg); } .tide line { stroke: var(--soft); stroke-dasharray: 3 4; vector-effect: non-scaling-stroke; opacity: .7; } .tide .edge { fill: none; stroke: var(--ink); stroke-width: 2; vector-effect: non-scaling-stroke; } .axis { display: flex; justify-content: space-between; color: var(--soft); font-size: .84rem; }
    ul { list-style: none; padding: 0; margin: 0; } li button { width: 100%; background: none; border: 0; border-radius: 6px; min-height: 34px; padding: 3px 6px; display: grid; grid-template-columns: 74px 1fr 58px 62px; gap: 8px; text-align: left; align-items: center; } li button > b, li button > :last-child { text-align: right; white-space: nowrap; } li button:hover, li [aria-pressed='true'] { background: var(--raise); } .b2 { position: relative; height: 10px; } .b2::after { content: ''; position: absolute; left: 50%; top: -4px; bottom: -4px; width: 1px; background: var(--soft); } .b2 i { position: absolute; top: 0; bottom: 0; background: var(--long); border-radius: 0 3px 3px 0; } .b2 i.neg { background: var(--short); border-radius: 3px 0 0 3px; }
    @media (max-width: 1300px) { .cols { grid-template-columns: 1fr 1fr; } .sig { grid-column: 1 / -1; grid-template-columns: 1fr 1fr; } .sig .head { grid-column: 1 / -1; } .tiles { grid-template-columns: repeat(3, 1fr); } } @media (max-width: 760px) { .brief { grid-template-columns: minmax(0, 1fr); padding: 16px 14px; } .cols, .sig { grid-template-columns: minmax(0, 1fr); } .tiles { grid-template-columns: 1fr 1fr; gap: 8px; } .tiles a { padding: 9px 11px 11px; } .tiles b { font-size: 1.12rem; } li button { min-height: 42px; } td { padding-block: 9px; } }`,
})
export class Market {
  api = inject(Api); p = price; p0 = (v: number) => Math.round(v).toLocaleString('en-IN'); sg = signed; abs = Math.abs; enc = encodeURIComponent; lists = LISTS; talking = signal(false); private view = signal<MarketView | null>(null);
  fno = signal(true); sector = signal<string | null>(null); list = signal<(typeof LISTS)[number][0]>('up');
  private stocks = computed(() => this.api.snap()!.rows.filter((r) => r.fno)); private nifty = computed(() => this.api.snap()!.indices.find((r) => r.symbol === 'NIFTY')!);
  pool = computed(() => (this.fno() ? this.stocks() : this.api.snap()!.rows.filter((r) => !r.fno).sort((x, y) => y.turn - x.turn).slice(0, 260)));
  headline = computed(() => { const a = this.stocks(), up = a.filter((r) => r.chg > 0).length, dn = a.filter((r) => r.chg < 0).length, n = a.length; return !n ? 'Loading prices' : up === dn ? `An even day: ${up} rising, ${dn} falling` : `${Math.max(up, dn)} of ${n} F&O stocks ${this.api.snap()!.open ? 'are ' + (up > dn ? 'rising' : 'falling') : 'closed ' + (up > dn ? 'higher' : 'lower')}`; });
  range = computed(() => { const s = this.api.snap()!, n = this.nifty(), v = s.indices.find((r) => r.symbol === 'VIX'); if (!n || !v?.ltp) return null; const prev = n.ltp / (1 + n.chg / 100), one = v.ltp / Math.sqrt(252), lo = prev * (1 - one / 100), hi = prev * (1 + one / 100), k = n.chg / one; return { lo, hi, prev, now: n.ltp, at: Math.min(98, Math.max(2, 50 + k * 37.5)), text: `India VIX at ${v.ltp.toFixed(1)} means about ±${one.toFixed(2)}% on two days out of three. ${Math.abs(k) > 1 ? 'Today is outside that.' : `Nifty has moved ${Math.round(Math.abs(k) * 100)}% of it.`}` }; });
  /** The day in plain sentences, written from the live numbers. */
  lines = computed(() => {
    const s = this.api.snap()!, n = this.nifty(), g = this.sectors(), out: string[] = []; if (!n) return out; const is = s.open ? 'is' : 'closed';
    out.push(`Nifty ${is} ${n.chg === 0 ? 'unchanged' : (n.chg > 0 ? 'up ' : 'down ') + Math.abs(n.chg).toFixed(2) + '%'} at ${price(n.ltp)}${n.tag.includes('pdl') ? ', below yesterday’s low' : n.tag.includes('pdh') ? ', above yesterday’s high' : ', inside yesterday’s range'}.`);
    if (g.length > 2) out.push(`${g[0].name} ${s.open ? 'leads' : 'led'} (${signed(g[0].avg)}%) and ${g.at(-1)!.name} ${s.open ? 'lags' : 'lagged'} (${signed(g.at(-1)!.avg)}%).`);
    const big = this.stocks().filter((r) => r.turn >= 50 || !s.open).sort((a, b) => Math.abs(b.chg) - Math.abs(a.chg))[0]; if (big) out.push(`${big.symbol} moved most, ${signed(big.chg, 1)}% on ${big.vol.toFixed(1)} times its usual volume.`);
    if (s.expiry) out.push(s.expiry === s.now.slice(0, 10) ? 'Nifty options expire today, so prices can swing hard in the last hour.' : `Nifty options next expire on ${day(s.expiry, true)}.`); return out;
  });
  tide = computed(() => { const b = this.view()?.breadth, pc = (b?.up ?? []).map((u, i) => (100 * u) / Math.max(1, u + b!.down[i])), n = pc.length, at = (i: number) => `${((i / 74) * 100).toFixed(1)} ${(60 - pc[i] * 0.6).toFixed(1)}`, line = pc.map((_, i) => (i ? 'L' : 'M') + at(i)).join(' '), now = pc.at(-1) ?? 0, was = pc[Math.max(0, n - 7)] ?? 0, d = now - was; return { n, line, w: Math.max(0, ((n - 1) / 74) * 100), area: n ? `${line} L${(((n - 1) / 74) * 100).toFixed(1)} 60 L0 60Z` : '', title: !n ? 'Market breadth' : `${Math.round(now)}% of stocks are up${Math.abs(d) < 4 ? ', steady' : d > 0 ? ', improving' : ', weakening'}` }; });
  movers = computed(() => { const a = this.api.snap()!.rows.filter((r) => r.turn >= 5), k = this.list(), by = (f: (r: Row) => number) => [...a].sort((x, y) => f(y) - f(x)).slice(0, 10); return k === 'up' ? by((r) => r.chg) : k === 'down' ? by((r) => -r.chg) : k === 'vol' ? by((r) => r.vol) : a.filter((r) => r.tag.includes(k)).sort((x, y) => y.vol - x.vol).slice(0, 10); });
  sectors = computed(() => { const m = new Map<string, Row[]>(); for (const r of this.stocks()) m.set(r.sector, [...(m.get(r.sector) ?? []), r]); return [...m].map(([name, a]) => ({ name, n: a.length, up: a.filter((r) => r.chg > 0).length, avg: a.reduce((s, r) => s + r.chg, 0) / a.length })).sort((a, b) => b.avg - a.avg); });
  wide = computed(() => Math.max(0.5, ...this.sectors().map((s) => Math.abs(s.avg))));
  best = computed(() => { const s = this.api.snap()!; return s.setups.filter((x) => s.kinds[x.kind].verdict !== 'loses' && (x.state === 'Ready' || x.state === 'Running')).slice(0, 4); });
  constructor() { const f = async () => { try { this.view.set(await this.api.call<MarketView>('market')); } catch { /* next time */ } }; void f(); const t = setInterval(f, 10000); inject(DestroyRef).onDestroy(() => { clearInterval(t); if (this.talking()) speechSynthesis.cancel(); }); }
  pick(n: string) { this.fno.set(true); this.sector.update((s) => (s === n ? null : n)); }
  listen() { if (this.talking()) { speechSynthesis.cancel(); this.talking.set(false); return; } if (this.api.say(this.headline() + '. ' + this.lines().join(' '))) { this.talking.set(true); const t = setInterval(() => { if (!speechSynthesis.speaking) { this.talking.set(false); clearInterval(t); } }, 500); } }
}

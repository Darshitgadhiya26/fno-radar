import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Api, Row, crore, keep, price, recall, signed } from './api';
import { Flash, Ico } from './parts';

type Key = 'symbol' | 'ltp' | 'chg' | 'vol' | 'turn' | 'gap' | 'rng' | 'score' | 'rsi' | 'vw';
type Field = 'chg' | 'vol' | 'gap' | 'rng' | 'score' | 'rsi' | 'adx' | 'vw' | 'd5' | 'used' | 'turn' | 'ltp';
interface Rule { f: Field; above: boolean; v: number }
interface Screen { name: string; rules: Rule[]; own?: boolean }
const FIELDS: [Field, string, string][] = [['chg', 'Change today', '%'], ['vol', 'Volume against usual', '×'], ['gap', 'Opening gap', '%'], ['rng', 'Place in day range, 0 low to 100 high', ''], ['vw', 'Distance from VWAP', '%'], ['rsi', 'RSI', ''], ['adx', 'Trend strength (ADX)', ''], ['score', 'Trend score, −100 to 100', ''], ['d5', 'Change over a week', '%'], ['used', 'Usual day range used', '%'], ['turn', 'Money traded', '₹ Cr'], ['ltp', 'Price', '₹']];
const R = (f: Field, above: boolean, v: number): Rule => ({ f, above, v });
const READY: Screen[] = [
  { name: 'Strong all day', rules: [R('chg', true, 1), R('rng', true, 80), R('vw', true, 0.2), R('vol', true, 1.2)] }, { name: 'Weak all day', rules: [R('chg', false, -1), R('rng', false, 20), R('vw', false, -0.2), R('vol', true, 1.2)] },
  { name: 'Volume surge', rules: [R('vol', true, 2.5), R('turn', true, 10)] }, { name: 'Gap up holding', rules: [R('gap', true, 0.7), R('vw', true, 0), R('chg', true, 0.7)] }, { name: 'Gap down holding', rules: [R('gap', false, -0.7), R('vw', false, 0), R('chg', false, -0.7)] },
  { name: 'Oversold', rules: [R('rsi', false, 28), R('turn', true, 5)] }, { name: 'Quiet, room to move', rules: [R('used', false, 45), R('turn', true, 20)] },
];
const FILTERS = [['all', 'All'], ['watch', 'Watchlist'], ['fno', 'F&O'], ['cash', 'Not in F&O']] as const;

@Component({
  selector: 'app-stocks', imports: [Flash, Ico], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = api.snap()!;
    <div class="head"><div><h2>{{ screen() ? view().length + ' stocks match' : s.listed.toLocaleString('en-IN') + ' intraday stocks' }}</h2><p class="soft">{{ s.extra.length ? 'All of them with live quotes. ' + s.done + ' busy ones are also scanned for signals.' : s.done + ' busy stocks are scanned every few minutes. Search opens any of the others with a live price.' }}</p></div>
      <div class="seg">@for (f of filters; track f[0]) { <button [attr.aria-pressed]="only() === f[0]" (click)="only.set(f[0]); more.set(60)">{{ f[1] }}</button> }</div></div>
    <div class="chips" role="group" aria-label="Screens">@for (x of all(); track x.name) { <button [attr.aria-pressed]="screen()?.name === x.name && !editing()" (click)="use(x)">{{ x.name }}</button> }<button [attr.aria-pressed]="editing()" (click)="edit()"><app-ico n="plus" [s]="16" /> Build your own</button></div>
    @if (editing()) {
      <section class="panel make"><h3>Show stocks where all of these are true</h3>
        @for (r of rules(); track $index; let i = $index) { <div class="rule"><select [attr.aria-label]="'Condition ' + (i + 1)" (change)="set(i, { f: $any($event.target).value })">@for (f of fields; track f[0]) { <option [value]="f[0]" [selected]="f[0] === r.f">{{ f[1] }}</option> }</select><select aria-label="Above or below" (change)="set(i, { above: $any($event.target).value === '1' })"><option value="1" [selected]="r.above">is above</option><option value="0" [selected]="!r.above">is below</option></select><span class="num"><input type="number" step="any" inputmode="decimal" aria-label="Value" [value]="r.v" (input)="set(i, { v: $any($event.target).valueAsNumber })" />{{ unit(r.f) }}</span><button class="icon" [attr.aria-label]="'Remove condition ' + (i + 1)" (click)="cut(i)"><app-ico n="trash" [s]="18" /></button></div> }
        <div class="acts"><button class="btn" (click)="rules.set([...rules(), { f: 'vol', above: true, v: 1.5 }])"><app-ico n="plus" [s]="18" /> Add condition</button><input #n aria-label="Name for this screen" placeholder="Name it to save" maxlength="28" /><button class="btn main" [disabled]="!rules().length" (click)="save(n)">Save screen</button>@if (screen()?.own) { <button class="link" (click)="remove()">Delete this screen</button> }</div></section>
    } @else if (screen(); as x) { <p class="soft">{{ say(x) }}. <button class="link" (click)="edit()">Change</button></p> }
    <div class="panel wrap"><table>
      <thead><tr>@for (c of cols; track c.k) { <th [class]="c.c" [attr.aria-sort]="sort() === c.k ? (down() ? 'descending' : 'ascending') : null"><button (click)="by(c.k)" [title]="c.tip">{{ c.n }}{{ sort() === c.k ? (down() ? ' ↓' : ' ↑') : '' }}</button></th> }<th><span class="vh">Watchlist</span></th></tr></thead>
      <tbody>@for (r of view().slice(0, more()); track r.symbol) {
        <tr (click)="api.go('stock', r.symbol)">
          <td class="n"><a [href]="'#/stock/' + enc(r.symbol)">{{ r.symbol }}</a><small>{{ r.name }}</small></td><td><b class="px" [flash]="r.ltp">{{ p(r.ltp) }}</b></td><td><span class="chg" [class.up]="r.chg > 0" [class.dn]="r.chg < 0">{{ sg(r.chg) }}%</span></td><td>{{ r.full ? r.vol.toFixed(1) + '×' : '' }}</td>
          <td class="w">{{ cr(r.turn) }}</td><td class="w">{{ r.full ? sg(r.gap) + '%' : '' }}</td><td class="w">@if (r.full) { <span class="rng" [title]="'At ' + r.rng.toFixed(0) + '% of today’s range'"><i [style.left.%]="clamp(r.rng)"></i></span> }</td><td class="w x">{{ r.full ? r.rsi : '' }}</td><td class="w x">{{ r.full ? sg(r.vw) + '%' : '' }}</td><td class="w" [class.up]="r.score > 20" [class.dn]="r.score < -20">{{ r.full ? sg(r.score, 0) : '' }}</td>
          <td><button class="icon" [class.on]="starred().has(r.symbol)" [attr.aria-pressed]="starred().has(r.symbol)" [attr.aria-label]="r.symbol + ' in watchlist'" (click)="$event.stopPropagation(); star(r.symbol)"><app-ico n="star" [class.fill]="starred().has(r.symbol)" [s]="19" /></button></td>
        </tr> } @empty { <tr><td colspan="11" class="empty">{{ only() === 'watch' ? 'Your watchlist is empty. Tap the star next to a stock to add it.' : 'No stock fits this right now. Loosen a condition, or check again later.' }}</td></tr> }</tbody>
    </table></div>
    @if (view().length > more()) { <button class="btn" (click)="more.set(more() + 100)">Show more of {{ view().length }}</button> }`,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; } .head { display: flex; justify-content: space-between; align-items: end; gap: 10px 24px; flex-wrap: wrap; } .chips button { display: inline-flex; align-items: center; gap: 6px; } .make { display: grid; gap: 10px; } .rule { display: grid; grid-template-columns: minmax(0, 2fr) 120px 150px 40px; gap: 8px; align-items: center; } .num { display: flex; align-items: center; gap: 8px; color: var(--soft); } .num input { width: 92px; color: var(--ink); } .acts { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-top: 4px; }
    .wrap { padding: 0; overflow-x: auto; position: relative; } @media (max-width: 380px) { td:nth-child(4), th:nth-child(4) { display: none; } } th { font-weight: 400; text-align: right; } th button { background: none; border: 0; min-height: 42px; padding: 6px 12px; color: var(--soft); font-size: .92rem; white-space: nowrap; } th button:hover { color: var(--ink); } th[aria-sort] button { color: var(--ink); font-weight: 650; }
    td { text-align: right; padding: 6px 12px; border-top: 1px solid var(--line); white-space: nowrap; } th.n, td.n { text-align: left; } td.n a { font-weight: 650; text-decoration: none; display: block; line-height: 1.2; } small { color: var(--soft); font-size: .84rem; display: block; max-width: 220px; overflow: hidden; text-overflow: ellipsis; line-height: 1.25; } tbody tr { cursor: pointer; } tbody tr:hover td { background: var(--raise); } .px { font-weight: 600; padding: 0 4px; border-radius: 4px; }
    .rng { position: relative; display: inline-block; width: 70px; height: 4px; border-radius: 2px; background: var(--line); vertical-align: middle; } .rng i { position: absolute; top: -4px; width: 4px; height: 12px; margin-left: -2px; background: var(--ink); border-radius: 2px; } .btn { justify-self: start; }
    @media (max-width: 1300px) { .x { display: none; } } @media (max-width: 900px) { .w { display: none; } td, th button { padding-inline: 5px; } td { padding-block: 9px; } small { max-width: 98px; } td.n { padding-left: 12px; } td:last-child { padding: 0; } td .icon { width: 38px; } .rule { grid-template-columns: 1fr 1fr 40px; } .rule > :first-child { grid-column: 1 / -1; } }`,
})
export class Stocks {
  api = inject(Api); p = price; sg = signed; cr = crore; enc = encodeURIComponent; fields = FIELDS; clamp = (v: number) => Math.min(100, Math.max(0, v)); unit = (f: Field) => FIELDS.find((x) => x[0] === f)![2]; filters = FILTERS; only = signal<(typeof FILTERS)[number][0]>('all'); sort = signal<Key>('turn'); down = signal(true); more = signal(60);
  private own = signal<Screen[]>(recall('screens', [])); all = computed(() => [...READY, ...this.own()]); screen = signal<Screen | null>(null); editing = signal(false); rules = signal<Rule[]>([]);
  cols: { k: Key; n: string; c: string; tip: string }[] = [
    { k: 'symbol', n: 'Stock', c: 'n', tip: 'Sort by name' }, { k: 'ltp', n: 'Price', c: '', tip: 'Last price' }, { k: 'chg', n: 'Change', c: '', tip: 'Change since yesterday’s close' }, { k: 'vol', n: 'Volume', c: '', tip: 'Volume compared with the usual at this time of day' }, { k: 'turn', n: 'Traded', c: 'w', tip: 'Money traded today' }, { k: 'gap', n: 'Open gap', c: 'w', tip: 'Today’s open against yesterday’s close' },
    { k: 'rng', n: 'Day range', c: 'w', tip: 'Where the price is between today’s low and high' }, { k: 'rsi', n: 'RSI', c: 'w x', tip: 'Relative strength index on 5-minute candles' }, { k: 'vw', n: 'From VWAP', c: 'w x', tip: 'Distance from today’s average traded price' }, { k: 'score', n: 'Trend', c: 'w', tip: 'From −100 (everything points down) to +100 (everything points up)' },
  ];
  starred = computed(() => new Set(this.api.snap()!.watch));
  view = computed(() => { const f = this.only(), k = this.sort(), d = this.down() ? -1 : 1, w = this.starred(), s = this.api.snap()!, on = this.editing() ? this.rules() : (this.screen()?.rules ?? []), a = [...s.rows, ...s.extra].filter((r) => (f === 'all' || (f === 'watch' ? w.has(r.symbol) : f === 'fno' ? r.fno : !r.fno)) && (!on.length || (r.full && on.every((q) => !Number.isFinite(q.v) || (q.above ? r[q.f] > q.v : r[q.f] < q.v))))); return a.sort((x: Row, y: Row) => d * (k === 'symbol' ? x.symbol.localeCompare(y.symbol) : x[k] - y[k])); });
  use(x: Screen) { this.editing.set(false); this.screen.update((s) => (s?.name === x.name ? null : x)); this.more.set(60); }
  edit() { this.rules.set(structuredClone(this.screen()?.rules ?? [R('chg', true, 1), R('vol', true, 1.5)])); this.editing.update((e) => !e); }
  set(i: number, x: Partial<Rule>) { this.rules.update((r) => r.map((q, k) => (k === i ? { ...q, ...x } : q))); } cut(i: number) { this.rules.update((r) => r.filter((_, k) => k !== i)); }
  save(n: HTMLInputElement) { const name = n.value.trim() || 'My screen ' + (this.own().length + 1), x = { name, rules: this.rules(), own: true }; this.own.update((o) => [...o.filter((q) => q.name !== name), x]); keep('screens', JSON.stringify(this.own())); this.screen.set(x); this.editing.set(false); }
  remove() { const n = this.screen()!.name; this.own.update((o) => o.filter((q) => q.name !== n)); keep('screens', JSON.stringify(this.own())); this.screen.set(null); this.editing.set(false); }
  say(x: Screen) { return x.rules.map((r) => `${FIELDS.find((f) => f[0] === r.f)![1].split(',')[0]} ${r.above ? 'above' : 'below'} ${r.v}${this.unit(r.f) === '%' || this.unit(r.f) === '×' ? this.unit(r.f) : ''}`).join(', '); }
  by(k: Key) { if (this.sort() === k) this.down.update((x) => !x); else { this.sort.set(k); this.down.set(k !== 'symbol'); } }
  async star(s: string) { await this.api.call('star', s); await this.api.refresh(); }
}

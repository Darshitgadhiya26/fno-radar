import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Segment, bill } from '../engine/charges';
import { Api, Settings, price } from './api';

const START: Record<Segment, [number, number, number]> = { STOCK: [1000, 1008, 100], FUT: [25300, 25380, 65], OPT: [130, 145, 65] };

@Component({
  selector: 'app-costs', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div><h2>{{ net() >= 0 ? 'You keep ' : 'You lose ' }}₹{{ p(abs(net())) }}</h2><p class="soft">Work out what a trade really pays after every charge.</p></div>
    <div class="cols">
      <section class="panel">
        <div class="seg">@for (s of segs; track s[0]) { <button [attr.aria-pressed]="seg() === s[0]" (click)="use(s[0])">{{ s[1] }}</button> }</div>
        <div class="grid"><label>Buy price ₹<input type="number" step="any" inputmode="decimal" [value]="buy()" (input)="buy.set(num($event))" /></label><label>Sell price ₹<input type="number" step="any" inputmode="decimal" [value]="sell()" (input)="sell.set(num($event))" /></label><label>{{ seg() === 'STOCK' ? 'Shares' : 'Quantity (lots × lot size)' }}<input type="number" min="1" inputmode="numeric" [value]="qty()" (input)="qty.set(num($event))" /></label><label>Brokerage per order ₹<input type="number" min="0" step="any" inputmode="decimal" [value]="per()" (input)="per.set(num($event))" /></label></div>
        <p>To break even, the price has to move <b>₹{{ p(even()) }}</b> your way ({{ buy() ? (even() / buy() * 100).toFixed(2) : 0 }}%).@if (gross() > 0) { Charges take <b>{{ (b().total / gross() * 100).toFixed(0) }}%</b> of this profit. }</p>
      </section>
      <section class="panel"><table><tbody>
        <tr><td>Profit before charges</td><td><b [class.up]="gross() > 0" [class.dn]="gross() < 0">{{ gross() < 0 ? '−' : '' }}₹{{ p(abs(gross())) }}</b></td></tr>
        @for (r of lines(); track r[0]) { <tr><td>{{ r[0] }}<small>{{ r[1] }}</small></td><td>₹{{ p(r[2]) }}</td></tr> }
        <tr class="t"><td>All charges</td><td>₹{{ p(b().total) }}</td></tr></tbody></table></section>
    </div>
    <p class="soft sm">Rates for NSE intraday trades, in force since 1 April 2026: securities transaction tax 0.025% on shares, 0.05% on futures and 0.15% on option premium, on the sell side. Your broker’s contract note is the final word. Slippage is not included here.</p>`,
  styles: `:host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; max-width: 1040px; } .cols { display: grid; grid-template-columns: 1.1fr 1fr; gap: 14px; align-items: start; } section { display: grid; gap: 14px; } .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; } label { display: grid; gap: 5px; color: var(--soft); } label input { color: var(--ink); font-size: 1.1rem; } td { padding: 8px 0; border-top: 1px solid var(--line); } tr:first-child td { border: 0; } td:last-child { text-align: right; white-space: nowrap; } small { display: block; color: var(--soft); font-size: .86rem; } .t td { font-weight: 700; border-top: 2px solid var(--soft); } @media (max-width: 760px) { .cols { grid-template-columns: minmax(0, 1fr); } }`,
})
export class Costs {
  private api = inject(Api); p = price; abs = Math.abs; segs: [Segment, string][] = [['STOCK', 'Shares'], ['FUT', 'Futures'], ['OPT', 'Options']]; seg = signal<Segment>('OPT'); buy = signal(130); sell = signal(145); qty = signal(65); per = signal(20); num = (e: Event) => Math.max(0, (e.target as HTMLInputElement).valueAsNumber || 0);
  b = computed(() => bill(this.seg(), this.buy() * this.qty(), this.sell() * this.qty(), this.per())); gross = computed(() => (this.sell() - this.buy()) * this.qty()); net = computed(() => this.gross() - this.b().total);
  even = computed(() => { const q = this.qty() || 1; let up = 0; for (let i = 0; i < 25; i++) up = bill(this.seg(), this.buy() * q, (this.buy() + up) * q, this.per()).total / q; return up; });
  lines = computed((): [string, string, number][] => { const b = this.b(); return [['Brokerage', 'Two orders', b.brokerage], ['Securities transaction tax', 'Government, on the sell side', b.stt], ['Exchange charges', 'NSE, both sides', b.exchange], ['Stamp duty', 'Government, on the buy side', b.stamp], ['SEBI fee', '₹10 per crore', b.sebi], ['GST', '18% of brokerage, exchange and SEBI charges', b.gst]]; });
  constructor() { void this.api.call<Settings>('settings').then((s) => this.per.set(s.brokerage ?? 20)); }
  use(s: Segment) { this.seg.set(s); const [b, x, q] = START[s]; this.buy.set(b); this.sell.set(x); this.qty.set(q); }
}

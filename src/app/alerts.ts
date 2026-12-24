import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Api, clock, price } from './api';
import { Find } from './find';

@Component({
  selector: 'app-alerts', imports: [Find], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = api.snap()!;
    <div><h2>Alerts</h2><p class="soft">Alerts work while this page is open in a tab. {{ s.sound ? 'They make a short sound.' : 'Sound is off in Settings.' }}</p></div>
    <section class="panel"><h3>New price alert</h3><div class="f"><app-find (pick)="sym.set($event)" [hint]="sym() || 'Stock'" /><input #a type="number" inputmode="decimal" step="0.05" aria-label="Price" placeholder="Price" /><button class="btn main" [disabled]="!sym()" (click)="add(a)">Add alert</button></div>@if (sym()) { <p class="soft">{{ sym() }}{{ api.rows().get(sym()) ? ' is at ' + p(api.rows().get(sym())!.ltp) : '' }}</p> } @if (error()) { <p class="warn">{{ error() }}</p> }</section>
    @if (s.alerts.length) { <section class="panel"><ul>@for (x of s.alerts; track x.id) { <li [class.done]="x.done"><a [href]="'#/stock/' + enc(x.symbol)">{{ x.symbol }}</a><span>{{ x.above ? 'rises to' : 'falls to' }} {{ p(x.price) }}</span><span class="soft">{{ x.done ? 'Reached at ' + c(x.done) : 'Waiting' }}</span><button class="link" (click)="drop(x.id)">Remove</button></li> }</ul></section> } @else { <p class="soft">No alerts yet.</p> }
    @if (canAsk() ) { <section class="panel"><h3>Show alerts when you are in another tab</h3><p><button class="btn" (click)="ask()">Allow notifications</button></p></section> }`,
  styles: `:host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; max-width: 760px; } section { display: grid; gap: 8px; } .f { display: grid; grid-template-columns: 1fr 140px auto; gap: 8px; } ul { list-style: none; margin: 0; padding: 0; } li { display: grid; grid-template-columns: 130px 1fr 1fr auto; gap: 10px; padding: 8px 0; border-top: 1px solid var(--line); } li:first-child { border: 0; } li a { font-weight: 650; text-decoration: none; } .done { opacity: .7; } @media (max-width: 760px) { .f { grid-template-columns: 1fr 110px; } .f .btn { grid-column: 1 / -1; } li { grid-template-columns: 1fr auto; } }`,
})
export class Alerts {
  api = inject(Api); p = price; c = clock; enc = encodeURIComponent; sym = signal(''); error = signal(''); canAsk = signal('Notification' in window && Notification.permission === 'default');
  async add(a: HTMLInputElement) { try { this.error.set(''); await this.api.call('addAlert', this.sym(), a.valueAsNumber); a.value = ''; await this.api.refresh(); } catch (e) { this.error.set(Api.error(e)); } }
  async drop(id: string) { await this.api.call('dropAlert', id); await this.api.refresh(); }
  async ask() { try { await Notification.requestPermission(); } catch { /* not offered here */ } this.canAsk.set(false); }
}

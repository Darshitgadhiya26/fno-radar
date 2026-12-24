import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Api, Replay, clock, day, price, signed } from './api';
import { Chart, Level } from './chart';

@Component({
  selector: 'app-practice', imports: [Chart], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="head"><div><h2>Trade a real past day</h2><p class="soft">A random stock and day from the last month, hidden until you finish. One candle is 5 minutes. Costs are taken off every trade.</p></div>
      @if (tally().n) { <p class="score">{{ tally().n }} day{{ tally().n === 1 ? '' : 's' }} played <b [class.up]="tally().sum > 0" [class.dn]="tally().sum < 0">{{ sg(tally().sum) }}%</b></p> }</div>
    @if (error()) { <p class="warn">{{ error() }}</p> }
    @if (r(); as r) {
      <section class="panel">
        <div class="bar"><b>{{ over() ? r.symbol + ', ' + dy(r.day) : 'Mystery stock' }}</b><span>{{ time() }}</span><span>{{ p(now()) }}</span><span class="res">@if (pos(); as q) { {{ q.dir > 0 ? 'Bought' : 'Sold' }} at {{ p(q.entry) }} } <b [class.up]="total() > 0" [class.dn]="total() < 0">{{ sg(total()) }}%</b></span></div>
        <div class="chart"><app-chart [bars]="shown()" [view]="r.symbol + r.day" [levels]="levels()" /></div>
        @if (over()) { <p class="end" role="status">Day over: {{ sg(closed()) }}% after costs in {{ count() }} trade{{ count() === 1 ? '' : 's' }}. The stock itself went {{ sg(move()) }}% from where you started.</p><button class="btn main" (click)="load()">Play another day</button> }
        @else { <div class="btns"><button class="btn buy" [disabled]="!!pos()" (click)="enter(1)">Buy</button><button class="btn sell" [disabled]="!!pos()" (click)="enter(-1)">Sell</button><button class="btn" [disabled]="!pos()" (click)="exit()">Exit trade</button><span class="gap"></span><button class="btn" (click)="step()">Next candle</button><button class="btn" [attr.aria-pressed]="playing()" (click)="play()">{{ playing() ? 'Pause' : 'Play' }}</button></div> }
      </section>
    } @else if (!error()) { <p class="panel soft">Choosing a day…</p> }`,
  styles: `:host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; } .head { display: flex; justify-content: space-between; gap: 10px 30px; flex-wrap: wrap; } .score { white-space: nowrap; } .score b { font-size: 1.3rem; margin-left: 6px; } .bar { display: flex; gap: 4px 20px; flex-wrap: wrap; } .res { margin-left: auto; } .chart { height: 420px; margin: 8px 0; } .btns { display: flex; gap: 8px; flex-wrap: wrap; } .gap { flex: 1; } .end { font-size: 1.1rem; font-weight: 600; margin-bottom: 8px; } @media (max-width: 760px) { .chart { height: 330px; } .gap { flex-basis: 100%; } .btns .btn { flex: 1; } }`,
})
export class Practice {
  private api = inject(Api); p = price; sg = signed; dy = day; r = signal<Replay | null>(null); at = signal(0); pos = signal<{ dir: number; entry: number } | null>(null); closed = signal(0); count = signal(0); playing = signal(false); error = signal(''); tally = signal({ n: 0, sum: 0 }); private timer = 0;
  shown = computed(() => { const r = this.r()!, real = r.bars[0].t; return r.bars.slice(0, this.at()).map((b) => ({ ...b, t: b.t - Math.floor(real / 86400) * 86400 + 946857600 })); });
  now = computed(() => this.r()!.bars[this.at() - 1].c); over = computed(() => this.at() >= this.r()!.bars.length); time = computed(() => clock(new Date((this.r()!.bars[this.at() - 1].t + 300) * 1000).toISOString()));
  private open = computed(() => { const q = this.pos(); return q ? q.dir * (this.now() / q.entry - 1) * 100 - this.r()!.costPct : 0; }); total = computed(() => this.closed() + this.open()); move = computed(() => { const r = this.r()!; return (r.bars.at(-1)!.c / r.bars[r.start - 1].c - 1) * 100; });
  levels = computed<Level[]>(() => { const r = this.r()!, q = this.pos(), a: Level[] = [{ price: r.pdh, title: 'Prev high', color: '--soft' }, { price: r.pdl, title: 'Prev low', color: '--soft' }]; if (q) a.push({ price: q.entry, title: q.dir > 0 ? 'Bought' : 'Sold', color: q.dir > 0 ? '--long' : '--short', solid: true }); return a; });
  constructor() { void this.load(); inject(DestroyRef).onDestroy(() => clearInterval(this.timer)); }
  async load() {
    this.stop(); this.error.set(''); this.r.set(null); const a = this.api.snap()!.rows.filter((x) => x.fno); if (!a.length) { this.error.set('Prices are still loading. Try again in a moment.'); return; }
    try { const r = await this.api.call<Replay>('replay', a[Math.floor(Math.random() * a.length)].symbol); this.at.set(r.start); this.pos.set(null); this.closed.set(0); this.count.set(0); this.r.set(r); } catch (e) { this.error.set(Api.error(e)); }
  }
  enter(dir: number) { this.pos.set({ dir, entry: this.now() }); this.count.update((n) => n + 1); }
  exit() { this.closed.set(this.total()); this.pos.set(null); }
  step() { if (this.over()) return; this.at.update((i) => i + 1); if (this.over()) { this.exit(); this.stop(); this.tally.update((t) => ({ n: t.n + 1, sum: t.sum + this.closed() })); } }
  play() { if (this.playing()) this.stop(); else { this.playing.set(true); this.timer = window.setInterval(() => this.step(), 700); } }
  private stop() { clearInterval(this.timer); this.playing.set(false); }
}

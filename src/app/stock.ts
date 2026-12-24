import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { NAMES } from '../engine/signals';
import { Api, Habits, Oi, StockView, clock, crore, day, keep, price, recall, rupees, signed } from './api';
import { Chart, Level, Study } from './chart';
import { Flash, Ico, Ruler, STATE, VERDICT } from './parts';

const FRAMES = [['1', '1 min'], ['5', '5 min'], ['15', '15 min'], ['D', '1 year']] as const;

@Component({
  selector: 'app-stock', imports: [Chart, Flash, Ico, Ruler], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = api.snap()!;
    <div class="head">
      <div><h2>{{ sym() }}</h2>@if (d(); as d) { <p class="soft">{{ d.row.name }}{{ d.row.fno ? '' : d.isIndex ? '' : ', intraday shares only' }}</p> }</div>
      @if (row(); as r) { <div class="px"><b [flash]="r.ltp">{{ p(r.ltp) }}</b> <span class="chg" [class.up]="r.chg > 0" [class.dn]="r.chg < 0">{{ sg(r.chg) }}%</span><small>{{ s.open && r.at ? 'Live, ' + r.at.slice(11, 19) : 'Closing price, ' + dy(s.session!) }}</small></div> }
      <div class="acts">@if (d(); as d) { @if (!d.isIndex) { <button class="btn" [attr.aria-pressed]="starred()" (click)="star()"><app-ico n="star" [class.fill]="starred()" [s]="18" /> {{ starred() ? 'In watchlist' : 'Watch' }}</button> } @if (d.expiries.length) { <a class="btn" [href]="'#/options/' + enc(sym())">Option chain</a><a class="btn" [href]="'#/strategy/' + enc(sym())">Strategy</a> } }</div>
    </div>
    @if (error()) { <p class="warn">{{ error() }}</p> }
    <div class="cols">
      <div class="main">
        <section class="panel">
          <div class="bar"><div class="seg">@for (f of frames; track f[0]) { <button [attr.aria-pressed]="frame() === f[0]" (click)="frame.set(f[0])">{{ f[1] }}</button> }</div>
            <div class="seg" role="group" aria-label="Indicators">@for (x of studyList; track x[0]) { <button [attr.aria-pressed]="studies().has(x[0])" (click)="study(x[0])">{{ x[1] }}</button> }</div>@if (frame() !== 'D') { <div class="seg lv"><button [attr.aria-pressed]="lines().has('y')" (click)="flip('y')">Yesterday</button><button [attr.aria-pressed]="lines().has('o')" (click)="flip('o')">Opening range</button><button [attr.aria-pressed]="lines().has('p')" (click)="flip('p')">Pivots</button></div> }</div>
          <div class="chart">@if (d(); as d) { @if (d.bars.length) { <app-chart [bars]="d.bars" [view]="sym() + d.frame" [levels]="levels()" [studies]="studies()" [last]="s.open ? row()?.ltp ?? null : null" /> } @else { <p class="empty">No trades yet.</p> } } @else { <div class="sk" style="height: 100%"></div> }</div>
          <p class="key">@if (frame() !== 'D') { <i class="vw"></i> VWAP, the average price paid today @if (frame() !== '1') { <i class="em"></i> EMA 21 } } @else { Daily candles }</p>
        </section>
        @if (d(); as d) {
          <section class="panel">
            <h3>The chart leans {{ d.dir > 0 ? 'up' : 'down' }}, {{ abs(d.score) }} out of 100</h3>
            <ul>@for (r of d.reasons; track $index) { <li [class.y]="r.side > 0" [class.x]="r.side < 0">{{ r.text }}</li> } @if (oi(); as o) { <li [class.y]="o.side * d.dir > 0" [class.x]="o.side * d.dir < 0">On {{ dy(o.day, true) }} it {{ o.text }} (futures open interest {{ sg(o.change, 1) }}%)</li> }</ul>
            <p class="soft sm">This describes the last closed candle. It does not predict the next one.</p>
          </section>
        }
        @if (hab(); as h) { @if (h.days > 60) {
          <section class="panel hab"><h3>Its habits over {{ h.days }} trading days</h3>
            <dl>
              @if (h.gapUp[1]) { <div><dt>After opening 0.3% or more higher, came back to yesterday’s close</dt><dd>{{ pc(h.gapUp) }}<small>{{ h.gapUp[0] }} of {{ h.gapUp[1] }} days</small></dd></div> } @if (h.gapDown[1]) { <div><dt>After opening 0.3% or more lower, came back to yesterday’s close</dt><dd>{{ pc(h.gapDown) }}<small>{{ h.gapDown[0] }} of {{ h.gapDown[1] }} days</small></dd></div> }
              @if (h.afterUp[1] > 4) { <div><dt>Closed higher the day after a rise of 2% or more</dt><dd>{{ pc(h.afterUp) }}<small>{{ h.afterUp[0] }} of {{ h.afterUp[1] }} days</small></dd></div> } @if (h.afterDown[1] > 4) { <div><dt>Closed higher the day after a fall of 2% or more</dt><dd>{{ pc(h.afterDown) }}<small>{{ h.afterDown[0] }} of {{ h.afterDown[1] }} days</small></dd></div> }
            </dl>
            <h3 class="gap">Crossing yesterday’s high or low</h3><div class="brk" role="img" [attr.aria-label]="'Broke only yesterday’s high on ' + h.brk.high + ' days, only the low on ' + h.brk.low + ', both on ' + h.brk.both + ', neither on ' + h.brk.inside"><i class="a" [style.flex]="h.brk.high"></i><i class="b" [style.flex]="h.brk.low"></i><i class="c" [style.flex]="h.brk.both"></i><i [style.flex]="h.brk.inside"></i></div><div class="bk"><span><i class="a"></i> High only <b>{{ part(h.brk.high, h.days) }}</b></span><span><i class="b"></i> Low only <b>{{ part(h.brk.low, h.days) }}</b></span><span><i class="c"></i> Both <b>{{ part(h.brk.both, h.days) }}</b></span><span><i></i> Neither <b>{{ part(h.brk.inside, h.days) }}</b></span></div><h3 class="gap">Usual low to high distance by weekday</h3>
            <div class="week">@for (w of h.week; track $index) { <div><i [style.height.%]="(100 * w) / top(h.week)"></i><b>{{ w.toFixed(1) }}%</b><small>{{ ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][$index] }}</small></div> }</div>
          </section> } }
      </div>
      <div class="side">
        @for (x of signals(); track x.id) { @let k = s.kinds[x.kind];
          <section class="panel sig">
            <h3>{{ names[x.kind] }}: <span [class.up]="x.dir > 0" [class.dn]="x.dir < 0">{{ x.dir > 0 ? 'buy' : 'sell' }}</span> at {{ c(x.time) }}</h3>
            <app-ruler [s]="x" />
            <p>{{ state[x.state] }}, {{ x.state === 'Ready' || x.state === 'Running' ? 'now' : 'result' }} {{ sg(x.nowR, 1) }}R.</p>
            <p class="rec"><span class="verdict" [class]="k.verdict">{{ verdict[k.verdict] }}</span> <span class="soft">Won {{ k.win.toFixed(0) }}% of {{ k.n.toLocaleString('en-IN') }}, average {{ sg(k.avg, 2) }}R. <a href="#/proof">See the test</a></span></p>
            @if (x.state === 'Running' && x.nowR > 0.4) { <p class="warn">Price has already moved {{ sg(x.nowR, 1) }}R from the entry. Joining now means more risk for less reward.</p> }
            @if (x.state === 'Ready' || x.state === 'Running') {
              @if (x.taken) { <p class="up">You are paper trading this one.</p> } @else {
                <div class="btns"><span>Paper trade</span>@if (!x.isIndex) { <button class="btn" [disabled]="busy()" (click)="take(x.id, 'STOCK')">{{ x.qty }} shares</button> }@if (d()?.expiries?.length) { <button class="btn" [disabled]="busy()" (click)="take(x.id, 'FUT')">Futures</button><button class="btn" [disabled]="busy()" (click)="take(x.id, 'OPT')">{{ x.dir > 0 ? 'Call' : 'Put' }}</button> }</div>
                @if (x.fno) { <p class="sm" [class.dn]="x.lotRisk > x.maxRisk">One futures lot of {{ x.lot.toLocaleString('en-IN') }} loses about {{ rs(x.lotRisk) }} at the stop{{ x.lotRisk > x.maxRisk ? ', over your ' + rs(x.maxRisk) + ' limit' : '' }}.</p> }
              } }
          </section>
        }
        @if (d(); as d) {
          <section class="panel">
            <h3>Plan your own trade</h3>
            <div class="seg"><button [attr.aria-pressed]="dir() === 1" (click)="side(1)">Buy</button><button [attr.aria-pressed]="dir() === -1" (click)="side(-1)">Sell</button></div>
            <div class="two"><label>Stop<input type="number" inputmode="decimal" step="0.05" [value]="stop()" (input)="stop.set($any($event.target).valueAsNumber)" /></label><label>Target<input type="number" inputmode="decimal" step="0.05" [value]="target()" (input)="target.set($any($event.target).valueAsNumber)" /></label></div>
            @if (plan(); as q) { <p>@if (!d.isIndex) { <b>{{ q.qty.toLocaleString('en-IN') }} shares</b>, worth {{ rs(q.qty * row()!.ltp) }}. } Lose about {{ rs(q.lose) }} at the stop, make {{ rs(q.make) }} at the target{{ d.isIndex ? ' with one futures lot' : '' }}.</p> } @else { <p class="soft">For a {{ dir() > 0 ? 'buy, put the stop below' : 'sell, put the stop above' }} the price and the target on the other side.</p> }
            <div class="btns"><span>Paper {{ dir() > 0 ? 'buy' : 'sell' }}</span>@if (!d.isIndex) { <button class="btn" [class]="dir() > 0 ? 'buy' : 'sell'" [disabled]="busy() || !plan()" (click)="own('STOCK')">Shares</button> }@if (d.expiries.length) { <button class="btn" [disabled]="busy() || !plan()" (click)="own('FUT')">Futures</button><button class="btn" [disabled]="busy() || !plan()" (click)="own('OPT')">{{ dir() > 0 ? 'Call' : 'Put' }}</button> }</div>
            @if (said()) { <p class="up" role="status">{{ said() }}</p> } @if (s.day.block; as b) { <p class="warn">{{ b }}</p> }
          </section>
          <section class="panel">
            <h3>Price levels</h3>
            <dl>
              <div><dt>Today</dt><dd>{{ p(d.levels.low) }} to {{ p(d.levels.high) }}</dd></div><div><dt>First 15 minutes</dt><dd>{{ p(d.levels.rangeLow) }} to {{ p(d.levels.rangeHigh) }}</dd></div><div><dt>Yesterday</dt><dd>{{ p(d.levels.prevLow) }} to {{ p(d.levels.prevHigh) }}</dd></div><div><dt>VWAP</dt><dd>{{ p(d.levels.vwap) }}</dd></div>
              <div><dt>Central pivot range</dt><dd>{{ p(d.levels.cprLow) }} to {{ p(d.levels.cprTop) }}</dd></div><div><dt>Pivot S1 and R1</dt><dd>{{ p(d.levels.s1) }}, {{ p(d.levels.r1) }}</dd></div><div><dt>52 weeks</dt><dd>{{ p(d.levels.low52) }} to {{ p(d.levels.high52) }}</dd></div>
              <div><dt>Usual daily move</dt><dd>{{ d.levels.usual.toFixed(1) }}%, {{ d.levels.used.toFixed(0) }}% used today</dd></div>@if (!d.isIndex) { <div><dt>Traded on a usual day</dt><dd>{{ cr(d.levels.turnover) }}</dd></div> }
            </dl>
            @if (!d.isIndex && d.levels.turnover < 5) { <p class="warn">Little money trades here. Getting out at your stop price may not be possible.</p> }
          </section>
          @if (!d.isIndex || d.expiries.length) { <section class="panel"><h3>Tell me at a price</h3><div class="btns"><input #a type="number" inputmode="decimal" step="0.05" aria-label="Alert price" [placeholder]="p(d.row.ltp)" /><button class="btn" (click)="alert(a)">Add alert</button></div>@if (told()) { <p class="soft" role="status">{{ told() }}</p> }</section> }
        }
      </div>
    </div>`,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; } .head { display: flex; gap: 8px 26px; align-items: start; flex-wrap: wrap; } .px span { margin-left: 8px; } .px b { border-radius: 5px; padding: 0 5px; margin-left: -5px; font-size: 1.6rem; font-weight: 650; line-height: 1.15; } .px span { font-weight: 650; font-size: 1.1rem; } .px small { display: block; color: var(--soft); font-size: .88rem; } .acts { margin-left: auto; display: flex; gap: 8px; }
    .hab { display: grid; gap: 10px; } .hab dt { max-width: 46ch; } .hab small { display: block; color: var(--soft); font-weight: 400; font-size: .84rem; } .hab dd { white-space: nowrap; } .hab .gap { margin-top: 8px; } .brk { display: flex; gap: 3px; } .brk i { height: 14px; background: var(--line); border-radius: 3px; } .bk { display: flex; gap: 4px 20px; flex-wrap: wrap; } .bk i { display: inline-block; width: 11px; height: 11px; border-radius: 3px; background: var(--line); margin-right: 2px; } .hab i.a { background: var(--long); } .hab i.b { background: var(--short); } .hab i.c { background: var(--brand); } .week { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; text-align: center; } .week div { display: grid; grid-template-rows: 56px auto auto; } .week i { align-self: end; background: var(--accent); opacity: .75; border-radius: 4px 4px 0 0; } .cols { display: grid; grid-template-columns: minmax(0, 1fr) 390px; gap: 12px; align-items: start; } .main, .side { display: grid; gap: 12px; min-width: 0; } .side .panel { display: grid; gap: 8px; } .chart { height: 440px; margin-top: 6px; } .bar { display: flex; gap: 8px 12px; flex-wrap: wrap; } .key { color: var(--soft); font-size: .88rem; margin-top: 6px; } .key i { display: inline-block; width: 16px; height: 3px; vertical-align: middle; margin: 0 2px 0 0; } .vw { background: var(--accent); } .em { background: var(--amber); margin-left: 12px !important; }
    ul { list-style: none; margin: 8px 0; padding: 0; columns: 2; column-gap: 28px; } li { padding: 3px 0 3px 24px; position: relative; break-inside: avoid; } li::before { content: '–'; position: absolute; left: 4px; color: var(--soft); } li.y::before { content: '✓'; color: var(--long); font-weight: 700; } li.x::before { content: '✕'; color: var(--short); font-weight: 700; }
    .btns { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; } .btns input { flex: 1; } .rec { font-size: .92rem; } .rec .verdict { margin-right: 6px; } .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } label { display: grid; gap: 2px; color: var(--soft); font-size: .92rem; } label input { color: var(--ink); font-size: 1rem; }
    dl { margin: 0; } dl div { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; border-top: 1px solid var(--line); } dt { color: var(--soft); } dd { margin: 0; text-align: right; font-weight: 550; }
    @media (max-width: 1000px) { .cols { grid-template-columns: minmax(0, 1fr); } .chart { height: 320px; } .acts { margin-left: 0; } } @media (max-width: 760px) { ul { columns: 1; } .head { gap: 6px 18px; } .main > :last-child:not(:first-child) { order: 2; } }`,
})
export class Stock {
  api = inject(Api); sym = this.api.symbol; names = NAMES; verdict = VERDICT; state = STATE; frames = FRAMES; p = price; sg = signed; rs = rupees; c = clock; dy = day; cr = crore; abs = Math.abs; enc = encodeURIComponent;
  studyList: [Study, string][] = [['super', 'Supertrend'], ['bands', 'Bollinger'], ['ema50', 'EMA 50'], ['rsi', 'RSI']]; studies = signal<ReadonlySet<Study>>(new Set(recall<Study[]>('studies', []))); hab = signal<Habits | null>(null); pc = (a: number[]) => Math.round((100 * a[0]) / Math.max(1, a[1])) + '%'; part = (a: number, n: number) => Math.round((100 * a) / n) + '%'; top = (w: number[]) => Math.max(0.1, ...w);
  frame = signal<string>('5'); lines = signal(new Set(['y'])); d = signal<StockView | null>(null); oi = signal<Oi>(null); error = signal(''); busy = signal(false); said = signal(''); told = signal('');
  dir = signal<1 | -1>(1); stop = signal(0); target = signal(0);
  row = computed(() => this.api.rows().get(this.sym()) ?? this.d()?.row); starred = computed(() => this.api.snap()!.watch.includes(this.sym()));
  signals = computed(() => this.api.snap()!.setups.filter((x) => x.symbol === this.sym()).slice(0, 4));
  levels = computed<Level[]>(() => {
    const d = this.d(), on = this.lines(), out: Level[] = []; if (!d || d.frame === 'D') return out; const l = d.levels, x = this.signals().find((s) => s.state === 'Ready' || s.state === 'Running');
    if (on.has('y')) out.push({ price: l.prevHigh, title: 'Prev high', color: '--soft' }, { price: l.prevLow, title: 'Prev low', color: '--soft' }); if (on.has('o')) out.push({ price: l.rangeHigh, title: 'Range high', color: '--amber' }, { price: l.rangeLow, title: 'Range low', color: '--amber' });
    if (on.has('p')) out.push({ price: l.r1, title: 'R1', color: '--accent' }, { price: l.pivot, title: 'Pivot', color: '--accent' }, { price: l.s1, title: 'S1', color: '--accent' }); if (x) { out.push({ price: x.entry, title: 'Entry', color: '--soft', solid: true }, { price: x.stop, title: 'Stop', color: '--short', solid: true }); if (x.target) out.push({ price: x.target, title: 'Target', color: '--long', solid: true }); } return out;
  });
  plan = computed(() => { const s = this.api.snap()!, r = this.row(), d = this.d(), k = this.dir(), st = this.stop(), t = this.target(); if (!r || !d || !(k * (r.ltp - st) > 0) || !(k * (t - r.ltp) > 0) || !(st > 0)) return null; const risk = Math.abs(r.ltp - st), qty = d.isIndex ? d.lot : Math.floor(Math.min(s.maxRisk / risk, (s.capital * 5) / r.ltp)); return { qty, lose: qty * risk, make: qty * Math.abs(t - r.ltp) }; });

  constructor() {
    effect((stop) => {
      const sym = this.sym(), frame = this.frame(); let live = true, timer = 0, n = 0; untracked(() => { if (this.d()?.row.symbol !== sym) { this.d.set(null); this.oi.set(null); this.hab.set(null); this.said.set(''); this.told.set(''); } this.error.set(''); });
      const run = async () => {
        if (!live) return; if (!document.hidden) try { const d = await this.api.call<StockView>('stock', sym, frame); if (!live) return; const fresh = !this.d(); this.d.set(d); this.error.set(''); if (fresh) this.side(d.dir > 0 ? 1 : -1); if (!this.hab()) void this.api.call<Habits>('habits', sym).then((h) => live && this.hab.set(h)).catch(() => {}); if (n++ % 6 === 0) void this.api.call<Oi>('oi', sym).then((o) => live && this.oi.set(o)).catch(() => {}); } catch (e) { if (live) this.error.set(Api.error(e)); }
        if (live) timer = window.setTimeout(run, this.api.snap()!.open ? 5000 : 30000);
      };
      timer = window.setTimeout(run); stop(() => { live = false; clearTimeout(timer); });
    });
  }
  /** Starts with a stop at 40% of the usual daily move, which leaves room for normal wobble. */
  side(k: 1 | -1) { const d = this.d(), r = this.row(); if (!d || !r) return; this.dir.set(k); const w = Math.max(0.004, d.levels.usual / 250) * r.ltp, tick = (v: number) => Math.round(v * 20) / 20; this.stop.set(tick(r.ltp - k * w)); this.target.set(tick(r.ltp + k * w * 2)); }
  study(k: Study) { this.studies.update((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; }); keep('studies', JSON.stringify([...this.studies()])); }
  flip(k: string) { this.lines.update((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; }); }
  async star() { await this.api.call('star', this.sym()); await this.api.refresh(); }
  private async act(f: () => Promise<unknown>, ok: string) { this.busy.set(true); this.error.set(''); this.said.set(''); try { await f(); this.said.set(ok); await this.api.refresh(); } catch (e) { this.error.set(Api.error(e)); scrollTo({ top: 0, behavior: 'smooth' }); } this.busy.set(false); }
  take(id: string, kind: string) { void this.act(() => this.api.call('take', id, kind), 'Added to your journal.'); }
  own(kind: string) { void this.act(() => this.api.call('takeOwn', this.sym(), kind, this.dir(), this.stop(), this.target()), 'Added to your journal.'); }
  async alert(a: HTMLInputElement) { try { await this.api.call('addAlert', this.sym(), a.valueAsNumber); this.told.set(`You will hear when it reaches ${price(a.valueAsNumber)}. Keep this page open.`); a.value = ''; } catch (e) { this.told.set(Api.error(e)); } }
}

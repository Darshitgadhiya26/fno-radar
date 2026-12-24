import { ChangeDetectionStrategy, Component, Directive, ElementRef, computed, effect, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { NAMES } from '../engine/signals';
import { ICONS, IconName } from './icons';
import { Api, Signal, clock, price, signed } from './api';

@Component({ selector: 'app-ico', changeDetection: ChangeDetectionStrategy.OnPush, template: `<svg viewBox="0 0 24 24" [style.width.px]="s()" [style.height.px]="s()" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" [innerHTML]="body()"></svg>`, styles: `:host { display: inline-grid; } svg { display: block; } :host(.fill) svg { fill: currentColor; }` })
export class Ico { private dom = inject(DomSanitizer); n = input.required<IconName>(); s = input(20); body = computed(() => this.dom.bypassSecurityTrustHtml(ICONS[this.n()])); }

/** A short tint when a price moves, so a change is seen without reading. */
@Directive({ selector: '[flash]' })
export class Flash {
  flash = input.required<number | undefined>();
  constructor() { const el = inject(ElementRef).nativeElement as HTMLElement; let old: number | undefined; effect(() => { const v = this.flash(); if (old !== undefined && v !== undefined && v !== old) { el.classList.remove('fu', 'fd'); void el.offsetWidth; el.classList.add(v > old ? 'fu' : 'fd'); } old = v; }); }
}

export const VERDICT = { works: 'Worked in testing', unproven: 'Not proven', loses: 'Lost in testing' } as const;

@Component({
  selector: 'app-spark', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="100" [attr.y1]="base()" [attr.y2]="base()" /><polyline [attr.points]="pts()"  /></svg>`,
  styles: `svg { display: block; width: 100%; height: 34px; overflow: visible; } line { stroke: var(--line); stroke-width: 1; vector-effect: non-scaling-stroke; } polyline { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; vector-effect: non-scaling-stroke; }`,
})
export class Spark {
  v = input.required<number[]>(); prev = input.required<number>();
  private box = computed(() => { const a = [...this.v(), this.prev()], lo = Math.min(...a), hi = Math.max(...a); return (x: number) => 28 - ((x - lo) / (hi - lo || 1)) * 26; });
  base = computed(() => this.box()(this.prev())); up = computed(() => (this.v().at(-1) ?? 0) >= this.prev());
  /** A full session is 38 points, so the line stops where the day has got to. */
  pts = computed(() => { const f = this.box(), n = Math.max(38, this.v().length - 1); return this.v().map((x, i) => `${((i / n) * 100).toFixed(1)},${f(x).toFixed(1)}`).join(' '); });
}

/** The trade as a ruler: stop on the left, target on the right, live price as the marker. */
@Component({
  selector: 'app-ruler', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="track" role="img" [attr.aria-label]="label()">
      <span class="loss" [style.width.%]="entry()"></span><span class="gain" [style.left.%]="entry()"></span>
      <span class="tick" [style.left.%]="entry()"></span><span class="dot" [class.good]="s().nowR > 0" [style.left.%]="pos()"></span>
    </div>
    <div class="nums"><span><i>Stop</i> {{ p(s().stop) }}</span><span class="mid" [style.left.%]="entry()"><i>Entry</i> {{ p(s().entry) }}</span><span>@if (s().target; as t) { <i>Target</i> {{ p(t) }} } @else { <i>Hold to</i> 15:15 }</span></div>`,
  styles: `
    :host { display: block; }
    .track { position: relative; height: 8px; margin: 6px 0 6px; } .loss, .gain { position: absolute; top: 2px; height: 4px; border-radius: 2px; }
    .loss { left: 0; background: var(--short); opacity: .55; } .gain { right: 0; background: var(--long); opacity: .55; }
    .tick { position: absolute; top: -1px; width: 2px; height: 10px; margin-left: -1px; background: var(--ink); }
    .dot { position: absolute; top: -3px; width: 14px; height: 14px; margin-left: -7px; border-radius: 50%; background: var(--short); border: 3px solid var(--panel); box-shadow: 0 0 0 1.5px var(--ink); transition: left .6s; } .dot.good { background: var(--long); }
    .nums { position: relative; display: flex; justify-content: space-between; font-size: .86rem; line-height: 1.2; } .nums i { font-style: normal; color: var(--soft); display: block; }
    .mid { position: absolute; transform: translateX(-50%); white-space: nowrap; text-align: center; } .nums > :last-child { text-align: right; }`,
})
export class Ruler {
  s = input.required<Signal>(); p = price;
  entry = computed(() => Math.min(62, Math.max(30, 100 / (1 + this.s().rr))));
  pos = computed(() => { const r = this.s().nowR, e = this.entry(); return Math.min(100, Math.max(0, r < 0 ? e * (1 + r) : e + (r / this.s().rr) * (100 - e))); });
  label = computed(() => { const s = this.s(); return `Stop ${s.stop}, entry ${s.entry}, ${s.target ? 'target ' + s.target : 'hold until 15:15'}, price now ${s.ltp}`; });
}

export const STATE: Record<string, string> = { Ready: 'At entry price', Running: 'Running', Stop: 'Stop hit', Target: 'Target hit', Time: 'Closed at 15:15', Open: 'Running' };

@Component({
  selector: 'app-signal', imports: [Ruler], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let x = s(); @let k = api.snap()!.kinds[x.kind];
    <a [href]="'#/stock/' + enc(x.symbol)">
      <span class="top"><b>{{ x.symbol }}</b><span class="side" [class.short]="x.dir < 0">{{ x.dir > 0 ? 'Buy' : 'Sell' }}</span><span class="r" [class.up]="x.nowR > 0" [class.dn]="x.nowR < 0">{{ sg(x.nowR, 1) }}R</span></span>
      <span class="sub">{{ names[x.kind] }} at {{ c(x.time) }}. {{ state[x.state] }}{{ x.exitTime && x.state !== 'Time' ? ' at ' + c(x.exitTime) : '' }}.</span>
      <app-ruler [s]="x" />
      <span class="rec"><span class="verdict" [class]="k.verdict">{{ verdict[k.verdict] }}</span> won {{ k.win.toFixed(0) }}% of {{ k.n.toLocaleString('en-IN') }} tests</span>
    </a>`,
  styles: `
    :host { display: block; background: var(--panel); border: 1px solid var(--line); border-radius: var(--r); } :host(:hover) { border-color: var(--accent); } a { display: grid; gap: 4px; padding: 14px 16px 15px; text-decoration: none; height: 100%; }
    .top { display: flex; align-items: baseline; gap: 10px; } b { font-size: 1.15rem; font-stretch: 108%; } .side { font-weight: 650; font-size: .92rem; padding: 0 9px; border-radius: 6px; color: var(--long); background: var(--long-bg); } .side.short { color: var(--short); background: var(--short-bg); } .r { margin-left: auto; font-weight: 650; font-size: 1.1rem; }
    .sub { color: var(--soft); font-size: .92rem; margin-bottom: 6px; } .rec { font-size: .88rem; color: var(--soft); margin-top: 8px; display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; }`,
})
export class SignalCard { api = inject(Api); s = input.required<Signal>(); names = NAMES; verdict = VERDICT; state = STATE; sg = signed; c = clock; enc = encodeURIComponent; }

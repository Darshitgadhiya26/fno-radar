import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { bill } from '../engine/charges';
import { Api, Page, keep, price, recall } from './api';
import { IconName } from './icons';
import { ANY, DOES, OPEN, PARTS, QUIZ, RULES, SCREENS, T, TABS, UI, WORDS } from './learn-text';
import { Ico } from './parts';

/** Text with **bold** parts. */
@Component({ selector: 'app-tx', changeDetection: ChangeDetectionStrategy.OnPush, template: `@for (x of parts(); track $index) {<span [class.b]="$odd">{{ x }}</span>}`, styles: `.b { font-weight: 650; color: var(--ink); }` })
export class Tx { t = input.required<string>(); parts = computed(() => this.t().split('**')); }

const SHARES = 50, ENTRY = 1000;

@Component({
  selector: 'app-learn', imports: [Ico, Tx], changeDetection: ChangeDetectionStrategy.OnPush, host: { '[attr.lang]': "gu() ? 'gu' : 'en'", '[class.gu]': 'gu()' },
  template: `
    <div class="head"><div><h2>{{ s(ui.title) }}</h2><p class="soft">{{ s(ui.sub) }}</p></div>
      <div class="seg" role="group" aria-label="Language"><button lang="gu" [attr.aria-pressed]="gu()" (click)="speak('gu')">ગુજરાતી</button><button lang="en" [attr.aria-pressed]="!gu()" (click)="speak('en')">English</button></div></div>
    <nav class="tabs" aria-label="Learn">@for (t of tabs; track t.id) { <a [href]="'#/learn/' + t.id" [attr.aria-current]="tab() === t.id ? 'page' : null">{{ s(t.t) }}</a> }</nav>

    @switch (tab()) {
      @case ('start') {
        <section class="panel"><h3>{{ s(ui.does) }}</h3><ul class="plain">@for (t of does; track $index) { <li><app-tx [t]="s(t)" /></li> }</ul></section>
        <section class="panel"><div class="row"><h3>{{ s(ui.week) }}</h3><b class="n">{{ ticked().size }}/{{ any.length + open.length }}</b></div><div class="bar" aria-hidden="true"><i [style.width.%]="(100 * ticked().size) / (any.length + open.length)"></i></div><p class="soft sm">{{ s(ui.tick) }}</p>
          @for (g of [{ t: ui.any, l: any }, { t: ui.open, l: open }]; track $index) { <h4>{{ s(g.t) }}</h4>
            <ul class="steps">@for (x of g.l; track x.id) { <li [class.did]="ticked().has(x.id)"><label><input type="checkbox" [checked]="ticked().has(x.id)" (change)="tick(x.id)" /><app-tx [t]="s(x.t)" /></label><a class="btn" [href]="'#/' + x.page">{{ name(x.page) }}</a></li> }</ul> }
        </section>
        <section class="panel"><h3>{{ s(ui.rules) }}</h3><ul class="plain">@for (t of rules; track $index) { <li>{{ s(t) }}</li> }</ul><p class="warn">{{ s(ui.sebi) }} <a href="https://www.sebi.gov.in/sebi_data/attachdocs/aug-2026/1787233601328.pdf" target="_blank" rel="noopener">{{ s(ui.source) }}</a></p></section>
      }
      @case ('signal') {
        <section class="panel try"><div class="row"><h3>{{ s(ui.try) }}</h3><div class="seg" role="group" aria-label="Buy or Sell"><button [attr.aria-pressed]="dir() > 0" (click)="turn(1)">Buy</button><button [attr.aria-pressed]="dir() < 0" (click)="turn(-1)">Sell</button></div></div><p class="soft">{{ s(ui.eg) }}</p>
          <div class="slide"><input type="range" min="-10" max="20" step="0.5" [value]="move()" (input)="move.set($any($event.target).valueAsNumber)" [attr.aria-label]="s(ui.price)" [attr.aria-valuetext]="'₹' + p(at())" />
            <div class="track" aria-hidden="true"><i class="loss"></i><i class="gain"></i><i class="mark"></i><span class="dot" [class.good]="r() > 0" [style.left.%]="pos()"></span></div></div>
          <div class="ends"><span><small>Stop</small>₹{{ whole(entry - 10 * dir()) }}</span><span class="mid"><small>Entry</small>₹{{ whole(entry) }}</span><span><small>Target</small>₹{{ whole(entry + 20 * dir()) }}</span></div>
          <p class="say" role="status"><b [class.up]="r() > 0" [class.dn]="r() < 0">{{ sr() }}</b> {{ story() }}</p><p class="soft sm">{{ charge() }}</p></section>
        <section class="panel"><h3>{{ s(ui.parts) }}</h3><dl>@for (x of parts; track x.name) { <div><dt>@if (x.name === 'Not proven') { <span class="verdict unproven">{{ x.name }}</span> } @else if (x.name === 'Lost in testing') { <span class="verdict loses">{{ x.name }}</span> } @else { {{ x.name }} }</dt><dd><app-tx [t]="s(x.t)" /></dd></div> }</dl><p class="foot"><a class="btn main" href="#/signals">{{ s(ui.today) }}</a></p></section>
      }
      @case ('screens') {
        <div class="acc">@for (x of screens; track x.id) { <details [attr.id]="'s-' + x.id" [open]="shown() === x.id" (toggle)="toggle(x.id, $any($event.target).open)"><summary><app-ico [n]="icon(x.id)" /><b>{{ x.name }}</b><app-ico class="chev" n="chev" [s]="18" /></summary>
          <div class="in"><p><app-tx [t]="s(x.what)" /></p><h4>{{ s(ui.use) }}</h4><p><app-tx [t]="s(x.how)" /></p><p class="warn"><b class="gap">{{ s(ui.care) }}:</b><app-tx [t]="s(x.care)" /></p><p class="foot"><a class="btn main" [href]="x.id === 'stock' ? '#/stock/RELIANCE' : '#/' + x.id">{{ gu() ? (x.id === 'stock' ? 'RELIANCE' : x.name) + ' ' + s(ui.go) : s(ui.go) + ' ' + (x.id === 'stock' ? 'RELIANCE' : x.name) }}</a></p></div></details> }</div>
      }
      @case ('words') {
        <label class="look"><app-ico n="search" [s]="18" /><input #q type="search" autocomplete="off" [placeholder]="s(ui.find)" [attr.aria-label]="s(ui.find)" (input)="look.set(q.value)" /></label>
        @for (g of words(); track $index) { <section class="panel"><h3>{{ s(g.t) }}</h3><dl>@for (w of g.list; track w[0]) { <div><dt>{{ w[0] }}</dt><dd>{{ gu() ? w[1] : w[2] }}</dd></div> }</dl></section> } @empty { <p class="panel empty">{{ s(ui.none) }}</p> }
      }
      @case ('quiz') {
        <section class="panel quiz">@if (quiz[at_()]; as x) {
          <p class="soft">{{ at_() + 1 }} / {{ quiz.length }}</p><h3><app-tx [t]="s(x.q)" /></h3>
          <div class="ans">@for (a of x.a; track $index) { <button class="btn" [class.ok]="chosen() !== null && $index === x.ok" [class.no]="chosen() === $index && $index !== x.ok" [disabled]="chosen() !== null" (click)="answer($index)">{{ s(a) }}@if (chosen() !== null && $index === x.ok) { <app-ico n="check" [s]="18" /> } @else if (chosen() === $index) { <app-ico n="close" [s]="18" /> }</button> }</div>
          @if (chosen() !== null) { <p role="status"><b>{{ s(chosen() === x.ok ? ui.right : ui.wrong) }}</b> {{ s(x.why) }}</p><p><button class="btn main" (click)="onward()">{{ s(at_() + 1 < quiz.length ? ui.next : ui.end) }}</button></p> }
        } @else { <h3>{{ gu() ? quiz.length + ' માંથી ' + good() + ' સાચા' : good() + ' of ' + quiz.length + ' right' }}</h3><p>{{ verdict() }}</p><p class="foot"><button class="btn" (click)="restart()">{{ s(ui.again) }}</button><a class="btn main" href="#/practice">Practice</a></p> }</section>
      }
    }`,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; max-width: 860px; } :host(.gu) { line-height: 1.6; } .head { display: flex; justify-content: space-between; align-items: start; gap: 12px 24px; flex-wrap: wrap; } .head p { margin-top: 4px; }
    .tabs { display: flex; gap: 8px; flex-wrap: wrap; } .tabs a { text-decoration: none; color: var(--soft); border: 1px solid var(--line); border-radius: 99px; min-height: 40px; padding: 4px 16px; display: inline-flex; align-items: center; } .tabs a:not([aria-current]):hover { border-color: var(--soft); color: var(--ink); } .tabs [aria-current] { background: var(--ink); border-color: var(--ink); color: var(--bg); font-weight: 600; }
    section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; } h4 { margin: 8px 0 0; font-size: 1rem; font-weight: 650; } .row { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; } .n { font-size: 1.1rem; }
    .plain { margin: 0; padding: 0; list-style: none; display: grid; gap: 9px; } .plain li { padding-left: 18px; position: relative; } .plain li::before { content: ''; position: absolute; left: 0; top: .55em; width: 7px; height: 7px; border-radius: 50%; background: var(--brand); }
    .bar { height: 6px; background: var(--raise); border-radius: 3px; overflow: hidden; } .bar i { display: block; height: 100%; background: var(--long); transition: width .3s; }
    .steps { list-style: none; margin: 0; padding: 0; } .steps li { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-top: 1px solid var(--line); } .steps label { flex: 1; min-width: 0; display: flex; gap: 12px; align-items: start; cursor: pointer; padding: 4px 0; } .steps input { flex: none; width: 24px; height: 24px; margin: 0; } .steps .btn { flex: none; } .did app-tx { color: var(--soft); text-decoration: line-through; text-decoration-thickness: 1px; }
    .slide { position: relative; height: 44px; margin-top: 4px; } .slide input { position: absolute; z-index: 1; inset: 0 -14px; width: calc(100% + 28px); height: 44px; margin: 0; opacity: 0; cursor: grab; touch-action: pan-y; } .slide input:focus-visible + .track .dot { outline: 3px solid var(--accent); outline-offset: 4px; } .track { position: absolute; inset: 8px 0 auto; height: 28px; } .track i { position: absolute; top: 10px; height: 8px; border-radius: 3px; } .loss { left: 0; width: 33.333%; background: var(--short); opacity: .6; } .gain { left: 33.333%; right: 0; background: var(--long); opacity: .6; } .track .mark { left: calc(33.333% - 1px); width: 2px; top: 4px; height: 20px; background: var(--ink); } .dot { position: absolute; top: 0; width: 28px; height: 28px; margin-left: -14px; border-radius: 50%; background: var(--short); border: 4px solid var(--panel); box-shadow: 0 0 0 2px var(--ink); } .dot.good { background: var(--long); }
    .try { padding-inline: 24px; } .ends { display: flex; justify-content: space-between; position: relative; font-weight: 600; } .ends small { display: block; color: var(--soft); font-weight: 400; } .ends .mid { position: absolute; left: 33.333%; transform: translateX(-50%); text-align: center; } .ends > :last-child { text-align: right; } .say { font-size: 1.1rem; } .say b { font-size: 1.5rem; margin-right: 6px; }
    dl { margin: 0; } dl div { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 4px 18px; padding: 10px 0; border-top: 1px solid var(--line); } dl div:first-child { border: 0; } dt { font-weight: 650; } dd { margin: 0; } .gap { margin-right: 6px; } .foot { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 4px; }
    .acc { display: grid; gap: 8px; } details { background: var(--panel); border: 1px solid var(--line); border-radius: var(--r); scroll-margin-top: 90px; } summary { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 8px 16px; list-style: none; border-radius: var(--r); } summary::-webkit-details-marker { display: none; } summary:hover { background: var(--raise); } summary > app-ico { color: var(--soft); } .chev { margin-left: auto; transition: rotate .2s; } [open] > summary .chev { rotate: 90deg; } .in { padding: 4px 18px 18px; display: grid; gap: 8px; }
    .look { position: relative; display: block; } .look app-ico { position: absolute; left: 13px; top: 13px; color: var(--soft); } .look input { width: 100%; min-height: 46px; padding-left: 40px; }
    .quiz { padding: 22px; } .quiz h3 { font-size: 1.25rem; line-height: 1.45; } .ans { display: grid; gap: 10px; } .ans .btn { justify-content: space-between; text-align: left; min-height: 50px; } .ans .btn:disabled { opacity: 1; } .ans .ok { border-color: var(--long); background: var(--long-bg); } .ans .no { border-color: var(--short); background: var(--short-bg); }
    @media (max-width: 760px) { .say { min-height: 3.4em; } dl div { grid-template-columns: minmax(0, 1fr); } .tabs { gap: 6px; } .tabs a { padding: 4px 13px; } .steps li { flex-wrap: wrap; gap: 4px 12px; } .steps .btn { margin-left: 36px; } .try { padding-inline: 20px; } }`,
})
export class Learn {
  private api = inject(Api); ui = UI; tabs = TABS; does = DOES; any = ANY; open = OPEN; rules = RULES; parts = PARTS; screens = SCREENS; quiz = QUIZ; p = price; whole = (n: number) => n.toLocaleString('en-IN'); entry = ENTRY;
  gu = signal(recall<string>('lang', 'gu') !== 'en'); s = (t: T) => t[this.gu() ? 0 : 1]; speak(l: string) { this.gu.set(l === 'gu'); keep('lang', JSON.stringify(l)); }
  /** The address says what to show: a tab, or the name of a screen to open its help. */
  private topic = this.api.topic; tab = computed(() => (TABS.some((t) => t.id === this.topic()) ? this.topic() : SCREENS.some((x) => x.id === this.topic()) ? 'screens' : 'start')); shown = signal('');
  constructor() { keep('learnt', 'true'); this.api.learnt.set(true); effect(() => { const t = this.topic(); if (!SCREENS.some((x) => x.id === t)) return; this.shown.set(t); setTimeout(() => document.getElementById('s-' + t)?.scrollIntoView({ block: 'start' }), 60); }); }
  toggle(id: string, open: boolean) { if (open) this.shown.set(id); else if (this.shown() === id) this.shown.set(''); }
  name = (p: Page) => SCREENS.find((x) => x.id === p)?.name ?? p; icon = (p: Page): IconName => (p === 'stock' ? 'star' : (p as IconName));

  ticked = signal<ReadonlySet<string>>(new Set(recall<string[]>('steps', []))); tick(id: string) { this.ticked.update((t) => { const n = new Set(t); if (!n.delete(id)) n.add(id); return n; }); keep('steps', JSON.stringify([...this.ticked()])); }

  // The signal you can move by hand. "move" is rupees in your favour, from the stop (-10) to the target (+20)
  dir = signal(1); move = signal(5); turn(d: number) { this.dir.set(d); this.move.set(5); } at = computed(() => ENTRY + this.move() * this.dir()); r = computed(() => this.move() / 10); pos = computed(() => ((this.move() + 10) / 30) * 100);
  sr = computed(() => { const r = this.r(); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(r % 1 ? (r * 10) % 1 ? 2 : 1 : 0) + 'R'; });
  story = computed(() => { const g = this.gu(), m = this.move(), rs = '₹' + price(Math.abs(m * SHARES)).replace('.00', ''), at = '₹' + price(this.at()).replace('.00', ''); if (m <= -10) return g ? `Stop આવી ગયો. ટ્રેડ બંધ, ${rs} ની ખોટ.` : `The stop is hit. The trade closes with a loss of ${rs}.`; if (m >= 20) return g ? `Target આવી ગયો. ટ્રેડ બંધ, ${rs} નો નફો.` : `The target is hit. The trade closes with a profit of ${rs}.`; if (!m) return g ? `ભાવ ${at} છે. હજી નફો પણ નથી, ખોટ પણ નથી.` : `The price is ${at}. No profit or loss yet.`; return g ? `ભાવ ${at} છે. અત્યારે ${rs} ${m > 0 ? 'નો નફો' : 'ની ખોટ'}.` : `The price is ${at}. Right now that is a ${m > 0 ? 'profit' : 'loss'} of ${rs}.`; });
  charge = computed(() => { const e = ENTRY * SHARES, x = this.at() * SHARES, t = bill('STOCK', this.dir() > 0 ? e : x, this.dir() > 0 ? x : e, 20).total.toFixed(0); return this.gu() ? `ચાર્જ આશરે ₹${t} અલગથી લાગે.` : `Charges of about ₹${t} come on top.`; });

  look = signal(''); words = computed(() => { const q = this.look().trim().toLowerCase(); return q ? WORDS.map((g) => ({ ...g, list: g.list.filter((w) => w.join(' ').toLowerCase().includes(q)) })).filter((g) => g.list.length) : WORDS; });

  at_ = signal(0); chosen = signal<number | null>(null); good = signal(0); answer(i: number) { this.chosen.set(i); if (i === QUIZ[this.at_()].ok) this.good.update((n) => n + 1); } onward() { this.at_.update((n) => n + 1); this.chosen.set(null); } restart() { this.at_.set(0); this.good.set(0); this.chosen.set(null); }
  verdict = computed(() => { const a = this.good() >= 7, g = this.gu(); return a ? (g ? 'સરસ. મૂળ વાત સમજાઈ ગઈ છે. હવે Practice માં હાથ અજમાવો.' : 'Well done. You have the basics. Now try them in Practice.') : g ? '"Signal વાંચો" અને "શબ્દો" ફરી એક વાર વાંચો, પછી ફરી પ્રયત્ન કરો.' : 'Read “Read a signal” and “Words” once more, then try again.'; });
}

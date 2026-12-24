import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Api, Row, crore, css, price, signed } from './api';

interface Dot { r: Row; x: number; y: number; rad: number }

/** The whole market in one picture: every stock is a dot, placed by today's change and sized by the money traded in it. */
@Component({
  selector: 'app-swarm', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #c role="img" [attr.aria-label]="label()" (pointermove)="move($event)" (pointerleave)="over.set(null)" (click)="tap($event)"></canvas>
    <p class="info" aria-live="polite">@if (cur(); as r) { <a [href]="'#/stock/' + enc(r.symbol)">{{ r.symbol }}</a> <b>{{ p(r.ltp) }}</b> <b [class.up]="r.chg > 0" [class.dn]="r.chg < 0">{{ sg(r.chg) }}%</b> <span>{{ cr(r.turn) }} traded, {{ r.vol.toFixed(1) }}× usual volume, {{ r.sector }}</span> } @else { <span>Each dot is one stock. Left is falling, right is rising. A bigger dot means more money traded. Tap one.</span> }</p>`,
  styles: `:host { display: block; } canvas { display: block; width: 100%; height: 300px; touch-action: pan-y; cursor: pointer; } .info { min-height: 1.5em; display: flex; gap: 2px 10px; flex-wrap: wrap; } .info span { color: var(--soft); } .info a { font-weight: 700; color: var(--accent); } @media (max-width: 760px) { canvas { height: 250px; } .info { min-height: 3em; align-content: start; } }`,
})
export class Swarm {
  private api = inject(Api); rows = input.required<Row[]>(); sector = input<string | null>(null);
  over = signal<Row | null>(null); picked = signal<string | null>(null); p = price; sg = signed; cr = crore; enc = encodeURIComponent;
  cur = computed(() => { const s = this.over()?.symbol ?? this.picked(); return s ? (this.rows().find((r) => r.symbol === s) ?? null) : null; });
  label = computed(() => { const a = [...this.rows()].sort((x, y) => y.chg - x.chg); return a.length ? `${a.length} stocks by today's change, from ${a.at(-1)!.symbol} ${a.at(-1)!.chg}% to ${a[0].symbol} ${a[0].chg}%` : 'Loading'; });
  private box = viewChild.required<ElementRef<HTMLCanvasElement>>('c'); private size = signal(0); private dots: Dot[] = []; private span = 3; private raf = 0; private mode = signal(0);

  constructor() {
    const d = inject(DestroyRef), flip = () => this.mode.update((x) => x + 1); let ro: ResizeObserver | undefined;
    d.onDestroy(() => { ro?.disconnect(); cancelAnimationFrame(this.raf); });
    effect(() => { const el = this.box().nativeElement; ro ??= new ResizeObserver(() => this.size.set(el.clientWidth)); ro.observe(el); });
    void document.fonts?.ready.then(flip);
    effect(() => { this.mode(); if (this.size()) this.move_(this.place(this.rows(), this.size(), this.box().nativeElement.clientHeight)); });
    effect(() => { this.sector(); this.cur(); this.api.theme(); this.draw(); });
  }

  private place(rows: Row[], W: number, H: number): Dot[] {
    if (!rows.length) return []; const abs = rows.map((r) => Math.abs(r.chg)).sort((a, b) => a - b), phone = W < 640; this.span = Math.max(2, Math.ceil(abs[Math.floor(abs.length * 0.975)]));
    const top = Math.max(...rows.map((r) => r.turn), 1), list = [...rows].sort((a, b) => b.turn - a.turn), room = H / 2 - 24;
    for (let k = 1; ; k *= 0.92) {
      const out: Dot[] = []; let worst = 0;
      for (const r of list) {
        const rad = ((phone ? 3 : 4) + Math.sqrt(r.turn / top) * (phone ? 12 : 19)) * k, x = W / 2 + Math.max(-1, Math.min(1, r.chg / this.span)) * (W / 2 - 24), near = out.filter((o) => Math.abs(o.x - x) < o.rad + rad + 1);
        const ys = [0]; for (const o of near) { const dy = Math.sqrt((o.rad + rad + 1.2) ** 2 - (o.x - x) ** 2); ys.push(o.y + dy, o.y - dy); } ys.sort((a, b) => Math.abs(a) - Math.abs(b));
        const y = ys.find((v) => near.every((o) => (o.x - x) ** 2 + (o.y - v) ** 2 >= (o.rad + rad + 1) ** 2 - 0.01)) ?? 0; out.push({ r, x, y, rad }); worst = Math.max(worst, Math.abs(y) + rad);
      }
      if (worst <= room || k < 0.4) return out;
    }
  }
  /** Dots glide to their new place when prices change. */
  private move_(next: Dot[]) {
    cancelAnimationFrame(this.raf); const from = new Map(this.dots.map((d) => [d.r.symbol, d])), t0 = performance.now(), calm = !from.size || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = (t: number) => { const k = calm ? 1 : Math.min(1, Math.max(0, (t - t0) / 600)), e = 1 - (1 - k) ** 3; this.dots = next.map((d) => { const f = from.get(d.r.symbol) ?? d; return { r: d.r, x: f.x + (d.x - f.x) * e, y: f.y + (d.y - f.y) * e, rad: f.rad + (d.rad - f.rad) * e }; }); this.draw(); if (k < 1) this.raf = requestAnimationFrame(step); };
    step(t0);
  }
  private draw() {
    const el = this.box().nativeElement, W = el.clientWidth, H = el.clientHeight, q = devicePixelRatio || 1, g = el.getContext('2d'); if (!g || !W) return; if (el.width !== Math.round(W * q) || el.height !== Math.round(H * q)) { el.width = Math.round(W * q); el.height = Math.round(H * q); }
    g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, W, H); const col = { up: css('--long'), dn: css('--short'), soft: css('--soft'), line: css('--line'), ink: css('--ink'), panel: css('--panel') }, font = "'Anek Latin Variable', sans-serif", mid = H / 2 - 6;
    g.font = `400 13px ${font}`; g.textAlign = 'center'; g.fillStyle = col.soft; g.strokeStyle = col.line; const by = this.span > 6 ? 2 : 1; for (let v = -this.span; v <= this.span; v += by) { const x = W / 2 + (v / this.span) * (W / 2 - 24); g.beginPath(); g.moveTo(x, 6); g.lineTo(x, H - 20); g.lineWidth = v ? 1 : 2; g.globalAlpha = v ? 0.6 : 1; g.stroke(); g.globalAlpha = 1; if (W > 500 || v % 2 === 0) g.fillText(v ? signed(v, 0) + '%' : '0', x, H - 5); }
    const sec = this.sector(), cur = this.cur()?.symbol; g.textBaseline = 'middle';
    for (const d of this.dots) { g.globalAlpha = sec && d.r.sector !== sec ? 0.13 : 0.86; g.fillStyle = d.r.chg > 0.05 ? col.up : d.r.chg < -0.05 ? col.dn : col.soft; g.beginPath(); g.arc(d.x, mid + d.y, d.rad, 0, 7); g.fill(); if (d.r.symbol === cur) { g.globalAlpha = 1; g.lineWidth = 2.5; g.strokeStyle = col.ink; g.stroke(); } }
    // Names go inside the dots that have room, then beside the biggest movers
    const used: [number, number, number][] = []; g.globalAlpha = 1;
    for (const d of this.dots) { if (sec && d.r.sector !== sec) continue; for (const px of [13, 11, 10]) { g.font = `600 ${px}px ${font}`; const w = g.measureText(d.r.symbol).width; if (w < d.rad * 2 - 4) { g.fillStyle = col.panel; g.fillText(d.r.symbol, d.x, mid + d.y + 1); used.push([d.x, mid + d.y, w]); break; } } }
    g.font = `600 12px ${font}`; g.fillStyle = col.ink; const ends = [...this.dots].filter((d) => !sec || d.r.sector === sec).sort((a, b) => Math.abs(b.r.chg) - Math.abs(a.r.chg)).slice(0, W < 640 ? 7 : 16);
    for (const d of ends) { const w = g.measureText(d.r.symbol).width, x = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, d.x)), y = [mid + d.y - d.rad - 8, mid + d.y + d.rad + 9].find((v) => v > 8 && v < H - 26 && !used.some((u) => Math.abs(u[1] - v) < 13 && Math.abs(u[0] - x) < (u[2] + w) / 2 + 4) && !this.dots.some((o) => o !== d && Math.abs(o.y + mid - v) < o.rad + 5 && Math.abs(o.x - x) < o.rad + w / 2)); if (y !== undefined) { g.fillText(d.r.symbol, x, y); used.push([x, y, w]); } }
    g.textBaseline = 'alphabetic';
  }
  private at(e: MouseEvent, slack: number) { const b = this.box().nativeElement.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top - (b.height / 2 - 6); let best: Dot | null = null, top = slack; for (const d of this.dots) { const g = Math.hypot(d.x - x, d.y - y) - d.rad; if (g < top) { top = g; best = d; } } return best?.r ?? null; }
  move(e: PointerEvent) { if (e.pointerType === 'mouse') this.over.set(this.at(e, 4)); }
  tap(e: MouseEvent) { const mouse = (e as PointerEvent).pointerType === 'mouse', r = this.at(e, mouse ? 4 : 16); if (r && mouse) this.api.go('stock', r.symbol); else this.picked.set(r?.symbol ?? null); }
}

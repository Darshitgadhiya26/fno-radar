import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { Api, Hit, Page } from './api';
import { Ico } from './parts';

/** Finds any NSE intraday stock by symbol or company name. In the top bar it also finds pages. */
@Component({
  selector: 'app-find', imports: [Ico], changeDetection: ChangeDetectionStrategy.OnPush, host: { '(focusout)': 'leave($event)' },
  template: `
    <app-ico n="search" [s]="18" /><input #q type="search" autocomplete="off" spellcheck="false" role="combobox" [attr.aria-expanded]="open()" [attr.aria-controls]="id" [attr.aria-label]="hint()" [placeholder]="hint()" (input)="look(q.value)" (focus)="look(q.value)" (keydown)="key($event, q)" />
    @if (open()) { <ul [id]="id" role="listbox">
      @for (h of hits(); track h.symbol; let i = $index) { <li role="option" [attr.aria-selected]="i === at()" (pointerdown)="$event.preventDefault()" (click)="choose(i, q)"><b>{{ h.symbol }}</b> <span>{{ h.name }}</span>@if (h.fno) { <i>F&amp;O</i> }</li> }
      @for (p of found(); track p.id; let i = $index) { <li role="option" [attr.aria-selected]="hits().length + i === at()" (pointerdown)="$event.preventDefault()" (click)="choose(hits().length + i, q)"><b>{{ p.name }}</b> <span>Page</span></li> }
    </ul> }`,
  styles: `:host { position: relative; display: block; } app-ico { position: absolute; left: 12px; top: 11px; color: var(--soft); pointer-events: none; } input { width: 100%; padding-left: 38px !important; } ul { position: absolute; z-index: 60; top: calc(100% + 6px); left: 0; right: 0; min-width: 290px; margin: 0; padding: 6px; list-style: none; background: var(--panel); color: var(--ink); border: 1px solid var(--line); border-radius: var(--r); box-shadow: var(--shade); max-height: 60vh; overflow: auto; } li { padding: 9px 12px; cursor: pointer; display: flex; gap: 10px; align-items: baseline; border-radius: var(--c); } li span { color: var(--soft); font-size: .9rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; } li i { font-style: normal; font-size: .84rem; color: var(--accent); } li:hover, li[aria-selected='true'] { background: var(--raise); }`,
})
export class Find {
  private api = inject(Api); hint = input('Find any NSE stock'); fnoOnly = input(false); pages = input<{ id: Page; name: string }[]>([]); pick = output<string>(); hits = signal<Hit[]>([]); found = signal<{ id: Page; name: string }[]>([]); at = signal(0); id = 'hits' + Math.random().toString(36).slice(2, 7); private box = viewChild.required<ElementRef<HTMLInputElement>>('q');
  open = () => this.hits().length + this.found().length > 0; focus() { this.box().nativeElement.focus(); this.box().nativeElement.select(); }
  private clear() { this.hits.set([]); this.found.set([]); }
  async look(v: string) { this.at.set(0); const t = v.trim().toLowerCase(); if (!t) { this.clear(); return; } this.found.set(this.pages().filter((p) => p.name.toLowerCase().includes(t)).slice(0, 4)); try { const h = await this.api.call<Hit[]>('search', v); this.hits.set(this.fnoOnly() ? h.filter((x) => x.fno) : h.slice(0, 8)); } catch { this.hits.set([]); } }
  key(e: KeyboardEvent, q: HTMLInputElement) { const n = this.hits().length + this.found().length; if (e.key === 'ArrowDown' && n) { e.preventDefault(); this.at.update((i) => (i + 1) % n); } else if (e.key === 'ArrowUp' && n) { e.preventDefault(); this.at.update((i) => (i + n - 1) % n); } else if (e.key === 'Enter' && n) this.choose(this.at(), q); else if (e.key === 'Escape') { this.clear(); q.blur(); } }
  choose(i: number, q: HTMLInputElement) { const h = this.hits()[i], p = this.found()[i - this.hits().length]; q.value = ''; q.blur(); this.clear(); if (h) this.pick.emit(h.symbol); else if (p) this.api.go(p.id); }
  leave(e: FocusEvent) { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) this.clear(); }
}

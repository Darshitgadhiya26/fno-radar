import { FocusEvent, KeyboardEvent, useId, useRef, useState } from 'react';
import { Hit, Page, useApi } from '../api';
import { Ico } from '../parts/Parts';
import './Find.css';
/** Finds any NSE intraday stock by symbol or company name. In the top bar it also finds pages. */
export function Find({
  hint = 'Find any NSE stock',
  fnoOnly = false,
  pages = [],
  onPick,
}: {
  hint?: string;
  fnoOnly?: boolean;
  pages?: { id: Page; name: string }[];
  onPick: (v: string) => void;
}) {
  const api = useApi();
  const [hits, setHits] = useState<Hit[]>([]);
  const [found, setFound] = useState<{ id: Page; name: string }[]>([]);
  const [at, setAt] = useState(0);
  const id = useId();
  const box = useRef<HTMLInputElement>(null);
  const open = hits.length + found.length > 0;

  function clear() {
    setHits([]);
    setFound([]);
  }

  async function look(v: string) {
    setAt(0);
    const t = v.trim().toLowerCase();
    if (!t) {
      clear();
      return;
    }
    setFound(pages.filter((p) => p.name.toLowerCase().includes(t)).slice(0, 4));
    try {
      const h = await api.call<Hit[]>('search', v);
      setHits(fnoOnly ? h.filter((x) => x.fno) : h.slice(0, 8));
    } catch {
      setHits([]);
    }
  }

  function key(e: KeyboardEvent) {
    const n = hits.length + found.length;
    if (e.key === 'ArrowDown' && n) {
      e.preventDefault();
      setAt((i) => (i + 1) % n);
    } else if (e.key === 'ArrowUp' && n) {
      e.preventDefault();
      setAt((i) => (i + n - 1) % n);
    } else if (e.key === 'Enter' && n) choose(at);
    else if (e.key === 'Escape') {
      clear();
      box.current?.blur();
    }
  }

  function choose(i: number) {
    const h = hits[i],
      p = found[i - hits.length];
    box.current!.value = '';
    box.current!.blur();
    clear();
    if (h) onPick(h.symbol);
    else if (p) api.go(p.id);
  }

  function leave(e: FocusEvent) {
    if (!e.currentTarget.contains(e.relatedTarget)) clear();
  }

  return (
    <div className="part c-find" onBlur={leave}>
      <Ico n="search" s={18} />
      <input
        type="search"
        data-find={pages.length ? 'main' : undefined}
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={hint}
        placeholder={hint}
        onChange={(e) => look(e.target.value)}
        onFocus={(e) => look(e.target.value)}
        onKeyDown={key}
        ref={box}
      />
      {open && (
        <ul role="listbox" id={id}>
          {hits.map((h, i) => (
            <li key={h.symbol} role="option" aria-selected={i === at} onPointerDown={(e) => e.preventDefault()} onClick={() => choose(i)}>
              <b>{h.symbol}</b>
              <span>{h.name}</span>
              {h.fno && <i>F&O</i>}
            </li>
          ))}
          {found.map((p, i) => (
            <li
              key={p.id}
              role="option"
              aria-selected={hits.length + i === at}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(hits.length + i)}
            >
              <b>{p.name}</b>
              <span>Page</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

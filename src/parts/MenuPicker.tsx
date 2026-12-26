import { FIRST, Menu, Page, cx, useApi } from '../api';
import { Button, Pick } from '../design/kit';
import { TABS } from '../design/nav';
import './MenuPicker.css';

const PLACES: { id: Menu; name: string; says: string }[] = [
  { id: 'auto', name: 'Automatic', says: 'At the bottom on a phone. On a computer it follows the design.' },
  { id: 'bottom', name: 'At the bottom', says: 'Always, on a phone and on a computer.' },
  { id: 'side', name: 'On the left side', says: 'Always. On a phone the page gets a little narrower.' },
];
/** A small phone and a small computer, with the menu drawn where it will be. */
function Preview({ at }: { at: Menu }) {
  const screen = (x: number, w: number, h: number, side: boolean) => {
    const y = 66 - h;
    return (
      <>
        <rect x={x} y={y} width={w} height={h} rx="4" fill="var(--bg)" stroke="var(--soft)" />
        {side ? (
          <rect x={x + 3} y={y + 3} width={w > 40 ? 12 : 7} height={h - 6} rx="2" fill="var(--accent)" />
        ) : (
          <rect x={x + 3} y={64 - 7} width={w - 6} height="6" rx="2" fill="var(--accent)" />
        )}
      </>
    );
  };
  return (
    <svg viewBox="0 0 150 72" aria-hidden="true">
      {screen(22, 30, 56, at === 'side')}
      {screen(66, 66, 44, at !== 'bottom')}
    </svg>
  );
}

/** Where the menu stands, and which four pages are always one tap away. */
export function MenuPicker() {
  const api = useApi();
  const usual = FIRST.every((p, i) => api.dock[i] === p);
  function put(i: number, page: Page) {
    const dock = [...api.dock];
    const other = dock.indexOf(page);
    if (other >= 0) dock[other] = dock[i]; // already in the menu: the two change places
    dock[i] = page;
    api.setMenu({ dock });
  }
  return (
    <section className="panel part c-menupick">
      <h3>Menu</h3>
      <div className="places" role="radiogroup" aria-label="Where the menu stands">
        {PLACES.map((p) => (
          <button
            key={p.id}
            role="radio"
            aria-checked={api.menu === p.id}
            className={cx(api.menu === p.id && 'on')}
            onClick={() => api.setMenu({ menu: p.id })}
          >
            <Preview at={p.id} />
            <b>{p.name}</b>
            <span className="soft sm">{p.says}</span>
          </button>
        ))}
      </div>
      <p>
        <b>Four pages in the menu.</b> Every other page is under More.
      </p>
      <div className="four">
        {api.dock.map((p, i) => (
          <Pick
            key={i}
            label={`Page ${i + 1} in the menu`}
            value={p}
            onChange={(v) => put(i, v as Page)}
            options={TABS.map((t) => [t.id, t.name] as [string, string])}
          />
        ))}
        {!usual && (
          <Button kind="link" onClick={() => api.setMenu({ dock: FIRST })}>
            Back to the usual four
          </Button>
        )}
      </div>
    </section>
  );
}

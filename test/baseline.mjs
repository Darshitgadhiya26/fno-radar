// npm test, third part: nothing that version 5 had may disappear. baseline-v5.json was read from the code of the V5 checkpoint (28 Dec 2026).
import { readFileSync, readdirSync, statSync } from 'node:fs';
const base = JSON.parse(readFileSync('test/baseline-v5.json', 'utf8'));
const files = (d) => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? files(`${d}/${f}`) : [`${d}/${f}`]));
const text = Object.fromEntries(
  files('src')
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => [f, readFileSync(f, 'utf8')]),
);
const all = Object.values(text).join('\n');
const one = (f) => text[`src/${f}`].replace(/\n\s*/g, ' ');
let bad = 0;
const check = (name, missing, n) => {
  console.log(
    missing.length ? 'FAIL' : 'PASS',
    `V5 baseline: ${name}`,
    missing.length ? 'gone: ' + missing.join(', ') : `${n} of ${n} still there`,
  );
  if (missing.length) bad++;
};
const inside = (name, list, where, how) =>
  check(
    name,
    list.filter((x) => !how(where, x)),
    list.length,
  );
const has = (s, x) => s.includes(x);
inside('pages', base.pages, one('api.ts'), (s, x) => has(s, `'${x}'`));
inside('pages are drawn', base.pages, one('App.tsx'), (s, x) => new RegExp(`\\b${x}: \\w+`).test(s));
inside('menu', base.menu, one('design/nav.ts'), (s, [id, name]) => has(s, `T('${id}', '${name}'`));
inside('calls of the engine', base.calls, one('engine/engine.worker.ts'), (s, x) => new RegExp(`\\b${x}: \\(`).test(s));
inside('settings', base.settings, one('engine/core.ts'), (s, x) => new RegExp(`\\b${x}:`).test(s));
inside('saved data', base.stored, all, (s, x) => has(s, `'${x}'`));
inside('choices of the screens', base.remembered, all, (s, x) => has(s, `'${x}'`));
inside('option strategies', base.strategies, one('screens/Strategy.tsx'), (s, x) => has(s, `'${x}'`));
inside('stock filters', base.filters, one('screens/Stocks.tsx'), (s, x) => has(s, `'${x}'`));
inside('indicators', base.studies, one('screens/Stock.tsx'), (s, [id, name]) => has(s, `['${id}', '${name}']`));
inside('lessons in two languages', base.lessons, one('screens/learn-text.ts'), (s, x) => has(s, `{ id: '${x}', name:`));
inside('designs', base.designs, one('api.ts'), (s, x) => has(s, `'${x}'`));
inside('places of the menu', base.menus, one('api.ts'), (s, x) => has(s, `'${x}'`));
inside('signal types', base.signals, one('engine/signals.ts'), (s, x) => has(s, `'${x}'`));
inside('swing rules', base.swingRules, one('engine/swing.ts'), (s, x) => has(s, `'${x}'`));
console.log(bad ? `${bad} check(s) failed.` : 'All checks passed.');
process.exit(bad);

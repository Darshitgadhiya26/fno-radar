import { useMemo, useState } from 'react';
import { Row, crore, cx, keep, price, recall, signed, useApi } from '../api';
import { Button, Choice, Num, Pick, Seg, Words } from '../design/kit';
import { Flash, Ico } from '../parts/Parts';
import { Tag } from '../parts/Safety';
import './Stocks.css';

type Key = 'symbol' | 'ltp' | 'chg' | 'vol' | 'turn' | 'gap' | 'rng' | 'score' | 'rsi' | 'vw';

type Field = 'chg' | 'vol' | 'gap' | 'rng' | 'score' | 'rsi' | 'adx' | 'vw' | 'd5' | 'used' | 'turn' | 'ltp';

interface Rule {
  f: Field;
  above: boolean;
  v: number;
}

interface Screen {
  name: string;
  rules: Rule[];
  own?: boolean;
}

const FIELDS: [Field, string, string][] = [
  ['chg', 'Change today', '%'],
  ['vol', 'Volume against usual', '×'],
  ['gap', 'Opening gap', '%'],
  ['rng', 'Place in day range, 0 low to 100 high', ''],
  ['vw', 'Distance from VWAP', '%'],
  ['rsi', 'RSI', ''],
  ['adx', 'Trend strength (ADX)', ''],
  ['score', 'Trend score, −100 to 100', ''],
  ['d5', 'Change over a week', '%'],
  ['used', 'Usual day range used', '%'],
  ['turn', 'Money traded', '₹ Cr'],
  ['ltp', 'Price', '₹'],
];

const R = (f: Field, above: boolean, v: number): Rule => ({ f, above, v });

const READY: Screen[] = [
  { name: 'Strong all day', rules: [R('chg', true, 1), R('rng', true, 80), R('vw', true, 0.2), R('vol', true, 1.2)] },
  { name: 'Weak all day', rules: [R('chg', false, -1), R('rng', false, 20), R('vw', false, -0.2), R('vol', true, 1.2)] },
  { name: 'Volume surge', rules: [R('vol', true, 2.5), R('turn', true, 10)] },
  { name: 'Gap up holding', rules: [R('gap', true, 0.7), R('vw', true, 0), R('chg', true, 0.7)] },
  { name: 'Gap down holding', rules: [R('gap', false, -0.7), R('vw', false, 0), R('chg', false, -0.7)] },
  { name: 'Oversold', rules: [R('rsi', false, 28), R('turn', true, 5)] },
  { name: 'Quiet, room to move', rules: [R('used', false, 45), R('turn', true, 20)] },
];

const FILTERS = [
  ['all', 'All'],
  ['watch', 'Watchlist'],
  ['fno', 'F&O'],
  ['cash', 'Not in F&O'],
] as const;

export function Stocks() {
  const api = useApi();
  const [title, setTitle] = useState('');
  const clamp = (v: number) => Math.min(100, Math.max(0, v));
  const unit = (f: Field) => FIELDS.find((x) => x[0] === f)![2];
  const [only, setOnly] = useState<(typeof FILTERS)[number][0]>('all');
  const [sort, setSort] = useState<Key>('turn');
  const [down, setDown] = useState(true);
  const [more, setMore] = useState(60);
  const [own, setOwn] = useState<Screen[]>(() => recall('screens', []));
  const all = [...READY, ...own];
  const [screen, setScreen] = useState<Screen | null>(null);
  const [editing, setEditing] = useState(false);
  const [rules, setRules] = useState<Rule[]>([]);
  const cols: { k: Key; n: string; c: string; tip: string }[] = [
    { k: 'symbol', n: 'Stock', c: 'n', tip: 'Sort by name' },
    { k: 'ltp', n: 'Price', c: '', tip: 'Last price' },
    { k: 'chg', n: 'Change', c: '', tip: 'Change since yesterday’s close' },
    { k: 'vol', n: 'Volume', c: '', tip: 'Volume compared with the usual at this time of day' },
    { k: 'turn', n: 'Traded', c: 'w', tip: 'Money traded today' },
    { k: 'gap', n: 'Open gap', c: 'w', tip: 'Today’s open against yesterday’s close' },
    { k: 'rng', n: 'Day range', c: 'w', tip: 'Where the price is between today’s low and high' },
    { k: 'rsi', n: 'RSI', c: 'w x', tip: 'Relative strength index on 5-minute candles' },
    { k: 'vw', n: 'From VWAP', c: 'w x', tip: 'Distance from today’s average traded price' },
    { k: 'score', n: 'Trend', c: 'w', tip: 'From −100 (everything points down) to +100 (everything points up)' },
  ];
  const starred = new Set(api.snap!.watch);
  const view = useMemo(() => {
    const f = only,
      k = sort,
      d = down ? -1 : 1,
      w = starred,
      s = api.snap!,
      on = editing ? rules : (screen?.rules ?? []),
      a = [...s.rows, ...s.extra].filter(
        (r) =>
          (f === 'all' || (f === 'watch' ? w.has(r.symbol) : f === 'fno' ? r.fno : !r.fno)) &&
          (!on.length || (r.full && on.every((q) => !Number.isFinite(q.v) || (q.above ? r[q.f] > q.v : r[q.f] < q.v)))),
      );
    return a.sort((x: Row, y: Row) => d * (k === 'symbol' ? x.symbol.localeCompare(y.symbol) : x[k] - y[k]));
  }, [only, sort, down, starred, api.snap, editing, rules, screen]);

  function use(x: Screen) {
    setEditing(false);
    setScreen((s) => (s?.name === x.name ? null : x));
    setMore(60);
  }

  function edit() {
    setRules(structuredClone(screen?.rules ?? [R('chg', true, 1), R('vol', true, 1.5)]));
    setEditing((e) => !e);
  }

  function set(i: number, x: Partial<Rule>) {
    setRules((r) => r.map((q, k) => (k === i ? { ...q, ...x } : q)));
  }

  function cut(i: number) {
    setRules((r) => r.filter((_, k) => k !== i));
  }

  function store(next: Screen[], now: Screen | null) {
    setOwn(next);
    keep('screens', JSON.stringify(next));
    setScreen(now);
    setEditing(false);
  }
  function save() {
    const name = title.trim() || 'My screen ' + (own.length + 1);
    const x = { name, rules, own: true };
    store([...own.filter((q) => q.name !== name), x], x);
    setTitle('');
  }
  const remove = () =>
    store(
      own.filter((q) => q.name !== screen!.name),
      null,
    );

  function say(x: Screen) {
    return x.rules
      .map(
        (r) =>
          `${FIELDS.find((f) => f[0] === r.f)![1].split(',')[0]} ${r.above ? 'above' : 'below'} ${r.v}${unit(r.f) === '%' || unit(r.f) === '×' ? unit(r.f) : ''}`,
      )
      .join(', ');
  }

  function by(k: Key) {
    if (sort === k) setDown((x) => !x);
    else {
      setSort(k);
      setDown(k !== 'symbol');
    }
  }

  async function star(s: string) {
    await api.call('star', s);
    await api.refresh();
  }
  const s = api.snap!;
  const x = screen;
  return (
    <div className="part c-stocks">
      <div className="head">
        <div>
          <h2>{screen ? view.length + ' stocks match' : s.listed.toLocaleString('en-IN') + ' intraday stocks'}</h2>
          <p className="soft">
            {s.extra.length
              ? 'All of them with live quotes. ' + s.done + ' busy ones are also scanned for signals.'
              : s.done + ' busy stocks are scanned every few minutes. Search opens any of the others with its newest price.'}
          </p>
        </div>
        <Seg label="Which stocks">
          {FILTERS.map((f) => (
            <Choice
              key={f[0]}
              on={only === f[0]}
              onPick={() => {
                setOnly(f[0]);
                setMore(60);
              }}
            >
              {f[1]}
            </Choice>
          ))}
        </Seg>
      </div>
      <Seg label="Screens" chips>
        {all.map((x) => (
          <Choice key={x.name} on={screen?.name === x.name && !editing} onPick={() => use(x)}>
            {x.name}
          </Choice>
        ))}
        <Choice on={editing} onPick={() => edit()}>
          <Ico n="plus" s={16} /> Build your own
        </Choice>
      </Seg>
      {editing ? (
        <section className="panel make">
          <h3>Show stocks where all of these are true</h3>
          {rules.map((r, i) => (
            <div key={i} className="rule">
              <Pick
                label={'Condition ' + (i + 1)}
                value={r.f}
                onChange={(f) => set(i, { f: f as Field })}
                options={FIELDS.map((f) => [f[0], f[1]])}
              />
              <Pick
                label="Above or below"
                value={r.above ? '1' : '0'}
                onChange={(x) => set(i, { above: x === '1' })}
                options={[
                  ['1', 'is above'],
                  ['0', 'is below'],
                ]}
              />
              <span className="num">
                <Num label="Value" hidden step="any" value={r.v} onChange={(v) => set(i, { v })} />
                {unit(r.f)}
              </span>
              <Button kind="icon" label={'Remove condition ' + (i + 1)} onClick={() => cut(i)}>
                <Ico n="trash" s={18} />
              </Button>
            </div>
          ))}
          <div className="acts">
            <Button onClick={() => setRules([...rules, { f: 'vol', above: true, v: 1.5 }])}>
              <Ico n="plus" s={18} /> Add condition
            </Button>
            <Words label="Name for this screen" placeholder="Name it to save" max={28} value={title} onChange={setTitle} />
            <Button kind="main" disabled={!rules.length} onClick={save}>
              Save screen
            </Button>
            {screen?.own && (
              <Button kind="link" onClick={() => remove()}>
                Delete this screen
              </Button>
            )}
          </div>
        </section>
      ) : x ? (
        <p className="soft">
          {say(x)}.{' '}
          <Button kind="link" onClick={() => edit()}>
            Change
          </Button>
        </p>
      ) : null}
      <div className="panel wrap">
        <table>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.k} className={cx(c.c)} aria-sort={sort === c.k ? (down ? 'descending' : 'ascending') : undefined}>
                  <button title={c.tip} onClick={() => by(c.k)}>
                    {c.n}
                    {sort === c.k ? (down ? ' ↓' : ' ↑') : ''}
                  </button>
                </th>
              ))}
              <th>
                <span className="vh">Watchlist</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {view.slice(0, more).map((r) => (
              <tr key={r.symbol} onClick={(e) => (e.target as Element).closest('button') || api.go('stock', r.symbol)}>
                <td className="n">
                  <a href={'#/stock/' + encodeURIComponent(r.symbol)}>{r.symbol}</a>
                  <small>
                    {r.name} {r.full && r.fresh === 'old' && <Tag f="old" at={r.at} />}
                  </small>
                </td>
                <td>
                  <Flash v={r.ltp} className="px">
                    {price(r.ltp)}
                  </Flash>
                </td>
                <td>
                  <span className={cx('chg', r.chg > 0 && 'up', r.chg < 0 && 'dn')}>{signed(r.chg)}%</span>
                </td>
                <td>{r.full ? r.vol.toFixed(1) + '×' : ''}</td>
                <td className="w">{crore(r.turn)}</td>
                <td className="w">{r.full ? signed(r.gap) + '%' : ''}</td>
                <td className="w">
                  {r.full && (
                    <span className="rng" title={'At ' + r.rng.toFixed(0) + '% of today’s range'}>
                      <i style={{ left: `${clamp(r.rng)}%` }} />
                    </span>
                  )}
                </td>
                <td className="w x">{r.full ? r.rsi : ''}</td>
                <td className="w x">{r.full ? signed(r.vw) + '%' : ''}</td>
                <td className={cx('w', r.score > 20 && 'up', r.score < -20 && 'dn')}>{r.full ? signed(r.score, 0) : ''}</td>
                <td>
                  <Button
                    kind="icon"
                    className={cx(starred.has(r.symbol) && 'on')}
                    pressed={starred.has(r.symbol)}
                    label={r.symbol + ' in watchlist'}
                    onClick={() => star(r.symbol)}
                  >
                    <Ico className={cx(starred.has(r.symbol) && 'fill')} n="star" s={19} />
                  </Button>
                </td>
              </tr>
            ))}
            {view.slice(0, more).length === 0 && (
              <tr>
                <td className="empty" colSpan={11}>
                  {only === 'watch'
                    ? 'Your watchlist is empty. Tap the star next to a stock to add it.'
                    : 'No stock fits this right now. Loosen a condition, or check again later.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {view.length > more && <Button onClick={() => setMore(more + 100)}>Show more of {view.length}</Button>}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Chain, OptionsView, cx, day, errorText, price, rupees, signed, api as store, useApi } from '../api';
import { Button, Choice, Notice, Num, Pick, Seg } from '../design/kit';
import { bill } from '../engine/charges';
import { cdf, value, yearsTo } from '../engine/options';
import { useLoop } from '../hooks';
import { Find } from '../parts/Find';
import { Ico } from '../parts/Parts';
import { Ask, TradeCheck } from '../parts/Safety';
import './Strategy.css';

interface Leg {
  dir: 1 | -1;
  lots: number;
  strike: number;
  call: boolean;
}

type Make = (a: number, k: number) => [1 | -1, boolean, number][];

const PLANS: { name: string; view: 'Up' | 'Down' | 'Big move' | 'Calm'; make: Make; shape: string }[] = [
  { name: 'Long call', view: 'Up', make: (a) => [[1, true, a]], shape: 'M2 18H18L38 3' },
  {
    name: 'Bull call spread',
    view: 'Up',
    make: (a, k) => [
      [1, true, a],
      [-1, true, a + k],
    ],
    shape: 'M2 18H14L26 5H38',
  },
  {
    name: 'Bull put spread',
    view: 'Up',
    make: (a, k) => [
      [-1, false, a],
      [1, false, a - k],
    ],
    shape: 'M2 19H12L24 7H38',
  },
  { name: 'Long put', view: 'Down', make: (a) => [[1, false, a]], shape: 'M2 3 22 18H38' },
  {
    name: 'Bear put spread',
    view: 'Down',
    make: (a, k) => [
      [1, false, a],
      [-1, false, a - k],
    ],
    shape: 'M2 5H14L26 18H38',
  },
  {
    name: 'Bear call spread',
    view: 'Down',
    make: (a, k) => [
      [-1, true, a],
      [1, true, a + k],
    ],
    shape: 'M2 7H16L28 19H38',
  },
  {
    name: 'Long straddle',
    view: 'Big move',
    make: (a) => [
      [1, true, a],
      [1, false, a],
    ],
    shape: 'M2 3 20 19 38 3',
  },
  {
    name: 'Long strangle',
    view: 'Big move',
    make: (a, k) => [
      [1, true, a + k],
      [1, false, a - k],
    ],
    shape: 'M2 3 14 18H26L38 3',
  },
  {
    name: 'Iron condor',
    view: 'Calm',
    make: (a, k) => [
      [-1, false, a - k],
      [1, false, a - 2 * k],
      [-1, true, a + k],
      [1, true, a + 2 * k],
    ],
    shape: 'M2 19H8L15 5H25L32 19H38',
  },
  {
    name: 'Iron butterfly',
    view: 'Calm',
    make: (a, k) => [
      [-1, true, a],
      [-1, false, a],
      [1, true, a + 2 * k],
      [1, false, a - 2 * k],
    ],
    shape: 'M2 19H9L20 3 31 19H38',
  },
  {
    name: 'Short strangle',
    view: 'Calm',
    make: (a, k) => [
      [-1, true, a + k],
      [-1, false, a - k],
    ],
    shape: 'M2 19 13 5H27L38 19',
  },
];

const VIEWS = ['Up', 'Down', 'Big move', 'Calm'] as const,
  W = 800,
  H = 300;

export function Strategy() {
  const api = useApi();
  const p0 = (v: number) => Math.round(v).toLocaleString('en-IN');
  const quick = ['NIFTY', 'BANKNIFTY', 'FINNIFTY'];
  const [sym, setSym] = useState(() =>
    api.snap!.rows.some((r) => r.symbol === api.symbol && r.fno) || ['BANKNIFTY', 'FINNIFTY'].includes(api.symbol) ? api.symbol : 'NIFTY',
  );
  const [expiry, setExpiry] = useState('');
  const [o, setO] = useState<Chain | null>(null);
  const [error, setError] = useState('');
  const [mood, setMood] = useState<(typeof VIEWS)[number]>('Up');
  const [name, setName] = useState('Bull call spread');
  const [legs, setLegs] = useState<Leg[]>([]);
  const [at, setAt] = useState<number | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [sl, setSl] = useState<number | null>(null);
  const [tp, setTp] = useState<number | null>(null);
  const [said, setSaid] = useState('');
  /** The stock and expiry the legs were built for. */
  const shownExpiry = useRef('');
  const plans = PLANS.filter((x) => x.view === mood);
  const spot = api.rows.get(sym)?.ltp ?? o?.spot ?? 0;
  const lots = (v: number) => Math.min(50, Math.max(1, Math.round(v) || 1));
  const evens = (a: number[]) => a.map(p0).join(' and ');
  const calc = useMemo(() => {
    const S = spot;
    if (!o || !legs.length || !S) return null;
    const q = legs.map((l) => ({ ...l, n: l.dir * l.lots * o.lot, x: quote(l) }));
    if (q.some((l) => !l.x?.ltp)) return null;
    const t = yearsTo(o.expiry, Date.parse(api.snap!.now + 'Z')),
      iv = (o.iv || 15) / 100,
      sd = iv * Math.sqrt(t),
      end = (s: number) => q.reduce((a, l) => a + l.n * (Math.max(0, l.call ? s - l.strike : l.strike - s) - l.x!.ltp), 0),
      now = (s: number) => q.reduce((a, l) => a + l.n * (value(s, l.strike, t, (l.x!.iv || o.iv || 15) / 100, l.call).px - l.x!.ltp), 0);
    const far = Math.max(2.6 * sd, 0.03, ...legs.map((l) => Math.abs(l.strike / S - 1) * 1.35)),
      a = S * (1 - far),
      b = S * (1 + far),
      ks = [...new Set(legs.map((l) => l.strike))].sort((x, y) => x - y),
      grid = [...Array.from({ length: 121 }, (_, i) => a + ((b - a) * i) / 120), ...ks].sort((x, y) => x - y),
      e = grid.map(end),
      n = grid.map(now);
    const calls = q.reduce((s, l) => s + (l.call ? l.n : 0), 0),
      pts = [0, ...ks].map(end),
      maxUp = calls > 0 ? null : Math.max(...pts),
      maxDown = calls < 0 ? null : Math.min(...pts);
    // Break-evens: the payoff is straight between strikes, so each crossing is exact
    const evens: number[] = [],
      w = [0, ...ks, ks.at(-1)! * 3];
    for (let i = 1; i < w.length; i++) {
      const u = end(w[i - 1]),
        v = end(w[i]);
      if (u * v < 0) evens.push(w[i - 1] + ((w[i] - w[i - 1]) * -u) / (v - u));
    }
    const below = (s: number) => cdf((Math.log(s / S) - (0.065 - (iv * iv) / 2) * t) / sd),
      cut = [...evens].sort((x, y) => x - y);
    let chance = 0,
      prev = 0;
    for (const c of [...cut, Infinity]) {
      const mid = c === Infinity ? (cut.at(-1) ?? S) * 1.5 : prev ? (prev + c) / 2 : c * 0.5,
        cum = c === Infinity ? 1 : below(c);
      if (end(mid) > 0) chance += cum - (prev ? below(prev) : 0);
      prev = c;
    }
    const lim = Math.max(...e.map(Math.abs), 1),
      top = Math.max(0, ...e, ...n),
      bot = Math.min(0, ...e, ...n),
      hi = top + lim * 0.12,
      lo = bot - lim * 0.12,
      x = (s: number) => Math.min(W, Math.max(0, ((s - a) / (b - a)) * W)),
      y = (v: number) => ((hi - v) / (hi - lo)) * H,
      zero = y(0),
      path = (v: number[]) => v.map((k, i) => `${i ? 'L' : 'M'}${x(grid[i]).toFixed(1)} ${y(k).toFixed(1)}`).join(''),
      area = (f: (v: number) => number) =>
        `M0 ${zero}` + e.map((k, i) => `L${x(grid[i]).toFixed(1)} ${y(f(k)).toFixed(1)}`).join('') + `L${W} ${zero}Z`;
    const g = q.reduce(
        (s, l) => {
          const v = value(S, l.strike, t, (l.x!.iv || o.iv || 15) / 100, l.call);
          return { d: s.d + l.n * v.delta, th: s.th + l.n * v.theta };
        },
        { d: 0, th: 0 },
      ),
      cost = q.reduce((s, l) => {
        const v = l.x!.ltp * Math.abs(l.n);
        return s + bill('OPT', v, v).total;
      }, 0);
    return {
      a,
      b,
      x,
      y,
      zero,
      end: path(e),
      today: path(n),
      gain: area((v) => Math.max(0, v)),
      loss: area((v) => Math.min(0, v)),
      evens: cut,
      maxUp,
      maxDown,
      chance: Math.min(99, Math.max(1, chance * 100)),
      net: -q.reduce((s, l) => s + l.n * l.x!.ltp, 0),
      delta: g.d,
      theta: g.th,
      cost,
      lo1: S * Math.exp(-sd),
      hi1: S * Math.exp(sd),
      endAt: end,
      nowAt: now,
    };
  }, [o, spot, legs, api.snap]);
  const hit = useMemo(() => {
    const c = calc,
      f = at;
    if (!c || f === null) return null;
    const s = c.a + (c.b - c.a) * f;
    return { s, x: f * W, left: Math.min(86, Math.max(14, f * 100)), end: c.endAt(s), now: c.nowAt(s), move: (s / spot - 1) * 100 };
  }, [calc, at, spot]);
  const label = useMemo(() => {
    const c = calc;
    if (!c) return '';
    return `Profit at expiry from ${p0(c.a)} to ${p0(c.b)}. Break-even at ${evens(c.evens)}. Best ${c.maxUp === null ? 'unlimited' : rupees(c.maxUp)}, worst ${c.maxDown === null ? 'unlimited' : rupees(c.maxDown)}.`;
  }, [calc]);
  useEffect(() => {
    setO(null);
    setExpiry('');
    setLegs([]);
    setSaid('');
  }, [sym]);
  useLoop(
    async (on) => {
      let part = false;
      if (!document.hidden)
        try {
          const v = await api.call<OptionsView>('options', sym, expiry || undefined);
          if (!on()) return null;
          setError('');
          if (v.empty) {
            setError(`${sym} has no options.`);
            return null;
          }
          setO(v);
          part = v.loaded < v.want;
          if (shownExpiry.current !== sym + v.expiry) {
            shownExpiry.current = sym + v.expiry;
            choose(name, v);
          }
        } catch (e) {
          if (on()) setError(errorText(e));
        }
      return part ? 700 : store.snap!.open ? 6000 : 60000;
    },
    [sym, expiry],
  );
  function pickMood(v: (typeof VIEWS)[number]) {
    setMood(v);
    if (!PLANS.some((x) => x.name === name && x.view === v)) choose(PLANS.find((x) => x.view === v)!.name);
  }
  function quote(l: Leg) {
    const r = o?.rows.find((x) => x.strike === l.strike);
    return l.call ? r?.call : r?.put;
  }

  function choose(n: string, chain = o) {
    setName(n);
    setSaid('');
    const x = PLANS.find((q) => q.name === n);
    if (!chain || !x || chain.rows.length < 5) return;
    const S = spot || chain.spot,
      a = chain.rows.reduce((b, r, i) => (Math.abs(r.strike - S) < Math.abs(chain.rows[b].strike - S) ? i : b), 0),
      step = chain.rows[1].strike - chain.rows[0].strike,
      room = Math.min(a, chain.rows.length - 1 - a),
      k = Math.max(1, Math.min(Math.floor(room / 2) || 1, Math.round((S * Math.max(chain.movePct, chain.usualPct, 0.8)) / 200 / step)));
    setLegs(
      x
        .make(a, k)
        .map(([dir, call, i]) => ({ dir, call, lots: 1, strike: chain.rows[Math.min(chain.rows.length - 1, Math.max(0, i))].strike })),
    );
  }

  function set(i: number, x: Partial<Leg>) {
    setName('Your own mix');
    setLegs((l) => l.map((q, k) => (k === i ? { ...q, ...x } : q)));
  }

  function cut(i: number) {
    setName('Your own mix');
    setLegs((l) => l.filter((_, k) => k !== i));
  }

  function add() {
    setName('Your own mix');
    setLegs((l) => [...l, { dir: 1, lots: 1, call: true, strike: o!.atm || o!.rows[8].strike }]);
  }

  function move(e: React.PointerEvent<HTMLDivElement>) {
    const b = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)));
  }

  /** Every paper trade goes through the check first. */
  function take(stop: number, target: number) {
    const args = [sym, o!.expiry, name === 'Your own mix' ? 'custom strategy' : name.toLowerCase(), legs, stop, target];
    setSaid('');
    setAsk({ check: ['checkStrategy', ...args], take: ['takeStrategy', ...args] });
  }
  const s = api.snap!;
  const c = calc;
  const b = s.day.block;
  const h = hit;
  return (
    <div className="part c-strategy">
      <TradeCheck
        ask={ask}
        onDone={(ok) => {
          setAsk(null);
          if (ok) setSaid('Added to your journal.');
        }}
      />
      <div className="head">
        <div>
          <h2>
            {name} on {sym}
          </h2>
          <p className="soft">
            {o && (
              <>
                {' '}
                {sym} is at {price(spot)}. One lot is {o.lot.toLocaleString('en-IN')}.{' '}
              </>
            )}{' '}
            See what a trade can make and lose before you take it.
          </p>
        </div>
        <div className="pick">
          <Seg label="Index">
            {quick.map((x) => (
              <Choice key={x} on={sym === x} onPick={() => setSym(x)}>
                {x}
              </Choice>
            ))}
          </Seg>
          <Find hint="Any F&O stock" fnoOnly={true} onPick={(e) => setSym(e)} />
        </div>
      </div>
      {error && <Notice>{error}</Notice>}
      {o ? (
        <>
          <div className="row">
            <Seg label="I expect the price to">
              {VIEWS.map((v) => (
                <Choice key={v} on={mood === v} onPick={() => pickMood(v)}>
                  {v}
                </Choice>
              ))}
            </Seg>
            <Seg label="Expiry">
              {o.expiries.map((e) => (
                <Choice key={e} on={o.expiry === e} onPick={() => setExpiry(e)}>
                  {day(e)}
                </Choice>
              ))}
            </Seg>
          </div>
          <div className="plans">
            {plans.map((x) => (
              <button key={x.name} aria-pressed={name === x.name} onClick={() => choose(x.name)}>
                <svg viewBox="0 0 40 22" aria-hidden="true">
                  <line x1="0" x2="40" y1="12" y2="12" />
                  <path d={x.shape} />
                </svg>
                {x.name}
              </button>
            ))}
          </div>
          <div className="cols">
            <section className="panel">
              {c ? (
                <>
                  <div className="nums">
                    <div>
                      <span>Most you can make</span>
                      <b className="up">{c.maxUp === null ? 'No limit' : rupees(c.maxUp)}</b>
                    </div>
                    <div>
                      <span>Most you can lose</span>
                      <b className="dn">{c.maxDown === null ? 'No limit' : rupees(-c.maxDown)}</b>
                    </div>
                    <div>
                      <span>Chance of any profit</span>
                      <b>{c.chance.toFixed(0)}%</b>
                    </div>
                    <div>
                      <span>{c.net < 0 ? 'You pay' : 'You receive'}</span>
                      <b>{rupees(Math.abs(c.net))}</b>
                    </div>
                  </div>
                  <div className="plot" onPointerMove={(e) => move(e)} onPointerDown={(e) => move(e)} onPointerLeave={() => setAt(null)}>
                    <svg preserveAspectRatio="none" role="img" viewBox={'0 0 ' + W + ' ' + H} aria-label={label}>
                      <rect className="exp" y="0" height={H} x={c.x(c.lo1)} width={c.x(c.hi1) - c.x(c.lo1)} />
                      <path className="g" d={c.gain} />
                      <path className="l" d={c.loss} />
                      <line className="z" x1="0" x2={W} y1={c.zero} y2={c.zero} />
                      <path className="now" d={c.today} />
                      <path className="end" d={c.end} />
                      <line className="spot" y1="0" x1={c.x(spot)} x2={c.x(spot)} y2={H} />
                      {h && <line className="cur" y1="0" x1={h.x} x2={h.x} y2={H} />}
                    </svg>
                    {c.evens.map((b) => (
                      <span key={b} className="be" style={{ left: `${c.x(b) / 8}%`, top: `${(c.zero / H) * 100}%` }}>
                        {p0(b)}
                      </span>
                    ))}
                    {h && (
                      <div className="tip" style={{ left: `${h.left}%` }}>
                        <b>{p0(h.s)}</b>
                        <span>({signed(h.move, 1)}%)</span>
                        <br />
                        At expiry <b className={cx(h.end > 0 && 'up', h.end < 0 && 'dn')}>{rupees(h.end)}</b>
                        <br />
                        Today <b className={cx(h.now > 0 && 'up', h.now < 0 && 'dn')}>{rupees(h.now)}</b>
                      </div>
                    )}
                  </div>
                  <div className="axis">
                    <span>{p0(c.a)}</span>
                    <span>Now {p0(spot)}</span>
                    <span>{p0(c.b)}</span>
                  </div>
                  <p className="key">
                    <i className="k1" /> At expiry <i className="k2" /> Today <i className="k3" /> Where options expect it to stay, two
                    times out of three
                  </p>
                  <p>
                    {c.evens.length ? 'You break even at ' + evens(c.evens) + '.' : 'There is no break-even point in reach.'} Each day that
                    passes {c.theta < 0 ? 'costs' : 'earns'} you about {rupees(Math.abs(c.theta))}. A 1% rise now would{' '}
                    {c.delta < 0 ? 'cost' : 'make'} you about {rupees(Math.abs((c.delta * spot) / 100))}. Charges for buying and selling are
                    about {rupees(c.cost)}.
                  </p>
                  {c.maxDown === null && (
                    <Notice>
                      This can lose far more than you put in, because an option is sold without protection. Your broker will also block a
                      large margin.
                    </Notice>
                  )}
                </>
              ) : (
                <p className="empty">
                  Loading option prices, {o.loaded} of {o.want}…
                </p>
              )}
            </section>
            <section className="panel legs">
              <h3>Legs</h3>
              {legs.map((l, i) => (
                <div key={i} className="leg">
                  <Button
                    kind={l.dir > 0 ? 'buy' : 'sell'}
                    label={(l.dir > 0 ? 'Buy' : 'Sell') + ', tap to switch'}
                    onClick={() => set(i, { dir: l.dir > 0 ? -1 : 1 })}
                  >
                    {l.dir > 0 ? 'Buy' : 'Sell'}
                  </Button>
                  <Pick
                    label="Strike"
                    value={String(l.strike)}
                    onChange={(x) => set(i, { strike: +x })}
                    options={o.rows.map((r) => [String(r.strike), String(r.strike)])}
                  />
                  <Pick
                    label="Call or put"
                    value={l.call ? 'C' : 'P'}
                    onChange={(x) => set(i, { call: x === 'C' })}
                    options={[
                      ['C', 'Call'],
                      ['P', 'Put'],
                    ]}
                  />
                  <Num label="Lots" hidden min={1} max={50} value={l.lots} onChange={(v) => set(i, { lots: lots(v) })} />
                  <span className="px">
                    <span className="m">lot{l.lots === 1 ? '' : 's'} at </span>
                    {quote(l) ? price(quote(l)!.ltp) : '…'}
                  </span>
                  <Button kind="icon" label="Remove leg" onClick={() => cut(i)}>
                    <Ico n="trash" s={18} />
                  </Button>
                </div>
              ))}
              <Button disabled={legs.length >= 6} onClick={() => add()}>
                <Ico n="plus" s={18} /> Add leg
              </Button>
              <h3 className="gap">Paper trade it</h3>
              <p className="soft sm">All legs open at the last price. It runs until you close it or its expiry day at 15:15.</p>
              <div className="two">
                <Num label="Close at a loss of ₹" min={0} placeholder="No stop" value={sl} onChange={setSl} />
                <Num label="Close at a profit of ₹" min={0} placeholder="No target" value={tp} onChange={setTp} />
              </div>
              <Button kind="main" disabled={!calc} onClick={() => take(sl || 0, tp || 0)}>
                Paper trade {legs.length} leg{legs.length === 1 ? '' : 's'}
              </Button>
              {said && (
                <p className="up" role="status">
                  {said} <a href="#/trades">Open journal</a>
                </p>
              )}
              {b && <Notice>{b}</Notice>}
            </section>
          </div>
        </>
      ) : !error ? (
        <div className="sk" style={{ height: '420px' }} />
      ) : null}
    </div>
  );
}

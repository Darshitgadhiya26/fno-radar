import { useEffect, useMemo, useRef, useState } from 'react';
import { LongRow, LongView, ShareView, cx, day, errorText, price, rupees, signed, useApi } from '../api';
import { Button, Notice, Num, Pick, Seg, Words } from '../design/kit';
import { useCall } from '../hooks';
import { Bells, CallLog, IdeaCard, Locked, Outside, Reading, money } from '../parts/Idea';
import { Ico } from '../parts/Parts';
import './Ideas.css';
import './Long.css';

type Call = LongRow['call'];
const TONE: Record<Call | 'SELL', string> = { BUY: 'good', HOLD: 'mid', AVOID: 'bad', SELL: 'bad', 'NO DATA': 'off' };
const Chip = ({ of }: { of: Call | 'SELL' }) => <span className={cx('chip', TONE[of])}>{of}</span>;
type Ready = Extract<Exclude<LongView, { locked: true }>, { ready: true }>;

/** Shares for months to years, judged by results, strength, price trend, value, news and owners. */
export function Long() {
  const { value: v, load } = useCall<LongView>('long', [], 5000);
  const [look, setLook] = useState('');
  const top = useRef<HTMLDivElement>(null);
  const [only, setOnly] = useState<'' | Call>('');
  const [sector, setSector] = useState('');
  const [text, setText] = useState('');
  const [more, setMore] = useState(30);
  const rows = v && !v.locked && v.ready ? v.rows : null;
  const list = useMemo(() => {
    const q = text.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) =>
        (!only || r.call === only) &&
        (!sector || r.sector === sector) &&
        (!q || r.symbol.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)),
    );
  }, [rows, only, sector, text]);
  useEffect(() => {
    if (look) top.current?.scrollIntoView({ block: 'start' });
  }, [look]);
  if (!v) return <p className="soft">Loading…</p>;
  if (v.locked) return <Locked what="Long term" />;
  if (!v.ready) return <Reading v={v} />;
  const buys = v.rows.filter((r) => r.call === 'BUY');
  const known = v.rows.filter((r) => r.call !== 'NO DATA').length;
  const sell = v.mine.filter((m) => m.call === 'SELL');
  const count = (c: Call) => v.rows.filter((r) => r.call === c).length;
  return (
    <div className="part c-ideas">
      <div className="lead">
        <h2>
          {!v.token
            ? 'Add your free Upstox token to judge companies'
            : !known
              ? 'Reading company results'
              : buys.length
                ? `${buys.length} of ${known} companies pass every check`
                : `None of ${known} companies passes every check today`}
        </h2>
        {!v.token ? (
          <p>
            Results, debts, news and owners come with the token. Until then this page only knows prices, and prices alone are no reason to
            buy a company. <a href="#/settings">Open Settings</a>.
          </p>
        ) : (
          <p>
            For a holding time of 1 to 3 years. Worked out from company results, debts, price trend, value, news of 7 days and owners.
            {v.have < v.of && ` ${v.have} of ${v.of} companies are read so far. The rest follow in the background.`}
          </p>
        )}
        {v.problem && <Notice>{v.problem}</Notice>}
        <p className="soft sm">
          The points measure the quality of a company, not the chance of profit. In the test, the price rule behind the trend part has made
          no money after costs since April 2024. Exit prices are careful estimates. Nobody knows the price of next year.
        </p>
      </div>
      <div ref={top} className="anchor" />
      {look && <CompanyPanel key={look} symbol={look} onClose={() => setLook('')} />}
      {buys.length > 0 && (
        <section className="group">
          <h3>Buy</h3>
          <div className="cards">
            {buys.slice(0, 12).map((r) => (
              <BuyCard key={r.symbol} r={r} onLook={() => setLook(r.symbol)} />
            ))}
          </div>
        </section>
      )}
      <MyShares v={v} sell={sell.length} onChange={load} onLook={setLook} />
      <section className="panel all">
        <h3>All companies</h3>
        <div className="tools">
          <Seg label="Call" chips>
            {(['', 'BUY', 'HOLD', 'AVOID', 'NO DATA'] as const).map((c) => (
              <Button key={c} pressed={only === c} onClick={() => setOnly(c)}>
                {c ? `${c} ${count(c)}` : `All ${v.rows.length}`}
              </Button>
            ))}
          </Seg>
          <Pick
            label="Sector"
            value={sector}
            onChange={setSector}
            options={[['', 'Every sector'], ...[...new Set(v.rows.map((r) => r.sector))].sort().map((s) => [s, s] as [string, string])]}
          />
          <Words label="Find a company" placeholder="Find a company" value={text} onChange={setText} />
        </div>
        <ul className="rows">
          {list.slice(0, more).map((r) => (
            <li key={r.symbol}>
              <button onClick={() => setLook(r.symbol)} aria-label={`${r.symbol}, ${r.call}, open the details`}>
                <Chip of={r.call} />
                <span className="who">
                  <b>{r.symbol}</b>
                  <small>
                    {r.name}, {r.sector}
                  </small>
                </span>
                <span className="pts">
                  {r.call !== 'NO DATA' && (
                    <>
                      <b>{r.score}</b>
                      <small>of 100</small>
                    </>
                  )}
                </span>
                <span className="bars" aria-hidden="true">
                  {r.parts.map((p) => (
                    <i key={p.name} title={p.name} className={cx(!p.of && 'none')}>
                      <u style={{ height: `${p.of ? Math.max(6, (100 * p.got) / p.of) : 0}%` }} />
                    </i>
                  ))}
                </span>
                <span className="px">
                  {price(r.ltp)}
                  <small className={cx(r.chg6 > 0 && 'up', r.chg6 < 0 && 'dn')}>{signed(r.chg6, 0)}% in 6 months</small>
                </span>
                <Ico n="chev" s={18} />
              </button>
            </li>
          ))}
        </ul>
        {!list.length && <p className="soft">No company fits these filters.</p>}
        {list.length > more && <Button onClick={() => setMore(more + 60)}>Show more</Button>}
        <p className="soft sm">
          Six bars: results, strength, price trend, value, news, owners. Only the largest shares, which have futures and options.
        </p>
      </section>
      <CallLog book={v.record} long />
    </div>
  );
}

function BuyCard({ r, onLook }: { r: LongRow; onLook: () => void }) {
  const api = useApi();
  const p = r.plan!;
  return (
    <IdeaCard
      symbol={r.symbol}
      name={`${r.name}, ${r.sector}`}
      dir={1}
      step={p.inside ? { text: 'Buy in parts', tone: 'go' } : { text: 'Wait for the buy range', tone: 'wait' }}
      lo={p.lo}
      hi={p.hi}
      x1={p.x1}
      x2={p.x2}
      stop={p.stop}
      ltp={r.ltp}
      seen={r.seen}
      close={r.close}
      rating={r.score}
      facts={r.parts
        .filter((x) => x.of > 0)
        .map((x) => ({
          text: `${x.name}: ${Math.round((100 * x.got) / x.of)} of 100`,
          side: x.got / x.of >= 0.6 ? 1 : x.got / x.of < 0.4 ? -1 : 0,
        }))}
      size={
        !api.snap!.capital ? (
          <p>
            <a href="#/risk">Type your capital</a> to see how many shares fit.
          </p>
        ) : r.fit && r.fit.qty > 0 ? (
          <p>
            <b>{r.fit.qty.toLocaleString('en-IN')} shares</b> for {rupees(r.fit.money)}, at most a tenth of your capital and 1% of it at
            risk: {money(r.fit.loss, r.fit.gain)}.
          </p>
        ) : (
          <p>One share is too much for your risk limit.</p>
        )
      }
      more={
        <ul className="how">
          {p.how.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      }
    >
      <Button onClick={onLook}>Results and news</Button>
      <Bells symbol={r.symbol} at={[p.x1, p.x2, p.stop]} />
    </IdeaCard>
  );
}

function MyShares({ v, sell, onChange, onLook }: { v: Ready; sell: number; onChange: () => Promise<void>; onLook: (s: string) => void }) {
  const api = useApi();
  const [add, setAdd] = useState(false);
  const [symbol, setSymbol] = useState('');
  const [qty, setQty] = useState<number | null>(null);
  const [paid, setPaid] = useState<number | null>(null);
  const [bad, setBad] = useState('');
  async function act(name: string, ...args: unknown[]) {
    try {
      await api.call(name, ...args);
      setBad('');
      setAdd(false);
      setSymbol('');
      setQty(null);
      setPaid(null);
      await onChange();
    } catch (e) {
      setBad(errorText(e));
    }
  }
  const options = v.rows.map((r) => [r.symbol, r.symbol] as [string, string]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return (
    <section className="panel mine">
      <h3>Shares you own{sell > 0 && `, ${sell} to sell`}</h3>
      {!v.mine.length && !add && <p className="soft">Add the shares you hold. The app then says every day: hold, or sell, and why.</p>}
      {v.mine.length > 0 && (
        <ul className="rows">
          {v.mine.map((m) => (
            <li key={m.id}>
              <button onClick={() => onLook(m.symbol)}>
                <Chip of={m.call} />
                <span className="who">
                  <b>{m.symbol}</b>
                  <small>
                    {m.qty.toLocaleString('en-IN')} at {price(m.price)}
                  </small>
                </span>
                <span className="px">
                  {price(m.ltp)}
                  <small className={cx(m.pct > 0 && 'up', m.pct < 0 && 'dn')}>
                    {rupees(m.gain)}, {signed(m.pct, 1)}%
                  </small>
                </span>
              </button>
              <p>
                {m.why}
                <Button kind="icon" label={`Remove ${m.symbol}`} onClick={() => void act('dropOwn', m.id)}>
                  <Ico n="trash" s={18} />
                </Button>
              </p>
            </li>
          ))}
        </ul>
      )}
      {add ? (
        <form
          className="add"
          onSubmit={(e) => {
            e.preventDefault();
            void act('addOwn', symbol, qty, paid);
          }}
        >
          <Pick label="Share" value={symbol} onChange={setSymbol} options={[['', 'Choose a share'], ...options]} />
          <Num label="How many" value={qty} onChange={setQty} step={1} min={1} />
          <Num label="Price you paid, ₹" value={paid} onChange={setPaid} step={0.05} min={0} />
          <Button kind="main">Add</Button>
          <Button kind="link" onClick={() => setAdd(false)}>
            Cancel
          </Button>
        </form>
      ) : (
        <p>
          <Button onClick={() => setAdd(true)}>Add a share you own</Button>
        </p>
      )}
      {bad && <Notice>{bad}</Notice>}
      <p className="soft sm">Kept in this browser only.</p>
    </section>
  );
}

const OWNER: Record<string, string> = {
  promoters: 'Promoters',
  fii: 'Foreign funds',
  mutual_funds: 'Mutual funds',
  other_dii: 'Other Indian funds',
  retail_and_other: 'Public',
  others: 'Others',
};
const crore = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')} cr`;

/** Results as columns, oldest on the left. */
function Columns({ title, data }: { title: string; data: { period: string; value: number }[] }) {
  if (data.length < 2) return null;
  const a = [...data].slice(0, 6).reverse();
  const top = Math.max(...a.map((x) => Math.abs(x.value))) || 1;
  return (
    <figure className="cols">
      <figcaption>{title}</figcaption>
      <div>
        {a.map((x) => (
          <span key={x.period}>
            <b>{crore(x.value)}</b>
            <i className={cx(x.value < 0 && 'neg')} style={{ height: `${Math.max(3, (70 * Math.abs(x.value)) / top)}px` }} />
            <small>{x.period.replace(/ 20(?=\d\d$)/, ' ')}</small>
          </span>
        ))}
      </div>
    </figure>
  );
}

function CompanyPanel({ symbol, onClose }: { symbol: string; onClose: () => void }) {
  const { value: v, error } = useCall<ShareView>('share', [symbol], 15000);
  if (error) return <Notice>{error}</Notice>;
  if (!v) return <p className="soft">Loading…</p>;
  if (v.locked) return null;
  const d = v.verdict;
  const line = v.price;
  const lo = Math.min(...line);
  const hi = Math.max(...line);
  return (
    <section className="panel part c-company" aria-label={v.name}>
      <header>
        <Chip of={d.call} />
        <h3>
          <a href={'#/stock/' + encodeURIComponent(v.symbol)}>{v.symbol}</a>
          <small>
            {v.name}, {v.sector}
          </small>
        </h3>
        <b className="now">{price(v.ltp)}</b>
        <Button kind="icon" label="Close" onClick={onClose}>
          <Ico n="close" />
        </Button>
      </header>
      {d.blocks.map((b) => (
        <p key={b}>{b}</p>
      ))}
      {d.plan && (
        <p>
          Buy between <b>{price(d.plan.lo)}</b> and <b>{price(d.plan.hi)}</b>. Exit price 1 <b className="up">{price(d.plan.x1)}</b>, exit
          price 2 <b className="up">{price(d.plan.x2)}</b>, stop loss <b className="dn">{price(d.plan.stop)}</b> on a weekly close.
        </p>
      )}
      {line.length > 10 && (
        <svg
          className="line"
          viewBox="0 0 300 60"
          preserveAspectRatio="none"
          role="img"
          aria-label={`Price of the last two years, from ${price(line[0])} to ${price(line.at(-1)!)}`}
        >
          <polyline
            fill="none"
            stroke="var(--brand)"
            strokeWidth="1.6"
            vectorEffect="non-scaling-stroke"
            points={line.map((p, i) => `${(300 * i) / (line.length - 1)},${57 - (54 * (p - lo)) / (hi - lo || 1)}`).join(' ')}
          />
        </svg>
      )}
      <div className="parts">
        {d.parts.map((p) => (
          <div key={p.name}>
            <h4>
              {p.name}
              <span>{p.of ? `${Math.round(p.got)} of ${p.of}` : 'No data'}</span>
            </h4>
            <i>
              <u style={{ width: `${p.of ? (100 * p.got) / p.of : 0}%` }} />
            </i>
            <ul>
              {p.lines.map((l) => (
                <li key={l.text} className={l.side > 0 ? 'good' : l.side < 0 ? 'poor' : ''}>
                  {l.text}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="charts">
        <Columns title="Sales, by quarter" data={v.qSales} />
        <Columns title="Net profit, by quarter" data={v.qProfit} />
        <Columns title="Sales, by year" data={v.sales} />
        <Columns title="Net profit, by year" data={v.profit} />
      </div>
      {Object.values(v.owners).some((a) => a.length > 0) && (
        <div>
          <h4>Who owns it</h4>
          <p>
            {Object.entries(v.owners)
              .filter(([, a]) => a.length)
              .map(([k, a]) => `${OWNER[k] ?? k.replace(/_/g, ' ')} ${a[0].value.toFixed(1)}%`)
              .join(', ')}
            .
          </p>
        </div>
      )}
      {v.news.length > 0 && (
        <div>
          <h4>News of 7 days</h4>
          <ul className="newslist">
            {v.news.map((n) => (
              <li key={n.at + n.title} className={n.tone.startsWith('very') || n.tone === 'bad' ? 'poor' : n.tone === 'good' ? 'good' : ''}>
                {n.link ? (
                  <a href={n.link} target="_blank" rel="noopener">
                    {n.title}
                  </a>
                ) : (
                  n.title
                )}
                <small> {day(n.at)}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
      {v.actions.length > 0 && (
        <div>
          <h4>Dividends, splits and bonus shares</h4>
          <p>{v.actions.map((a) => `${a.name}${a.text ? ' ' + a.text : ''} (${a.date})`).join(', ')}.</p>
        </div>
      )}
      <Outside symbol={v.symbol} />
      {v.read && (
        <p className="soft sm">
          Company data read on {day(v.read)}. Green and red marks of news come from fixed words, so read the story yourself.
        </p>
      )}
    </section>
  );
}

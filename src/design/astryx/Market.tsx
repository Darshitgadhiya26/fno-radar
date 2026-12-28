import { Heading } from '@astryxdesign/core/Heading';
import { List, ListItem } from '@astryxdesign/core/List';
import { cx, price, signed, useApi } from '../../api';
import { NAMES } from '../../engine/signals';
import { Flash, Ico } from '../../parts/Parts';
import { Tide } from '../../parts/Tide';
import { LISTS, useMarket } from '../../screens/useMarket';
import { Button, Choice, Seg } from '../kit';
import { Blocks } from './Blocks';
import { Ruler } from './Ruler';

const whole = (v: number) => Math.round(v).toLocaleString('en-IN');
const Move = ({ v, d = 2, unit = '%' }: { v: number; d?: number; unit?: string }) => (
  <span className={cx(v > 0 && 'up', v < 0 && 'dn')}>
    {signed(v, d)}
    {unit}
  </span>
);

/** The market as one drawing, with the same numbers as the other design below it. */
export function Market() {
  const api = useApi();
  const s = api.snap!;
  const m = useMarket();
  const r = m.range;
  return (
    <div className="part ax-market">
      <section className="ax-hero">
        <div className="ax-title">
          <h2>{m.headline}</h2>
          <Button onClick={m.listen}>
            <Ico n="speak" s={18} /> {m.talking ? 'Stop' : 'Listen'}
          </Button>
        </div>
        <p>{m.lines.join(' ')}</p>
        <div className="ax-title">
          <p className="soft">Each block is one stock, placed by its move today. Slide across to read a column.</p>
          <Seg label="Which stocks">
            <Choice on={m.fno} onPick={() => m.setFno(true)}>
              F&O
            </Choice>
            <Choice on={!m.fno} onPick={() => m.setFno(false)}>
              Others
            </Choice>
          </Seg>
        </div>
        <Blocks rows={m.pool} sector={m.sector} />
        {m.sector && (
          <p>
            Showing {m.sector} only.{' '}
            <Button kind="link" onClick={() => m.pick(m.sector!)}>
              Show all
            </Button>
          </p>
        )}
        {s.open && !s.ticks && s.age > 0 && (
          <p className="soft sm">
            Most of these prices are under {s.age} minute{s.age === 1 ? '' : 's'} old. Open a stock for its newest price, or{' '}
            <a href="#/settings">switch on tick-by-tick prices</a>.
          </p>
        )}
      </section>
      <section className="ax-idx" aria-label="Indices">
        {s.indices.map((i) => (
          <a key={i.symbol} href={'#/stock/' + encodeURIComponent(i.symbol)}>
            <span>{i.name}</span>
            <Flash v={i.ltp}>{price(i.ltp)}</Flash>
            <Move v={i.chg} />
          </a>
        ))}
      </section>
      <div className="ax-cols">
        <section>
          <Heading level={2}>Movers</Heading>
          <Seg label="Which movers">
            {LISTS.map((l) => (
              <Choice key={l[0]} on={m.list === l[0]} onPick={() => m.setList(l[0])}>
                {l[1]}
              </Choice>
            ))}
          </Seg>
          {m.movers.length ? (
            <List hasDividers edge="flush">
              {m.movers.slice(0, 8).map((x) => (
                <ListItem
                  key={x.symbol}
                  label={<b>{x.symbol}</b>}
                  description={`${x.vol.toFixed(1)} times usual volume`}
                  endContent={
                    <span className="ax-px">
                      <strong>{price(x.ltp)}</strong>
                      <Move v={x.chg} />
                    </span>
                  }
                  onClick={() => api.go('stock', x.symbol)}
                />
              ))}
            </List>
          ) : (
            <p className="empty">No stock fits right now.</p>
          )}
        </section>
        <section>
          <Heading level={2}>
            {m.sectors.length > 1 ? `${m.sectors[0].name} strongest, ${m.sectors.at(-1)!.name} weakest` : 'Sectors'}
          </Heading>
          <ul className="ax-sectors">
            {m.sectors.map((g) => (
              <li key={g.name}>
                <button
                  aria-pressed={m.sector === g.name}
                  title="Show only these in the drawing"
                  onClick={() => {
                    if (m.sector !== g.name) document.querySelector('.ax-hero')?.scrollIntoView({ block: 'start' });
                    m.pick(g.name);
                  }}
                >
                  <span>{g.name}</span>
                  <span className="bar">
                    <i
                      className={g.avg > 0 ? 'up' : 'dn'}
                      style={{ width: `${(50 * Math.abs(g.avg)) / m.wide}%`, [g.avg > 0 ? 'left' : 'right']: '50%' }}
                    />
                  </span>
                  <Move v={g.avg} />
                  <span className="soft">
                    {g.up}/{g.n} up
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p>
            <Button kind="link" href="#/sectors">
              See where money is moving
            </Button>
          </p>
        </section>
        <section>
          {r && (
            <>
              <Heading level={2}>Nifty’s normal range today</Heading>
              <p className="soft">{r.text}</p>
              <Ruler
                label={`Nifty expected range ${price(r.lo)} to ${price(r.hi)}, now ${price(r.now)}`}
                lo={Math.min(r.lo, r.now)}
                hi={Math.max(r.hi, r.now)}
                now={r.now}
                zones={[{ from: r.prev, to: r.now, kind: r.now < r.prev ? 'dn' : 'up' }]}
                marks={[
                  { at: r.lo, top: 'Low end', val: whole(r.lo) },
                  { at: r.prev, top: 'Yesterday', val: whole(r.prev) },
                  { at: r.hi, top: 'High end', val: whole(r.hi) },
                ]}
              />
            </>
          )}
          <Heading level={2}>{m.tide.title}</Heading>
          <p className="soft">Share of F&O stocks above yesterday’s close, through the day.</p>
          <Tide tide={m.tide} />
          <Heading level={2}>Signals running now</Heading>
          {m.best.length ? (
            <List hasDividers edge="flush">
              {m.best.map((x) => (
                <ListItem
                  key={x.id}
                  label={
                    <>
                      <b>{x.symbol}</b> {x.dir > 0 ? 'Buy' : 'Sell'}
                    </>
                  }
                  description={`${NAMES[x.kind]}, won ${s.kinds[x.kind].win.toFixed(0)}% of tests`}
                  endContent={<Move v={x.nowR} d={1} unit="R" />}
                  onClick={() => api.go('stock', x.symbol)}
                />
              ))}
            </List>
          ) : (
            <p className="soft">
              {s.open
                ? 'None of the better signal types is running. Morning leaders are picked at 10:15, opening breakouts from 9:30.'
                : 'Signals appear while the market is open.'}
            </p>
          )}
          <Button href="#/signals">All signals</Button>
        </section>
      </div>
    </div>
  );
}

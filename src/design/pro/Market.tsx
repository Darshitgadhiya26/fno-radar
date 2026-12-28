import { cx, price, signed, useApi } from '../../api';
import { Flash, Ico, SignalCard, Spark } from '../../parts/Parts';
import { Tide } from '../../parts/Tide';
import { LISTS, useMarket } from '../../screens/useMarket';
import { Button, Choice, Seg } from '../kit';
import './Market.css';
import { Swarm } from './Swarm';

const whole = (v: number) => Math.round(v).toLocaleString('en-IN');

export function Market() {
  const api = useApi();
  const { headline, lines, range, pool, movers, sectors, wide, tide, best, fno, setFno, sector, pick, list, setList, talking, listen } =
    useMarket();
  const s = api.snap!;
  const r = range;
  return (
    <div className="part c-market">
      <section className="brief panel">
        <div>
          <h2>{headline}</h2>
          <p>{lines.join(' ')}</p>
          <Button onClick={() => listen()}>
            <Ico n="speak" s={18} /> {talking ? 'Stop' : 'Listen'}
          </Button>
        </div>
        {r && (
          <div
            className="rng"
            role="img"
            aria-label={'Nifty expected range ' + price(r.lo) + ' to ' + price(r.hi) + ', now ' + price(r.now)}
          >
            <h3>Nifty’s normal range today</h3>
            <div className="bar">
              <i className="band" />
              <i className="mid" />
              <i className="now" style={{ left: `${r.at}%` }} />
            </div>
            <div className="ends">
              <span>{whole(r.lo)}</span>
              <span>
                {whole(r.prev)}
                <small>yesterday</small>
              </span>
              <span>{whole(r.hi)}</span>
            </div>
            <p className="soft sm">{r.text}</p>
          </div>
        )}
      </section>
      <section className="tiles" aria-label="Indices">
        {s.indices.map((i) => (
          <a key={i.symbol} href={'#/stock/' + encodeURIComponent(i.symbol)}>
            <span>{i.name}</span>
            <Flash v={i.ltp}>{price(i.ltp)}</Flash>
            <i className={cx('chg', i.chg > 0 && 'up', i.chg < 0 && 'dn')}>{signed(i.chg)}%</i>
            <Spark className={cx(i.chg >= 0 && 'up', i.chg < 0 && 'dn')} v={i.spark} prev={i.ltp / (1 + i.chg / 100)} />
          </a>
        ))}
        {Array.from({ length: 6 - s.indices.length }, (_, i) => (
          <div key={i} className="sk" />
        ))}
      </section>
      <section className="panel swarm">
        <div className="head">
          <h3>Every {fno ? 'F&O' : 'other busy'} stock, right now</h3>
          <Seg label="Which stocks">
            <Choice on={fno} onPick={() => setFno(true)}>
              F&O
            </Choice>
            <Choice on={!fno} onPick={() => setFno(false)}>
              Others
            </Choice>
          </Seg>
        </div>
        <Swarm rows={pool} sector={sector} />
        {s.open && !s.ticks && s.age > 0 && (
          <p className="soft sm">
            Most of these prices are under {s.age} minute{s.age === 1 ? '' : 's'} old. Open a stock for its newest price, or{' '}
            <a href="#/settings">switch on tick-by-tick prices</a>.
          </p>
        )}
      </section>
      <div className="cols">
        <section className="panel">
          <h3>Movers</h3>
          <Seg label="Which movers">
            {LISTS.map((l) => (
              <Choice key={l[0]} on={list === l[0]} onPick={() => setList(l[0])}>
                {l[1]}
              </Choice>
            ))}
          </Seg>
          <table>
            <tbody>
              {movers.map((r) => (
                <tr key={r.symbol} onClick={() => api.go('stock', r.symbol)}>
                  <td>
                    <a href={'#/stock/' + encodeURIComponent(r.symbol)}>{r.symbol}</a>
                  </td>
                  <td>{price(r.ltp)}</td>
                  <td>
                    <span className={cx('chg', r.chg > 0 && 'up', r.chg < 0 && 'dn')}>{signed(r.chg)}%</span>
                  </td>
                  <td className="soft" title="Volume compared with the usual at this time">
                    {r.vol.toFixed(1)}×
                  </td>
                </tr>
              ))}
              {movers.length === 0 && (
                <tr>
                  <td className="empty">No stock fits right now.</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
        <section className="panel">
          <h3>{tide.title}</h3>
          <p className="soft sm">Share of F&O stocks above yesterday’s close, through the day.</p>
          <Tide tide={tide} />
          <h3 className="gap">Sectors</h3>
          <ul>
            {sectors.map((g) => (
              <li key={g.name}>
                <button aria-pressed={sector === g.name} onClick={() => pick(g.name)}>
                  <span>{g.name}</span>
                  <span className="b2">
                    <i
                      className={cx(g.avg < 0 && 'neg')}
                      style={{
                        width: `${(50 * Math.abs(g.avg)) / wide}%`,
                        left: `${g.avg < 0 ? 50 - (50 * Math.abs(g.avg)) / wide : 50}%`,
                      }}
                    />
                  </span>
                  <b className={cx(g.avg > 0 && 'up', g.avg < 0 && 'dn')}>{signed(g.avg)}%</b>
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
        <section className="sig">
          <div className="head">
            <h3>Signals running now</h3>
            <Button kind="link" href="#/signals">
              All signals
            </Button>
          </div>
          {best.map((x) => (
            <SignalCard key={x.id} s={x} />
          ))}
          {best.length === 0 && (
            <p className="panel soft">
              {s.open
                ? 'None of the better signal types is running. Morning leaders are picked at 10:15, opening breakouts from 9:30.'
                : 'Signals appear while the market is open.'}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

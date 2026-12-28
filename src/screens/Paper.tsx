import { ReactNode, useState } from 'react';
import { PaperTrade, PaperView, clock, cx, day, price, rupees, signed, useApi } from '../api';
import { Button, Choice, Notice, Seg } from '../design/kit';
import { useCall } from '../hooks';
import { PaperCard, Pulse, span } from '../parts/Paper';
import './Paper.css';

const HOW: Record<string, string> = {
  Stop: 'Stop loss hit',
  Target: 'Target reached',
  Time: 'Closed at 15:15',
  Closed: 'You closed it',
  Split: 'Ended before a split or bonus share',
};
const how = (t: PaperView['over'][number]) =>
  t.status === 'Time' && t.swing
    ? 'Time was over'
    : t.status === 'Stop' && t.safe
      ? 'Closed at the entry price after exit 1'
      : t.status === 'Target' && t.safe
        ? 'Exit price 2 reached'
        : HOW[t.status];
const STYLE: [PaperTrade['style'], string][] = [
  ['day', 'Today only'],
  ['swing', 'Swing'],
  ['strategy', 'Options'],
];
const tone = (v: number) => cx(v > 0 && 'up', v < 0 && 'dn');

const num = (name: string, value: ReactNode, says: string) => (
  <div>
    <dt>{name}</dt>
    <dd>{value}</dd>
    <small>{says}</small>
  </div>
);

/** Every paper trade that runs now, with all its numbers and the age of its price, and the ones that ended today. */
export function Paper() {
  const api = useApi();
  const { value: v, load } = useCall<PaperView>('paper', [], 1000);
  const [only, setOnly] = useState<PaperTrade['style'] | 'all'>('all');
  if (!v) return <p className="soft">Loading…</p>;
  const { sum, open, over } = v;
  const kinds = STYLE.filter(([k]) => open.some((t) => t.style === k));
  const shown = open.filter((t) => only === 'all' || t.style === only || !kinds.some(([k]) => k === only));
  const again = () => void load();
  const total = sum.running + sum.closed;
  return (
    <div className="part c-paperpage">
      <div className="head">
        <h2>
          {open.length
            ? `${open.length} paper trade${open.length === 1 ? ' is' : 's are'} running`
            : over.length
              ? 'No paper trade is running now'
              : 'No paper trade yet today'}
        </h2>
        {open.length > 0 && <Pulse v={v} onNow={again} />}
      </div>
      {sum.block && open.length < sum.maxOpen && <Notice>{sum.block}</Notice>}
      {(open.length > 0 || over.length > 0) && (
        <section className="panel sums" aria-label="Your paper account now">
          <p>
            <b className={tone(total)}>
              {total > 0 && '+'}
              {rupees(total)}
            </b>
            <span>running and closed today, after charges</span>
          </p>
          <dl>
            {num(
              'Running now',
              <span className={tone(sum.running)}>{rupees(sum.running)}</span>,
              `${open.length} of ${sum.maxOpen} at a time`,
            )}
            {num(
              'Closed today',
              <span className={tone(sum.closed)}>{rupees(sum.closed)}</span>,
              `${over.length} trade${over.length === 1 ? '' : 's'}`,
            )}
            {num(
              'Money in use',
              rupees(sum.used),
              sum.capital ? `${((100 * sum.used) / sum.capital).toFixed(0)}% of your capital` : 'no capital typed yet',
            )}
            {num('Can still be lost', rupees(sum.risk), 'if every stop is hit')}
            {num('Opened today', `${sum.trades} of ${sum.max}`, 'your daily limit')}
            {num('Stop for today at', rupees(-sum.limit), 'your loss limit')}
          </dl>
        </section>
      )}
      {kinds.length > 1 && (
        <Seg label="Which trades">
          <Choice on={only === 'all'} onPick={() => setOnly('all')}>
            All {open.length}
          </Choice>
          {kinds.map(([k, name]) => (
            <Choice key={k} on={only === k} onPick={() => setOnly(k)}>
              {name} {open.filter((t) => t.style === k).length}
            </Choice>
          ))}
        </Seg>
      )}
      {open.length > 0 && (
        <div className="cards">
          {shown.map((t) => (
            <PaperCard key={t.id} t={t} onChange={again} />
          ))}
        </div>
      )}
      {over.length > 0 && (
        <section className="panel">
          <h3>Closed today</h3>
          <ul>
            {over.map((t) => (
              <li key={t.id}>
                <div>
                  <a href={'#/stock/' + encodeURIComponent(t.symbol)}>{t.label}</a>
                  <b className={tone(t.pnl)}>
                    {t.pnl > 0 && '+'}
                    {rupees(t.pnl)}
                  </b>
                </div>
                <p>
                  <b>{how(t)}</b>
                  {how(t).endsWith(clock(t.closed)) ? '' : ` at ${clock(t.closed)}`}, after {span(t.lasted)}.
                  {t.move !== null && (
                    <>
                      {' '}
                      {t.dir > 0 ? 'Bought' : 'Sold'} {t.qty.toLocaleString('en-IN')} at {price(t.entry)}, ended at {price(t.exit)},{' '}
                      <span className={tone(t.move)}>{signed(t.move)}%</span>.
                    </>
                  )}
                  {t.half && ` Before that ${t.half.qty.toLocaleString('en-IN')} at exit price 1, ${price(t.half.px)}.`}
                </p>
                <p className="soft sm">
                  {t.setup}. Opened {t.opened.slice(0, 10) === t.closed.slice(0, 10) ? '' : `on ${day(t.opened)} `}at {clock(t.opened)}.
                  Before charges {rupees(t.gross)}, charges {rupees(t.charges)}, slippage {rupees(t.slip)}.
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!open.length && !over.length && (
        <section className="panel">
          <h3>Where your paper trades start</h3>
          <p>
            Open <b>Today</b> or <b>Swing</b> and tap <b>Paper buy</b> or <b>Paper sell</b> while a card says Enter now. You can also open
            one from any stock page. It then shows up here with its newest price, result, stop loss and exits. No real order is ever sent.
          </p>
          <p className="acts">
            <Button kind="main" href="#/today">
              Go to Today
            </Button>
            <Button href="#/swing">Go to Swing</Button>
          </p>
        </section>
      )}
      <p className="soft">
        {sum.all > 0 && (
          <>
            <a href="#/trades">{sum.all === 1 ? 'Your finished trade' : `All ${sum.all} finished trades`}, your notes and your win rate</a>{' '}
            are in the Journal.{' '}
          </>
        )}
        {!v.token && api.snap?.open && (
          <>
            With the <a href="#/settings">free Upstox token</a> every trade on NSE arrives at once, instead of one price a minute.
          </>
        )}
      </p>
    </div>
  );
}

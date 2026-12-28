import { useEffect, useRef, useState } from 'react';
import { Row, TradeCheck as Judged, clock, cx, day, errorText, price, rupees, useApi } from '../api';
import { Button } from '../design/kit';
import './Safety.css';

const NAME = { live: 'Live', delayed: 'Delayed', old: 'Old', closed: 'Closed' } as const;
/** Says how far a price can be trusted. The time is that of the last trade, not of the download. */
export function Tag({ f, at, plain }: { f: Row['fresh']; at?: string | null; /** Only the word, without the age. */ plain?: boolean }) {
  const now = useApi().snap!.now;
  const m = at ? Math.max(0, Math.round((Date.parse(now + 'Z') - Date.parse(at + 'Z')) / 60000)) : 0;
  const late =
    !plain && (f === 'delayed' || f === 'old') ? (at ? ` ${m < 60 ? m + ' min' : Math.round(m / 60) + ' h'}` : ', no trade today') : '';
  return (
    <span className={cx('part c-tag', f)} title={at ? 'Last trade at ' + at.slice(11, 19) : undefined}>
      {NAME[f]}
      {late}
    </span>
  );
}

/** Swing trades also say on which day they end at the latest. */
type Sums = Judged & { until?: string };
/** What to ask the engine before a trade, and what to tell it when the person agrees. */
export interface Ask {
  check: [name: string, ...args: unknown[]];
  take: [name: string, ...args: unknown[]];
}
/** Every paper trade stops here first: what it can lose, what it can make, and why it may not be opened. */
export function TradeCheck({ ask, onDone }: { ask: Ask | null; onDone: (opened: boolean) => void }) {
  const api = useApi();
  const box = useRef<HTMLDialogElement>(null);
  const [c, setC] = useState<Sums | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!ask) {
      box.current?.close();
      return;
    }
    let on = true;
    setC(null);
    setError('');
    if (!box.current!.open) box.current!.showModal();
    const [name, ...args] = ask.check;
    api.call<Sums>(name, ...args).then(
      (x) => on && setC(x),
      (e) => on && setError(errorText(e)),
    );
    return () => void (on = false);
  }, [ask]);

  async function open() {
    setBusy(true);
    setError('');
    try {
      const [name, ...args] = ask!.take;
      await api.call(name, ...args);
      await api.refresh();
      api.message('Paper trade opened', 'Tap here to see it live under Paper trades.', '', 'paper');
      onDone(true);
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  }
  const money = c?.kind === 'MULTI';
  const none = !!c && c.kind === 'STOCK' && !c.qty;
  const level = (v: number) => (money ? rupees(v) : price(v));
  return (
    <dialog
      ref={box}
      className="part c-check"
      aria-labelledby="check-title"
      onCancel={(e) => {
        e.preventDefault();
        onDone(false);
      }}
      onClick={(e) => e.target === box.current && onDone(false)}
    >
      {ask && (
        <div className="in">
          <h2 id="check-title">Check before you trade</h2>
          {c && (
            <p className="soft">
              {money || c.kind === 'OPT' ? 'Paper trade' : c.dir > 0 ? 'Paper buy' : 'Paper sell'}: {c.label}. No real money.
            </p>
          )}
          {!c && !error && <div className="sk" />}
          {error && (
            <p className="no" role="alert">
              {error}
            </p>
          )}
          {c && c.blocks.length > 0 && (
            <div className="no" role="alert">
              <h3>This trade cannot be opened</h3>
              <ul>
                {c.blocks.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
              {!api.snap!.capital && (
                <Button kind="main" href="#/risk">
                  Open Risk Manager
                </Button>
              )}
            </div>
          )}
          {c && !none && (
            <>
              <div className="big">
                <div>
                  <span>Planned loss</span>
                  <b className="dn">{c.loss === null ? 'No limit' : rupees(c.loss)}</b>
                  <small>{c.limit ? `Your limit for one trade is ${rupees(c.limit)}` : 'You have not set a limit'}</small>
                </div>
                <div>
                  <span>Possible gain</span>
                  <b className="up">{c.reward === null ? 'Open' : rupees(c.reward)}</b>
                  <small>
                    {c.rr === null
                      ? money
                        ? 'No upper limit'
                        : 'No fixed target, it runs until 15:15'
                      : `${c.rr.toFixed(1)} times the planned loss`}
                  </small>
                </div>
              </div>
              {c.kind === 'OPT' && c.worst !== null && c.loss !== null && c.worst > c.loss * 1.05 && (
                <p>If the price jumps past your stop, you can lose up to {rupees(c.worst)}: all you paid, plus charges.</p>
              )}
              {c.warns.length > 0 && (
                <div className="think">
                  <h3>Think about this first</h3>
                  <ul>
                    {c.warns.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
              <dl>
                {c.until && (
                  <div>
                    <dt>Closes at the latest on</dt>
                    <dd>{day(c.until, true)}</dd>
                  </div>
                )}
                <div>
                  <dt>Quantity</dt>
                  <dd>
                    {c.kind === 'STOCK'
                      ? c.qty.toLocaleString('en-IN') + ' shares'
                      : money
                        ? 'As in your legs'
                        : `1 lot of ${c.lot.toLocaleString('en-IN')}`}
                  </dd>
                </div>
                {!money && (
                  <div>
                    <dt>Price at {clock(c.at)}</dt>
                    <dd>{price(c.entry)}</dd>
                  </div>
                )}
                <div>
                  <dt>{money ? 'Closes at a loss of' : c.kind === 'STOCK' ? 'Stop' : 'Stop, price of the share or index'}</dt>
                  <dd>{c.stop === null ? 'None' : level(c.stop)}</dd>
                </div>
                {c.x1 !== null && (
                  <div>
                    <dt>{c.kind === 'STOCK' ? 'Exit price 1, half of it' : 'Exit price 1, the stop moves to your entry'}</dt>
                    <dd>{price(c.x1)}</dd>
                  </div>
                )}
                <div>
                  <dt>
                    {money
                      ? 'Closes at a profit of'
                      : c.x1 !== null
                        ? c.kind === 'STOCK'
                          ? 'Exit price 2, the rest'
                          : 'Exit price 2'
                        : 'Target'}
                  </dt>
                  <dd>{c.target === null ? (money ? 'None' : '15:15') : level(c.target)}</dd>
                </div>
                {c.gross > 0 && (
                  <div>
                    <dt>Loss from the price alone</dt>
                    <dd>{rupees(c.gross)}</dd>
                  </div>
                )}
                <div>
                  <dt>Brokerage</dt>
                  <dd>{rupees(c.cost.brokerage)}</dd>
                </div>
                <div>
                  <dt>Taxes and exchange charges</dt>
                  <dd>{rupees(c.cost.taxes)}</dd>
                </div>
                <div>
                  <dt>Slippage, estimated</dt>
                  <dd>{rupees(c.cost.slip)}</dd>
                </div>
                <div>
                  <dt>Money it ties up{c.exact ? '' : ', estimated'}</dt>
                  <dd>
                    {rupees(c.margin)} of {rupees(c.free)}
                  </dd>
                </div>
                <div>
                  <dt>Today’s loss limit left after this</dt>
                  <dd>{rupees(c.after)}</dd>
                </div>
              </dl>
            </>
          )}
          <div className="acts">
            <Button kind="main" disabled={busy || !c || c.blocks.length > 0} onClick={() => void open()}>
              Open paper trade
            </Button>
            <Button onClick={() => onDone(false)}>Cancel</Button>
          </div>
        </div>
      )}
    </dialog>
  );
}

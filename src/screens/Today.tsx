import { useState } from 'react';
import { TodayCard, TodayView, clock, cx, day, keep, price, recall, rupees, signed, useApi } from '../api';
import { Button } from '../design/kit';
import { onTick } from '../engine/today';
import { useCall } from '../hooks';
import { Bells, CallLog, IdeaCard, IdeaProps, Locked, Reasons, money } from '../parts/Idea';
import { PaperNow } from '../parts/Paper';
import { Ask, TradeCheck } from '../parts/Safety';
import './Ideas.css';

const STEP: Record<TodayCard['step'], IdeaProps['step']> = {
  'Enter now': { text: 'Enter now', tone: 'go' },
  Wait: { text: 'Wait for the entry price', tone: 'wait' },
  'Old price': { text: 'Waiting for fresh prices', tone: 'wait' },
  Running: { text: 'Running', tone: 'good' },
  'Exit 1': { text: 'Exit 1 reached', tone: 'good' },
  Missed: { text: 'Missed, do not chase', tone: 'off' },
  Stop: { text: 'Stop loss hit', tone: 'bad' },
  Entry: { text: 'Closed after exit 1', tone: 'good' },
  'Exit 2': { text: 'Exit price 2 reached', tone: 'good' },
  Time: { text: 'Closed at 15:15', tone: 'off' },
};

/** What to buy and sell today, with an entry range, two exits and a stop loss. */
export function Today() {
  const api = useApi();
  const [practice, setPractice] = useState(() => recall('todayPractice', false));
  const { value: v, load } = useCall<TodayView>('today', [practice], 2000);
  const [ask, setAsk] = useState<Ask | null>(null);
  if (!v) return <p className="soft">Loading…</p>;
  if (v.locked) return <Locked what="Today" />;
  const live = v.buys.length + v.sells.length;
  /** Nothing passed the test, and the person has not asked to see it anyway. */
  const off = !v.good && !v.practice;
  const choose = (on: boolean) => {
    keep('todayPractice', JSON.stringify(on));
    setPractice(on);
  };
  const long = (d: string) => `${day(d)} ${d.slice(0, 4)}`;
  const pct = (k: 'leaders' | 'opening') => `${signed(v.proof!.kinds[k]!.pct, 2)}%`;
  const card = (c: TodayCard) => (
    <IdeaCard
      key={c.id}
      {...c}
      step={STEP[c.step]}
      label={`${c.label} at ${clock(c.time)}`}
      past={`won ${c.past.win.toFixed(0)}% of ${c.past.n.toLocaleString('en-IN')} tests, average ${signed(c.past.avg, 2)}R`}
      news={
        c.news && (
          <p className={cx('news', c.news.tone.replace(' ', '-'))}>
            <b>News today:</b>{' '}
            {c.news.link ? (
              <a href={c.news.link} target="_blank" rel="noopener">
                {c.news.title}
              </a>
            ) : (
              c.news.title
            )}
            . News can make the price jump past the stop loss.
          </p>
        )
      }
      size={
        v.capital ? (
          c.qty > 0 ? (
            <p>
              <b>{c.qty.toLocaleString('en-IN')} shares</b> fit your limit: {money(c.loss, c.gain)}.
            </p>
          ) : (
            <p>Your risk limit is too small for even one share.</p>
          )
        ) : (
          <p>
            <a href="#/risk">Type your capital</a> to see how many shares fit.
          </p>
        )
      }
      more={
        <p className="soft sm">
          The signal came at {clock(c.time)} at {price(c.entry)}. Enter within 15 minutes and only inside the entry range. After exit price
          1 move the stop loss to {price(onTick(c.entry))}. Close everything by 15:15.{' '}
          {c.dir < 0 && 'Sell here means: sell first and buy back the same day.'}
        </p>
      }
    >
      {c.step === 'Enter now' && !c.taken && (
        <Button kind={c.dir > 0 ? 'buy' : 'sell'} onClick={() => setAsk({ check: ['checkIdea', c.id], take: ['takeIdea', c.id] })}>
          Paper {c.dir > 0 ? 'buy' : 'sell'}
        </Button>
      )}
      {!c.over && c.step !== 'Missed' && <Bells symbol={c.symbol} at={[c.x1, c.x2, c.stop]} />}
    </IdeaCard>
  );
  const list = (title: string, cards: TodayCard[], none?: string) =>
    (cards.length > 0 || none) && (
      <section className="group">
        <h3>{title}</h3>
        {cards.length ? <div className="cards">{cards.map(card)}</div> : <p className="soft">{none}</p>}
      </section>
    );
  const over = v.done;
  const sum = over.reduce((a, c) => a + c.pct, 0) / Math.max(1, over.length);
  return (
    <div className="part c-ideas">
      <div className="lead">
        <h2>
          {off
            ? 'No trade. No intraday signal has passed the test'
            : live
              ? `${v.buys.length} to buy, ${v.sells.length} to sell${v.practice ? ', for practice only' : ''}`
              : v.open
                ? 'No trade. Market conditions are not suitable'
                : `Next signals on ${day(api.snap!.next, true)}`}
        </h2>
        {off ? (
          <>
            <p>
              Six signal types were tested on real prices from {long(v.proof!.from)} to {long(v.proof!.to)}, with two exit prices and a stop
              loss. After costs, every one of them lost money on average. So the app does not suggest a trade.
            </p>
            <p>You can still see today’s signals with their prices, to learn with paper trades.</p>
            <p>
              <Button kind="main" onClick={() => choose(true)}>
                Show them for practice
              </Button>
            </p>
          </>
        ) : (
          <>
            {v.why.map((w) => (
              <p key={w}>{w}</p>
            ))}
            {!live && !v.open && <p className="soft">The first ones usually come between 9:35 and 10:20.</p>}
            {v.practice ? (
              <p>
                <b>Do not use real money on these.</b> In the test both types lost a little: Morning leader {pct('leaders')} and Opening
                breakout {pct('opening')} a trade, after costs.{' '}
                <Button kind="link" onClick={() => choose(false)}>
                  Hide them again
                </Button>
              </p>
            ) : (
              <p className="soft sm">For paper trading. No app can know the right price in advance.</p>
            )}
          </>
        )}
      </div>
      <PaperNow
        kind="day"
        more={(t) => {
          const c = v.running.find((x) => x.id === t.setupId);
          return c && <Reasons facts={c.facts} symbol={c.symbol} />;
        }}
      />
      {!off && (live > 0 || v.open) && (
        <div className="two">
          {list('Buy', v.buys, 'Nothing to buy right now.')}
          {list('Sell, and buy back by 15:15', v.sells, 'Nothing to sell right now.')}
        </div>
      )}
      {v.watch.length > 0 && (
        <section className="panel">
          <h3>Shares to watch next</h3>
          <p className="soft sm">
            They moved a lot on heavy volume in the last session. This is not a call to buy or sell. Wait for a signal after 9:30.
          </p>
          <div className="wrap">
            <table>
              <thead>
                <tr>
                  <th>Share</th>
                  <th>Last session</th>
                  <th>Volume</th>
                  <th>Highest</th>
                  <th>Lowest</th>
                </tr>
              </thead>
              <tbody>
                {v.watch.map((w) => (
                  <tr key={w.symbol}>
                    <th>
                      <a href={'#/stock/' + encodeURIComponent(w.symbol)}>{w.symbol}</a>
                    </th>
                    <td className={cx(w.chg > 0 && 'up', w.chg < 0 && 'dn')}>
                      {signed(w.chg)}%, closed near its {w.near}
                    </td>
                    <td>{w.vol.toFixed(1)} times usual</td>
                    <td>{price(w.high)}</td>
                    <td>{price(w.low)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {over.length > 0 && (
        <section className="panel">
          <h3>How the signals of {day(v.day)} ended</h3>
          <p>
            {over.filter((c) => c.pct > 0).length} of {over.length} made money. Average{' '}
            <b className={cx(sum > 0 && 'up', sum < 0 && 'dn')}>{signed(sum, 2)}%</b> after costs. Nothing is left out.
          </p>
          <div className="wrap">
            <table>
              <thead>
                <tr>
                  <th>Share</th>
                  <th>Result</th>
                  <th>Call</th>
                  <th>Entry</th>
                  <th>End</th>
                </tr>
              </thead>
              <tbody>
                {over.map((c) => (
                  <tr key={c.id}>
                    <th>
                      <a href={'#/stock/' + encodeURIComponent(c.symbol)}>{c.symbol}</a>
                    </th>
                    <td className={cx(c.pct > 0 && 'up', c.pct < 0 && 'dn')}>
                      <b>{signed(c.pct, 2)}%</b>
                    </td>
                    <td>
                      <b className={c.dir > 0 ? 'up' : 'dn'}>{c.dir > 0 ? 'Buy' : 'Sell'}</b> {c.label}
                    </td>
                    <td>
                      {price(c.entry)} at {clock(c.time)}
                    </td>
                    <td>
                      {STEP[c.step].text}
                      {c.endAt && c.step !== 'Time' ? ` at ${clock(c.endAt)}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {v.missed.length > 0 && (
        <p className="soft">
          Missed today: {v.missed.map((c) => `${c.dir > 0 ? 'buy' : 'sell'} ${c.symbol}`).join(', ')}. The time to enter is over. Do not
          chase them.
        </p>
      )}
      <CallLog book={v.record} />
      <p className="soft sm">
        {v.capital ? `Sizes are worked out from your capital of ${rupees(v.capital)}. ` : ''}The app never sends a real order. A rating
        counts how many of 8 checks point the same way. It is not the chance of profit.{' '}
        <a href="#/proof">See how every signal type was tested</a>.
      </p>
      <TradeCheck
        ask={ask}
        onDone={(opened) => {
          setAsk(null);
          if (opened) void load();
        }}
      />
    </div>
  );
}

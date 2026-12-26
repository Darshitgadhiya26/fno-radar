import { useState } from 'react';
import { SwingCard, SwingOwn, SwingView, cx, day, keep, price, recall, rupees, signed, useApi } from '../api';
import { Button, Verdict } from '../design/kit';
import { useCall } from '../hooks';
import { Bells, CallLog, IdeaCard, IdeaProps, Locked, Reading, money } from '../parts/Idea';
import { VERDICT } from '../parts/Parts';
import { RULES_TEXT } from '../parts/RuleProof';
import { Ask, TradeCheck } from '../parts/Safety';
import type { Rule, Side } from '../engine/swing';
import './Ideas.css';

const MARKET = {
  up: 'The Nifty is in a rising trend.',
  down: 'The Nifty is in a falling trend.',
  sideways: 'The Nifty has no clear trend.',
};

/** Trades that last days to weeks. */
export function Swing() {
  const api = useApi();
  const [practice, setPractice] = useState(() => recall('swingPractice', false));
  const { value: v, load } = useCall<SwingView>('swing', [practice], 3000);
  const [ask, setAsk] = useState<Ask | null>(null);
  /** Lists that are shown in full. On a phone they would be very long. */
  const [full, setFull] = useState<string[]>([]);
  if (!v) return <p className="soft">Loading…</p>;
  if (v.locked) return <Locked what="Swing" />;
  if (!v.ready) return <Reading v={v} />;
  const capital = api.snap!.capital;
  const cut = <T,>(name: string, list: T[], n: number) => (full.includes(name) ? list : list.slice(0, n));
  const more = (name: string, list: unknown[], n: number) =>
    list.length > n &&
    !full.includes(name) && (
      <p>
        <Button onClick={() => setFull([...full, name])}>Show all {list.length}</Button>
      </p>
    );
  const choose = (on: boolean) => {
    keep('swingPractice', JSON.stringify(on));
    setPractice(on);
  };
  const step = (c: SwingCard): IdeaProps['step'] =>
    c.step === 'Next open'
      ? { text: `${c.dir > 0 ? 'Buy' : 'Sell'} on ${day(v.next, true)}`, tone: 'go' }
      : c.step === 'Enter now'
        ? { text: 'Enter now', tone: 'go' }
        : c.step === 'Wait'
          ? { text: 'Wait for the entry price', tone: 'wait' }
          : c.step === 'Missed'
            ? { text: 'Missed, do not chase', tone: 'off' }
            : c.step === 'Exit 1'
              ? { text: 'Exit 1 reached', tone: 'good' }
              : { text: 'Running', tone: 'good' };
  const tested = (c: SwingCard) => v.proof.proof?.rules[`${c.rule}-${c.dir > 0 ? 'buy' : 'sell'}` as `${Rule}-${Side}`];
  const news = (n: SwingCard['news']) =>
    n && (
      <p className={cx('news', n.tone.replace(' ', '-'))}>
        <b>News, {day(new Date(n.at).toISOString())}:</b>{' '}
        {n.link ? (
          <a href={n.link} target="_blank" rel="noopener">
            {n.title}
          </a>
        ) : (
          n.title
        )}
      </p>
    );
  const card = (c: SwingCard) => {
    const t = tested(c);
    return (
      <IdeaCard
        key={c.id}
        {...c}
        step={step(c)}
        whole={c.dir < 0}
        lo={c.entry ?? c.lo}
        hi={c.entry ?? c.hi}
        pct={c.entry ? c.now : null}
        past={t ? `won ${t.last[1].toFixed(0)}% of ${t.last[0]} tests, average ${signed(t.last[3], 2)}% a trade` : undefined}
        news={news(c.news)}
        size={
          c.entry ? null : c.lot ? (
            <p>
              Selling first overnight is only possible with futures. One lot is {c.lot.size.toLocaleString('en-IN')} shares and can lose
              about <b className="dn">{rupees(c.lot.loss)}</b> at the stop loss.
            </p>
          ) : !capital ? (
            <p>
              <a href="#/risk">Type your capital</a> to see how many shares fit.
            </p>
          ) : c.fit && c.fit.qty > 0 ? (
            <p>
              <b>{c.fit.qty.toLocaleString('en-IN')} shares</b> for {rupees(c.fit.money)}: {money(c.fit.loss, c.fit.gain)}.
            </p>
          ) : (
            <p>Your risk limit is too small for even one share.</p>
          )
        }
        more={
          <p className="soft sm">
            Signal from {day(c.day)}. The stop loss is {c.risk.toFixed(1)}% away. Hold for at most {c.until} trading days. After exit price
            1 move the stop loss to your entry price. {c.since && `Entered on ${day(c.since)} by the rule.`}{' '}
            {RULES_TEXT[c.rule][c.dir > 0 ? 'buy' : 'sell']}
          </p>
        }
      >
        {c.taken ? (
          <span className="soft sm">Paper trade is open</span>
        ) : (
          c.step === 'Enter now' && (
            <Button kind={c.dir > 0 ? 'buy' : 'sell'} onClick={() => setAsk({ check: ['checkSwing', c.id], take: ['takeSwing', c.id] })}>
              Paper {c.dir > 0 ? 'buy' : 'sell'}
            </Button>
          )
        )}
        {c.step !== 'Missed' && <Bells symbol={c.symbol} at={[c.x1, c.x2, c.stop]} />}
      </IdeaCard>
    );
  };
  /** The person's own paper trade: the same card, with the stop where it is now and the result in rupees. */
  const mine = (t: SwingOwn) => (
    <IdeaCard
      key={t.id}
      {...t}
      step={{ text: t.half ? 'Exit 1 reached' : 'Running', tone: 'good' }}
      whole={t.kind !== 'STOCK'}
      lo={t.entry}
      hi={t.entry}
      pct={t.now}
      news={news(t.news)}
      size={
        <p>
          {t.kind === 'STOCK' ? `${t.qty.toLocaleString('en-IN')} share${t.qty === 1 ? '' : 's'}` : 'One lot'} since {day(t.since)}:{' '}
          <b className={cx(t.pnl > 0 && 'up', t.pnl < 0 && 'dn')}>{rupees(t.pnl)}</b> after charges. It closes by itself on {day(t.until)}{' '}
          at the latest.
        </p>
      }
    >
      <Button href="#/trades">Open the Journal</Button>
      <Bells symbol={t.symbol} at={t.half ? [t.x2, t.stop] : [t.x1, t.x2, t.stop]} />
    </IdeaCard>
  );
  const n = v.buys.length + v.sells.length;
  const rules = Object.keys(v.proof.verdicts) as `${Rule}-${Side}`[];
  const shown = rules.filter((k) => !k.startsWith('hold') && v.proof.verdicts[k] !== 'loses');
  const dropped = rules.filter((k) => !k.startsWith('hold') && v.proof.verdicts[k] === 'loses').length;
  const dip = (side: Side) => signed(v.proof.proof?.rules[`dip-${side}`]?.last[3] ?? 0, 2) + '%';
  const why = (w: (typeof v.watch)[number]) =>
    w.rule === 'leader' ? `Number ${w.at} of the ${w.dir > 0 ? 'strongest' : 'weakest'}` : w.dir > 0 ? 'Small dip' : 'Small rise';
  return (
    <div className="part c-ideas">
      <div className="lead">
        <h2>
          {n
            ? `${v.buys.length} to buy${v.sells.length ? `, ${v.sells.length} to sell` : ''} on ${day(v.next, true)}`
            : 'No new swing trade. Market conditions are not suitable'}
        </h2>
        <p>
          {MARKET[v.market as keyof typeof MARKET]} Worked out from the closing prices of {day(v.day, true)}. For trades of a few days to
          six weeks.
        </p>
        {n > 0 &&
          (v.over ? (
            <p>
              <b>The time to enter is over.</b> New calls come after 15:40, a minute or two after all closing prices are read.
            </p>
          ) : (
            !v.open && (
              <p>
                <b>Paper trades open on {day(v.next, true)} from 9:15</b>, while the price is inside the entry range.
              </p>
            )
          ))}
        <p className="soft sm">
          For paper trading. No swing rule is proven yet. {dropped} of {dropped + shown.length} well-known rules lost money in the final
          check of the test, from April 2024 on{v.practice ? '.' : ', and are left out here.'}
        </p>
        {v.practice ? (
          <p>
            <b>Do not use real money on the calls marked “{VERDICT.loses}”.</b> They come from the rule Dip in a trend. In the test it lost
            a little: {dip('buy')} a trade when buying and {dip('sell')} when selling, after costs.{' '}
            <Button kind="link" onClick={() => choose(false)}>
              Hide them again
            </Button>
          </p>
        ) : (
          <p>
            <Button onClick={() => choose(true)}>Show more calls for practice</Button>
          </p>
        )}
      </div>
      {v.own.length > 0 && (
        <section className="group">
          <h3>Your swing paper trades</h3>
          <div className="cards">{v.own.map(mine)}</div>
        </section>
      )}
      {v.buys.length > 0 && (
        <section className="group">
          <h3>Buy</h3>
          <div className="cards">{v.buys.map(card)}</div>
        </section>
      )}
      {v.sells.length > 0 && (
        <section className="group">
          <h3>Sell</h3>
          <div className="cards">{v.sells.map(card)}</div>
        </section>
      )}
      {!n && (
        <section className="panel">
          <h3>Why there is nothing new</h3>
          <p>
            {shown.length
              ? 'The rules that are left only look for a trade at certain times:'
              : 'No rule passed the test, so there is nothing honest to show.'}
          </p>
          <ul>
            {shown.map((k) => {
              const [r, s] = k.split('-') as [Rule, Side];
              return (
                <li key={k}>
                  <b>
                    {RULES_TEXT[r].name}, {s}
                  </b>{' '}
                  <Verdict of={v.proof.verdicts[k]}>{VERDICT[v.proof.verdicts[k]]}</Verdict> {RULES_TEXT[r][s]}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {v.missed.length > 0 && (
        <p className="soft">
          Not entered on {day(v.day, true)}: {v.missed.map((c) => `${c.dir > 0 ? 'buy' : 'sell'} ${c.symbol}`).join(', ')}. The price opened
          outside the entry range.
        </p>
      )}
      {v.watch.length > 0 && (
        <section className="panel">
          <h3>Shares to watch next</h3>
          <p className="soft sm">
            They are close to a signal but have none yet. This is not a call to buy or sell.
            {v.watch.some((w) => w.rule === 'leader') && ' The rule Leader takes the first 5 at the end of each week.'}
            {v.watch.some((w) => w.rule === 'dip') && ' The rule Dip in a trend waits for a larger move against the trend.'}
          </p>
          <div className="wrap">
            <table>
              <thead>
                <tr>
                  <th>Share</th>
                  <th>Why</th>
                  <th>1 month</th>
                  <th>Last close</th>
                </tr>
              </thead>
              <tbody>
                {v.watch.map((w) => (
                  <tr key={w.symbol}>
                    <th>
                      <a href={'#/stock/' + encodeURIComponent(w.symbol)}>{w.symbol}</a>
                    </th>
                    <td>{why(w)}</td>
                    <td className={cx(w.month > 0 && 'up', w.month < 0 && 'dn')}>{signed(w.month, 1)}%</td>
                    <td>{price(w.close)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {v.running.length > 0 && (
        <section className="group">
          <h3>Running, too late to enter</h3>
          <p className="soft sm">
            If you hold one of these, use its stop loss and exit prices. Selling at them is the SELL call for a share you own.
          </p>
          <div className="cards">{cut('running', v.running, 4).map(card)}</div>
          {more('running', v.running, 4)}
        </section>
      )}
      {v.ended.length > 0 && (
        <section className="panel">
          <h3>Ended in the last days</h3>
          <p>
            {v.result.won} of {v.result.n} made money. Average{' '}
            <b className={cx(v.result.avg > 0 && 'up', v.result.avg < 0 && 'dn')}>{signed(v.result.avg, 2)}%</b> after costs. A few days say
            little about a rule.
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
                {cut('ended', v.ended, 8).map((c) => (
                  <tr key={c.id}>
                    <th>
                      <a href={'#/stock/' + encodeURIComponent(c.symbol)}>{c.symbol}</a>
                    </th>
                    <td className={cx((c.pct ?? 0) > 0 && 'up', (c.pct ?? 0) < 0 && 'dn')}>
                      <b>{signed(c.pct ?? 0, 1)}%</b>
                    </td>
                    <td>
                      <b className={c.dir > 0 ? 'up' : 'dn'}>{c.dir > 0 ? 'Buy' : 'Sell'}</b> {c.label}
                    </td>
                    <td>
                      {price(c.entry ?? c.lo)}, {day(c.since ?? c.day)}
                    </td>
                    <td>
                      {c.step === 'Stop'
                        ? 'Stop loss'
                        : c.step === 'Entry'
                          ? 'Closed after exit 1'
                          : c.step === 'Time'
                            ? 'Time was over'
                            : 'Exit price 2'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {more('ended', v.ended, 8)}
        </section>
      )}
      <CallLog book={v.record} />
      <p className="soft sm">
        A rating counts how many of 8 checks point the same way. It is not the chance of profit.{' '}
        <a href="#/proof">See the test of every rule</a>.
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

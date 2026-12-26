import { SwingCard, SwingView, cx, day, price, rupees, signed, useApi } from '../api';
import { Verdict } from '../design/kit';
import { useCall } from '../hooks';
import { Bells, CallLog, IdeaCard, IdeaProps, Locked, Reading, money } from '../parts/Idea';
import { VERDICT } from '../parts/Parts';
import { RULES_TEXT } from '../parts/RuleProof';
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
  const { value: v } = useCall<SwingView>('swing', [], 4000);
  if (!v) return <p className="soft">Loading…</p>;
  if (v.locked) return <Locked what="Swing" />;
  if (!v.ready) return <Reading v={v} />;
  const capital = api.snap!.capital;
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
  const card = (c: SwingCard) => {
    const t = tested(c);
    return (
      <IdeaCard
        key={c.id}
        {...c}
        step={step(c)}
        lo={c.entry ?? c.lo}
        hi={c.entry ?? c.hi}
        pct={c.entry ? c.now : null}
        past={t ? `won ${t.last[1].toFixed(0)}% of ${t.last[0]} tests, average ${signed(t.last[3], 2)}% a trade` : undefined}
        news={
          c.news && (
            <p className={cx('news', c.news.tone.replace(' ', '-'))}>
              <b>News, {day(new Date(c.news.at).toISOString())}:</b>{' '}
              {c.news.link ? (
                <a href={c.news.link} target="_blank" rel="noopener">
                  {c.news.title}
                </a>
              ) : (
                c.news.title
              )}
            </p>
          )
        }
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
            1 move the stop loss to your buying price. {c.since && `Entered on ${day(c.since)} by the rule.`}{' '}
            {RULES_TEXT[c.rule][c.dir > 0 ? 'buy' : 'sell']}
          </p>
        }
      >
        <Bells symbol={c.symbol} at={[c.x1, c.x2, c.stop]} />
      </IdeaCard>
    );
  };
  const n = v.buys.length + v.sells.length;
  const rules = Object.keys(v.proof.verdicts) as `${Rule}-${Side}`[];
  const shown = rules.filter((k) => !k.startsWith('hold') && v.proof.verdicts[k] !== 'loses');
  const dropped = rules.filter((k) => !k.startsWith('hold') && v.proof.verdicts[k] === 'loses').length;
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
        <p className="soft sm">
          For paper trading. No swing rule is proven yet. {dropped} of {dropped + shown.length} well-known rules lost money in the final
          check of the test, from April 2024 on, and are left out here. That includes nearly all rules for selling first.
        </p>
      </div>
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
      {v.running.length > 0 && (
        <section className="group">
          <h3>Running, too late to enter</h3>
          <p className="soft sm">
            If you hold one of these, use its stop loss and exit prices. Selling at them is the SELL call for a share you own.
          </p>
          <div className="cards">{v.running.map(card)}</div>
        </section>
      )}
      {v.ended.length > 0 && (
        <section className="panel">
          <h3>Ended in the last days</h3>
          <div className="wrap">
            <table>
              <thead>
                <tr>
                  <th>Share</th>
                  <th>Call</th>
                  <th>Entry</th>
                  <th>End</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {v.ended.map((c) => (
                  <tr key={c.id}>
                    <th>
                      <a href={'#/stock/' + encodeURIComponent(c.symbol)}>{c.symbol}</a>
                    </th>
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
                    <td className={cx((c.pct ?? 0) > 0 && 'up', (c.pct ?? 0) < 0 && 'dn')}>
                      <b>{signed(c.pct ?? 0, 1)}%</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <CallLog book={v.record} />
      <p className="soft sm">
        A rating counts how many of 8 checks point the same way. It is not the chance of profit.{' '}
        <a href="#/proof">See the test of every rule</a>.
      </p>
    </div>
  );
}

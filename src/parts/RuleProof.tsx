import { useState } from 'react';
import { cx, day, signed, useApi } from '../api';
import type { SwingProofView } from '../api';
import { Button, Notice, Verdict } from '../design/kit';
import type { Rule, Side } from '../engine/swing';
import { useCall } from '../hooks';
import { VERDICT } from './Parts';
import './RuleProof.css';

export const RULES_TEXT: Record<Rule, { name: string; buy: string; sell: string }> = {
  breakout: {
    name: 'Breakout',
    buy: 'Closes above its highest price of 55 days on 1.5 times the usual volume, above its 200-day average, in a rising market.',
    sell: 'The same downwards: a close below the lowest price of 55 days in a falling market.',
  },
  pullback: {
    name: 'Pullback',
    buy: 'In a rising trend the price comes back to its 20-day average, turns, and closes above the day before.',
    sell: 'The same in a falling trend.',
  },
  dip: {
    name: 'Dip in a trend',
    buy: 'A sharp fall of a few days inside a long rising trend.',
    sell: 'A sharp rise of a few days inside a long falling trend.',
  },
  leader: {
    name: 'Leader',
    buy: 'Once a week, the 5 strongest shares of the past six months, in a rising market.',
    sell: 'Once a week, the 5 weakest shares of the past six months, in a falling market.',
  },
  squeeze: {
    name: 'Squeeze',
    buy: 'After the calmest weeks in half a year, a close above the usual band with more volume.',
    sell: 'After the calmest weeks in half a year, a close below the usual band with more volume.',
  },
  hold: {
    name: 'Long trend',
    buy: 'Checked once a month: a rising long trend, stronger than the Nifty and near its highest price of the year. Held up to a year.',
    sell: '',
  },
};

/** Every figure behind a table, so anybody can check or copy it. */
export function Numbers({ of }: { of: object }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="part c-numbers">
      <Button kind="link" pressed={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide the numbers' : 'All numbers of this test'}
      </Button>
      {open && <pre tabIndex={0}>{JSON.stringify(of)}</pre>}
    </div>
  );
}

/** How the swing and long-term price rules did on years of real daily prices. */
export function RuleProof() {
  const api = useApi();
  const { value: v, load } = useCall<SwingProofView>('swingProof', [], 2000);
  if (!v) return null;
  const p = v.proof;
  const rows = p ? (Object.keys(p.rules) as `${Rule}-${Side}`[]) : [];
  const good = rows.filter((k) => v.verdicts[k] === 'works').length;
  const maybe = rows.filter((k) => v.verdicts[k] === 'unproven').length;
  const run = async (name: string) => {
    await api.call(name);
    await load();
  };
  return (
    <section className="panel part c-ruleproof">
      <h3>Swing and long-term price rules</h3>
      {p ? (
        <>
          <p>
            {good ? `${good} of ${rows.length} rules passed.` : 'No rule has passed.'} {maybe} made a profit but not clearly enough, and{' '}
            {rows.length - good - maybe} lost or did no better than buying without a reason.
          </p>
          <p className="soft sm">
            Daily prices of {p.stocks} F&O shares, {day(p.from)} {p.from.slice(0, 4)} to {day(p.to)} {p.to.slice(0, 4)}. The columns show
            the years kept back for the final check, from {day(p.split)} {p.split.slice(0, 4)}. Costs are taken off: {v.cost.buy}% for
            buying, {v.cost.sell}% for selling with futures.
          </p>
          <div className="wrap">
            <table>
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Trades</th>
                  <th>Won</th>
                  <th>Average</th>
                  <th>Average R</th>
                  <th>Likely range</th>
                  <th>Without a reason</th>
                  <th>Held</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((k) => {
                  const [rule, side] = k.split('-') as [Rule, Side];
                  const q = p.rules[k]!;
                  return (
                    <tr key={k}>
                      <th>
                        <b>
                          {RULES_TEXT[rule].name}, {side}
                        </b>
                        <Verdict of={v.verdicts[k]}>{VERDICT[v.verdicts[k]]}</Verdict>
                        <small>{RULES_TEXT[rule][side]}</small>
                      </th>
                      <td>{q.last[0].toLocaleString('en-IN')}</td>
                      <td>{q.last[1].toFixed(0)}%</td>
                      <td className={cx(q.last[3] > 0 && 'up', q.last[3] < 0 && 'dn')}>{signed(q.last[3], 2)}%</td>
                      <td className={cx(q.last[2] > 0 && 'up', q.last[2] < 0 && 'dn')}>{signed(q.last[2], 2)}R</td>
                      <td>
                        {signed(q.low, 2)} to {signed(q.high, 2)}
                      </td>
                      <td>{signed(q.blind[1], 2)}R</td>
                      <td>{q.held} days</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="soft sm">
            “Without a reason” uses the same exits but buys every tenth day. A rule only helps if it beats that. The list holds the shares
            that are large today, so companies that failed on the way are missing. Real results are therefore a little worse than these.
          </p>
          <Numbers of={p} />
        </>
      ) : (
        <p>These rules are not tested yet.</p>
      )}
      {v.testing ? (
        <p role="status">
          <b>{v.testing}</b>
        </p>
      ) : (
        <p className="acts">
          <Button onClick={() => void run('swingTest')}>Test these rules in my browser</Button>
          <span className="soft sm">Reads about 40 MB of prices. Use Wi-Fi.</span>
          {v.own && (
            <Button kind="link" onClick={() => void run('swingBuiltIn')}>
              Show the built-in test
            </Button>
          )}
        </p>
      )}
      {v.error && <Notice>{v.error}</Notice>}
    </section>
  );
}

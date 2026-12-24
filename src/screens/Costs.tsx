import { useEffect, useMemo, useState } from 'react';
import { Settings, cx, price, useApi } from '../api';
import { Choice, Num, Seg } from '../design/kit';
import { Segment, bill } from '../engine/charges';
import './Costs.css';

const START: Record<Segment, [number, number, number]> = { STOCK: [1000, 1008, 100], FUT: [25300, 25380, 65], OPT: [130, 145, 65] };

export function Costs() {
  const api = useApi();
  const segs: [Segment, string][] = [
    ['STOCK', 'Shares'],
    ['FUT', 'Futures'],
    ['OPT', 'Options'],
  ];
  const [seg, setSeg] = useState<Segment>('OPT');
  const [buy, setBuy] = useState(130);
  const [sell, setSell] = useState(145);
  const [qty, setQty] = useState(65);
  const [per, setPer] = useState(20);
  const b = bill(seg, buy * qty, sell * qty, per);
  const gross = (sell - buy) * qty;
  const net = gross - b.total;
  const even = useMemo(() => {
    const q = qty || 1;
    let up = 0;
    for (let i = 0; i < 25; i++) up = bill(seg, buy * q, (buy + up) * q, per).total / q;
    return up;
  }, [qty, seg, buy, per]);
  const lines = useMemo((): [string, string, number][] => {
    return [
      ['Brokerage', 'Two orders', b.brokerage],
      ['Securities transaction tax', 'Government, on the sell side', b.stt],
      ['Exchange charges', 'NSE, both sides', b.exchange],
      ['Stamp duty', 'Government, on the buy side', b.stamp],
      ['SEBI fee', '₹10 per crore', b.sebi],
      ['GST', '18% of brokerage, exchange and SEBI charges', b.gst],
    ];
  }, [b]);
  useEffect(() => void api.call<Settings>('settings').then((s) => setPer(s.brokerage ?? 20)), []);
  function use(s: Segment) {
    setSeg(s);
    const [b, x, q] = START[s];
    setBuy(b);
    setSell(x);
    setQty(q);
  }

  return (
    <div className="part c-costs">
      <div>
        <h2>
          {net >= 0 ? 'You keep ' : 'You lose '}₹{price(Math.abs(net))}
        </h2>
        <p className="soft">Work out what a trade really pays after every charge.</p>
      </div>
      <div className="cols">
        <section className="panel">
          <Seg label="What you trade">
            {segs.map((s) => (
              <Choice key={s[0]} on={seg === s[0]} onPick={() => use(s[0])}>
                {s[1]}
              </Choice>
            ))}
          </Seg>
          <div className="grid">
            <Num label="Buy price ₹" step="any" value={buy} onChange={setBuy} />
            <Num label="Sell price ₹" step="any" value={sell} onChange={setSell} />
            <Num label={seg === 'STOCK' ? 'Shares' : 'Quantity (lots × lot size)'} min={1} value={qty} onChange={setQty} />
            <Num label="Brokerage per order ₹" min={0} step="any" value={per} onChange={setPer} />
          </div>
          <p>
            To break even, the price has to move <b>₹{price(even)}</b> your way ({buy ? ((even / buy) * 100).toFixed(2) : 0}%).
            {gross > 0 && (
              <>
                {' '}
                Charges take <b>{((b.total / gross) * 100).toFixed(0)}%</b> of this profit.{' '}
              </>
            )}
          </p>
        </section>
        <section className="panel">
          <table>
            <tbody>
              <tr>
                <td>Profit before charges</td>
                <td>
                  <b className={cx(gross > 0 && 'up', gross < 0 && 'dn')}>
                    {gross < 0 ? '−' : ''}₹{price(Math.abs(gross))}
                  </b>
                </td>
              </tr>
              {lines.map((r) => (
                <tr key={r[0]}>
                  <td>
                    {r[0]}
                    <small>{r[1]}</small>
                  </td>
                  <td>₹{price(r[2])}</td>
                </tr>
              ))}
              <tr className="t">
                <td>All charges</td>
                <td>₹{price(b.total)}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
      <p className="soft sm">
        Rates for NSE intraday trades, in force since 1 April 2026: securities transaction tax 0.025% on shares, 0.05% on futures and 0.15%
        on option premium, on the sell side. Your broker’s contract note is the final word. Slippage is not included here.
      </p>
    </div>
  );
}

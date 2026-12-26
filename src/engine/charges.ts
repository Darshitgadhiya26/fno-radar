/** What NSE, the government and a discount broker take from an intraday trade. Percent of value. Tax rates in force since 1 April 2026. */
export type Segment = 'STOCK' | 'FUT' | 'OPT';
const RATE: Record<Segment, { stt: number; exchange: number; stamp: number; slip: number }> = {
  STOCK: { stt: 0.025, exchange: 0.00307, stamp: 0.003, slip: 0.02 }, FUT: { stt: 0.05, exchange: 0.00183, stamp: 0.002, slip: 0.015 }, OPT: { stt: 0.15, exchange: 0.03553, stamp: 0.003, slip: 0.2 },
};
export interface Bill { brokerage: number; stt: number; exchange: number; sebi: number; stamp: number; gst: number; total: number }

/** buy and sell are the full rupee values of each side. STT is on the sell side, stamp duty on the buy side, everything else on both. */
export function bill(seg: Segment, buy: number, sell: number, perOrder = 20): Bill {
  const r = RATE[seg], side = (v: number) => (v <= 0 ? 0 : seg === 'OPT' ? perOrder : Math.min(perOrder, v * 0.0003)), brokerage = side(buy) + side(sell), exchange = ((buy + sell) * r.exchange) / 100, sebi = (buy + sell) / 1e6, stt = (sell * r.stt) / 100, stamp = (buy * r.stamp) / 100, gst = (brokerage + exchange + sebi) * 0.18;
  return { brokerage, stt, exchange, sebi, stamp, gst, total: brokerage + stt + exchange + sebi + stamp + gst };
}
/** Shares kept overnight or longer. STT is on both sides, and the depository takes a fee for each sale. Rates in force since 1 April 2026. */
export function deliveryBill(buy: number, sell: number, perOrder = 20) {
  const orders = perOrder * 2, value = buy + sell, exchange = (value * 0.00307) / 100, sebi = value / 1e6, stt = value * 0.001, stamp = buy * 0.00015, depot = 20, gst = (orders + exchange + sebi + depot) * 0.18;
  return orders + stt + exchange + sebi + stamp + depot + gst;
}
/** Paper trades fill at the last price. Real orders do worse, so a little is taken off each side. */
export const slippage = (seg: Segment, buy: number, sell: number) => ((buy + sell) * RATE[seg].slip) / 100;

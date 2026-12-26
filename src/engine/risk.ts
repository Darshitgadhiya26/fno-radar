import { Segment, bill, deliveryBill, slippage } from './charges';
import { Rules } from './core';
import { value } from './options';

/** Works out what a paper trade can lose, and decides whether it may be opened. Nothing here looks at the screen or the network. */

export interface OptionLeg { strike: number; call: boolean; dir: 1 | -1; qty: number; entry: number }
/** A paper trade that has not been opened yet, with everything needed to judge it. */
export interface Order {
  symbol: string;
  kind: Segment | 'MULTI';
  label: string;
  dir: number;
  isIndex: boolean;
  lot: number;
  qty: number;
  /** Price of the share, future or option itself, and of the share or index behind it. */
  entry: number;
  under: number;
  /** Prices of the share or index. For a strategy they are rupees of loss and profit, 0 for none. */
  stop: number;
  target: number;
  /** With two exits: here half is closed, and the rest at the target. */
  x1?: number;
  option?: { strike: number; call: boolean; iv: number; years: number };
  legs?: OptionLeg[];
  /** Days until an option expires. */
  days?: number;
  /** How far the price usually moves in a day, as a part of the price. */
  usual?: number;
  /** The signal type behind it lost money in testing. */
  lost?: boolean;
  /** A swing trade: kept for days, so shares are paid in full and cost delivery charges. */
  overnight?: boolean;
}
/** What the book already holds. */
export interface Standing {
  pnl: number;
  trades: number;
  open: number;
  /** Planned loss of every open trade together, and the money they tie up. */
  openRisk: number;
  used: number;
  /** Lost trades one after another, newest first, and what the last of them had put at risk. */
  streak: number;
  lastRisk: number;
  /** Losses already taken today, as a positive number. */
  lost: number;
  locked: string | null;
  same: boolean;
}

const rs = (v: number) => '₹' + Math.round(Math.abs(v)).toLocaleString('en-IN');
const round = (v: number) => Math.round(v * 100) / 100;
/** Part of the full value a broker blocks. Shares: the 5 times limit for intraday. Futures and sold options: a careful estimate. */
export const MARGIN = { share: 0.2, index: 0.13, stock: 0.22 };

/** Best and worst result of a strategy at expiry, in rupees. Null means there is no limit. */
export function bounds(legs: OptionLeg[]) {
  const end = (s: number) => legs.reduce((a, l) => a + l.dir * l.qty * (Math.max(0, l.call ? s - l.strike : l.strike - s) - l.entry), 0);
  const calls = legs.reduce((a, l) => a + (l.call ? l.dir * l.qty : 0), 0);
  const v = [0, ...legs.map((l) => l.strike)].map(end);
  return { worst: calls < 0 ? null : Math.min(...v), best: calls > 0 ? null : Math.max(...v) };
}

interface Costs { brokerage: number; taxes: number; slip: number; total: number }
function costs(kind: Segment, buy: number, sell: number, per: number, overnight = false): Costs {
  const slip = slippage(kind, buy, sell);
  if (overnight && kind === 'STOCK') { const total = deliveryBill(buy, sell, per); return { brokerage: 2 * per, taxes: total - 2 * per, slip, total: total + slip }; }
  const b = bill(kind, buy, sell, per);
  return { brokerage: b.brokerage, taxes: b.total - b.brokerage, slip, total: b.total + slip };
}

/** The result if the share or index reaches this price. */
function ends(o: Order, under: number, per: number) {
  const kind = o.kind as Segment;
  let exit = under;
  if (kind === 'FUT') exit = o.entry + under - o.under;
  if (kind === 'OPT' && o.option) {
    const { strike, call, iv, years } = o.option;
    const worth = Math.max(0, call ? under - strike : strike - under);
    exit = iv > 0 ? Math.max(0, value(under, strike, years, iv, call).px) : worth;
    // On the last day or two an option can lose all its value before the stop is reached
    if ((o.days ?? 9) <= 1 && (under - o.under) * o.dir < 0) exit = 0;
  }
  const bought = kind === 'OPT' || o.dir > 0;
  const [buy, sell] = bought ? [o.entry, exit] : [exit, o.entry];
  return { gross: (sell - buy) * o.qty, cost: costs(kind, buy * o.qty, sell * o.qty, per, o.overnight) };
}

/** Result in rupees after all charges when half goes at exit 1 and the rest at exit 2. One share or one lot cannot be halved, so it goes at exit 2. */
export function gainOf(o: Order, per: number) {
  const half = o.x1 && o.kind === 'STOCK' ? Math.floor(o.qty / 2) : 0, at = (qty: number, px: number) => { if (!qty) return 0; const y = ends({ ...o, qty }, px, per); return y.gross - y.cost.total; };
  return at(half, o.x1 ?? 0) + at(o.qty - half, o.target);
}
/** What it loses when the stop is hit, with all charges. */
export const lossOf = (o: Order, per: number) => { const x = ends(o, o.stop, per); return Math.max(0, -x.gross) + x.cost.total; };
/** Most shares whose loss at the stop, with every charge, stays inside the limit and inside the money that is free. */
export function sharesFor(limit: number, free: number, per: number, entry: number, risk: number, overnight = false) {
  if (!(limit > 0) || !(risk > 0) || !(entry > 0)) return 0;
  const loss = (q: number) => q * risk + costs('STOCK', entry * q, (entry - risk) * q, per, overnight).total;
  let q = Math.floor(Math.min(limit / risk, Math.max(0, free) / (overnight ? 1 : MARGIN.share) / entry));
  for (let i = 0; i < 40 && q > 0 && loss(q) > limit; i++) q = Math.min(q - 1, Math.floor((q * limit) / loss(q)));
  return Math.max(0, q);
}

export interface Check {
  label: string;
  kind: Order['kind'];
  dir: number;
  qty: number;
  lot: number;
  lots: number;
  entry: number;
  under: number;
  stop: number | null;
  target: number | null;
  x1: number | null;
  /** Loss at the stop: before costs, the costs, and together. */
  gross: number;
  cost: Costs;
  loss: number | null;
  limit: number;
  /** Profit at the target after costs, and how many times the loss that is. Null without a target. */
  reward: number | null;
  rr: number | null;
  /** The most it can lose if the price jumps past the stop. Null means no limit. */
  worst: number | null;
  margin: number;
  /** False when the margin is our estimate and the broker's own number can differ. */
  exact: boolean;
  free: number;
  openRisk: number;
  /** Loss still allowed today, before and after this trade. */
  left: number;
  after: number;
  /** Reasons it may not be opened, and things to think about. */
  blocks: string[];
  warns: string[];
}

export const NO_CAPITAL = 'Type your trading capital in Risk Manager first. Every limit is worked out from it.';
/** Limits that hold for any new trade, whatever it is. */
export function stops(r: Rules, s: Omit<Standing, 'same'>): string[] {
  const out: string[] = [], day = (r.capital * r.dailyLossPct) / 100;
  if (!r.capital) return [NO_CAPITAL];
  if (s.locked) out.push(s.locked);
  if (s.pnl <= -day) out.push(`Daily loss limit of ${rs(day)} reached. No more trades today.`);
  if (s.trades >= r.maxTradesPerDay) out.push(`You set a limit of ${r.maxTradesPerDay} trades a day.`);
  if (s.open >= r.maxOpen) out.push(`You have ${s.open} open trade${s.open === 1 ? '' : 's'}. Your limit is ${r.maxOpen} at a time.`);
  return out;
}
export const leftToday = (r: Rules, s: { lost: number; openRisk: number }) => Math.max(0, (r.capital * r.dailyLossPct) / 100 - s.lost - s.openRisk);

export function check(o: Order, r: Rules, s: Standing): Check {
  const per = r.brokerage, limit = (r.capital * r.riskPct) / 100, left = leftToday(r, s), free = r.capital - s.used;
  let gross = 0, cost: Costs, loss: number | null, reward: number | null = null, worst: number | null, margin: number, exact = true;
  if (o.kind === 'MULTI') {
    const legs = o.legs ?? [], b = bounds(legs), all = legs.map((l) => costs('OPT', l.entry * l.qty, l.entry * l.qty, per));
    cost = { brokerage: 0, taxes: 0, slip: 0, total: 0 };
    for (const c of all) for (const k of ['brokerage', 'taxes', 'slip', 'total'] as const) cost[k] += c[k];
    worst = b.worst === null ? null : Math.max(0, -b.worst) + cost.total;
    // The rupee stop of a strategy already counts the charges
    loss = o.stop > 0 ? Math.min(o.stop, worst ?? Infinity) : worst;
    gross = loss === null ? 0 : Math.max(0, loss - cost.total);
    reward = o.target > 0 ? o.target : b.best === null ? null : b.best - cost.total;
    const paid = legs.reduce((a, l) => a + (l.dir > 0 ? 1 : -1) * l.entry * l.qty, 0), sold = (call: boolean) => legs.filter((l) => l.dir < 0 && l.call === call).reduce((a, l) => a + l.qty, 0);
    exact = !legs.some((l) => l.dir < 0);
    margin = exact ? paid : worst !== null ? Math.max(worst, paid) : Math.max(sold(true), sold(false)) * o.under * (o.isIndex ? MARGIN.index : MARGIN.stock);
  } else {
    const x = ends(o, o.stop, per); cost = x.cost; gross = Math.max(0, -x.gross); loss = gross + cost.total;
    if (Number.isFinite(o.target)) reward = gainOf(o, per);
    const full = o.entry * o.qty;
    worst = o.kind === 'OPT' ? full + cost.total : null;
    margin = o.kind === 'STOCK' ? full * (o.overnight ? 1 : MARGIN.share) : o.kind === 'OPT' ? full : o.under * o.qty * (o.isIndex ? MARGIN.index : MARGIN.stock);
    exact = o.kind !== 'FUT';
  }
  const lots = o.kind === 'STOCK' ? 0 : Math.max(1, Math.round(o.qty / o.lot)), rr = reward === null || !loss ? null : reward / loss;

  const blocks = stops(r, s), warns: string[] = [];
  if (r.capital) {
    if (s.same) blocks.push(o.kind === 'MULTI' ? `You already have this strategy open on ${o.symbol}.` : `You already have an open ${o.dir > 0 ? 'buy' : 'sell'} trade in ${o.symbol}. A second one would double the same risk.`);
    if (o.kind === 'STOCK' && o.qty < 1) blocks.push(free < o.entry * (o.overnight ? 1 : MARGIN.share) ? 'Your open trades already use all your money.' : 'Your risk per trade is too small for even one share.');
    if (loss === null) blocks.push('This strategy can lose without a limit. Type an amount at “Close at a loss of” first.');
    else if (o.qty > 0) {
      if (loss > limit * 1.001) blocks.push(`This trade can lose about ${rs(loss)}. Your limit for one trade is ${rs(limit)}.${o.kind === 'STOCK' ? '' : ' One lot is the smallest size, so it is too big for your capital.'}`);
      else if (loss > left * 1.001) blocks.push(left < 1 ? 'Your losses and open trades already use all of today’s loss limit.' : `This trade can lose about ${rs(loss)}, but only ${rs(left)} of today’s loss limit is left.`);
    }
    if (margin > free * 1.001 && o.qty > 0) (exact ? blocks : warns).push(`${exact ? 'It needs' : 'A broker would block about'} ${rs(margin)}, and you have ${rs(Math.max(0, free))} free.`);
  }

  if (o.overnight) warns.push('This trade stays open overnight. The price can open past your stop loss, and then you lose more than planned.');
  if (o.kind !== 'MULTI' && !o.overnight) {
    const away = Math.abs(o.under - o.stop) / o.under, usual = o.usual ?? 0;
    if (usual > 0 ? away > usual : away > 0.03) warns.push(`The stop is far away: ${(away * 100).toFixed(1)}%.${usual > 0 ? ` ${o.symbol} usually moves ${(usual * 100).toFixed(1)}% in a whole day.` : ''}`);
    else if (away < 0.0025) warns.push('The stop is very close. Normal small moves can hit it.');
  }
  if (rr !== null && rr < 1) warns.push(`You risk ${rs(loss!)} to make ${rs(Math.max(0, reward!))}. A trade should offer more than it risks.`);
  if (s.streak >= 2) warns.push(`Your last ${s.streak} trades lost money. Take a break before the next one. Do not trade bigger to win it back.`);
  if (s.streak >= 1 && loss !== null && s.lastRisk > 0 && loss > s.lastRisk * 1.25) warns.push(`This trade risks more than the one you just lost (${rs(s.lastRisk)}). Keep the size the same or smaller.`);
  if (o.lost) warns.push('This signal type lost money in testing.');
  if ((o.kind === 'OPT' || o.kind === 'MULTI') && (o.days ?? 9) <= 1) warns.push('This option expires today or tomorrow. It can lose all its value very fast.');
  if ((o.kind === 'FUT' && !o.overnight) || (o.kind === 'MULTI' && worst === null)) warns.push('If the price jumps past your stop, the loss can be bigger than planned.');

  return {
    label: o.label, kind: o.kind, dir: o.dir, qty: o.qty, lot: o.lot, lots, entry: round(o.entry), under: round(o.under), stop: o.stop > 0 ? round(o.stop) : null, target: Number.isFinite(o.target) && o.target > 0 ? round(o.target) : null, x1: o.x1 ? round(o.x1) : null,
    gross: round(gross), cost: { brokerage: round(cost.brokerage), taxes: round(cost.taxes), slip: round(cost.slip), total: round(cost.total) }, loss: loss === null ? null : round(loss), limit: round(limit), reward: reward === null ? null : round(reward), rr: rr === null ? null : round(rr),
    worst: worst === null ? null : round(worst), margin: round(margin), exact, free: round(Math.max(0, free)), openRisk: round(s.openRisk), left: round(left), after: round(Math.max(0, left - (loss ?? 0))), blocks, warns,
  };
}

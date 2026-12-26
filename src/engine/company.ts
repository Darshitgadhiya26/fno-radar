import type { News } from './news';

/** Scores a company for a holding time of months to years. Fixed rules, every point visible. Quality, not the chance of profit. */
export interface Point {
  period: string;
  value: number;
}
export interface Company {
  /** When it was read, in ms of this device. */
  at: number;
  sales: Point[];
  profit: Point[];
  operating: Point[];
  qSales: Point[];
  qProfit: Point[];
  qOperating: Point[];
  eps: Point[];
  ratios: Record<string, { own: number | null; sector: number | null }>;
  debts: { period: string; share: number }[];
  cash: Point[];
  owners: Record<string, Point[]>;
  actions: { name: string; date: string; text: string }[];
}

type Any = Record<string, unknown>;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "Mar 2026" as a count of months, so periods can be compared. */
export const monthNo = (p: string) => {
  const m = MONTHS.indexOf(p.trim().slice(0, 3).toLowerCase());
  const y = Number(p.trim().slice(-4));
  return m < 0 || !(y > 1990) ? 0 : y * 12 + m;
};
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[%,\s]/g, ''));
  return Number.isFinite(n) ? n : null;
};
const points = (h: unknown): Point[] =>
  (Array.isArray(h) ? (h as Any[]) : [])
    .map((x) => ({ period: String(x?.period ?? ''), value: num(x?.value) }))
    .filter((x): x is Point => x.value !== null && monthNo(x.period) > 0)
    .sort((a, b) => monthNo(b.period) - monthNo(a.period));
const pick = (list: unknown, key: string, name: string) =>
  points((Array.isArray(list) ? (list as Any[]) : []).find((x) => String(x?.[key] ?? '').toLowerCase() === name)?.history);

/** Turns Upstox's seven answers into one record. Anything that is missing stays empty and is never guessed. */
export function readCompany(
  d: { year?: unknown; quarter?: unknown; ratios?: unknown; balance?: unknown; cash?: unknown; owners?: unknown; actions?: unknown },
  at: number,
): Company {
  const y = (d.year ?? {}) as Any;
  const q = (d.quarter ?? {}) as Any;
  const b = (d.balance ?? {}) as Any;
  const c = (d.cash ?? {}) as Any;
  const list = (v: unknown) => (Array.isArray(v) ? (v as Any[]) : []);
  return {
    at,
    sales: pick(y.income_statement, 'category', 'revenue'),
    profit: pick(y.income_statement, 'category', 'net_profit'),
    operating: pick(y.income_statement, 'category', 'operating_profit'),
    qSales: pick(q.income_statement, 'category', 'revenue'),
    qProfit: pick(q.income_statement, 'category', 'net_profit'),
    qOperating: pick(q.income_statement, 'category', 'operating_profit'),
    eps: pick(y.full_statement, 'particular', 'eps - diluted'),
    ratios: Object.fromEntries(
      list(d.ratios).map((x) => [String(x?.name ?? '').toUpperCase(), { own: num(x?.company_value), sector: num(x?.sector_value) }]),
    ),
    debts: list(b.history)
      .map((x) => ({ period: String(x?.period ?? ''), share: (num(x?.total_liability) ?? NaN) / (num(x?.total_asset) ?? NaN) }))
      .filter((x) => Number.isFinite(x.share) && monthNo(x.period) > 0)
      .sort((p, r) => monthNo(r.period) - monthNo(p.period)),
    cash: pick(c.cash_flow, 'category', 'operating'),
    owners: Object.fromEntries(list(d.owners).map((x) => [String(x?.category ?? ''), points(x?.history)])),
    actions: list(d.actions)
      .map((x) => ({
        name: String(x?.name ?? ''),
        date: String(x?.expiry_date ?? ''),
        text: x?.ratio ? String(x.ratio) : num(x?.amount) ? `₹${num(x?.amount)} a share` : '',
      }))
      .filter((x) => x.name && x.date)
      .slice(0, 8),
  };
}

/** Grows by this much from a year earlier, in percent. Null without a fair comparison. */
export function yearOnYear(a: Point[]): number | null {
  const now = a[0];
  const old = now && a.find((x) => monthNo(x.period) === monthNo(now.period) - 12);
  return old && old.value > 0 ? (now.value / old.value - 1) * 100 : null;
}
/** Yearly growth over the longest period there is, in percent. */
export function perYear(a: Point[]): number | null {
  const now = a[0];
  const old = a.at(-1);
  const years = now && old ? (monthNo(now.period) - monthNo(old.period)) / 12 : 0;
  return years >= 2 && old!.value > 0 && now.value > 0 ? ((now.value / old!.value) ** (1 / years) - 1) * 100 : null;
}

/** What the price itself says, from daily candles. */
export interface PriceSide {
  ltp: number;
  sma50: number;
  sma200: number;
  high52: number;
  low52: number;
  /** Half-year change of the stock and of the Nifty, in percent. */
  own6: number;
  nifty6: number;
  atr: number;
}
export type Call = 'BUY' | 'HOLD' | 'AVOID' | 'NO DATA';
export interface Part {
  name: string;
  /** Points reached and points possible with the data there is. */
  got: number;
  of: number;
  lines: { text: string; side: 1 | 0 | -1 }[];
}
export interface Plan {
  lo: number;
  hi: number;
  stop: number;
  x1: number;
  x2: number;
  /** How each price was worked out. */
  how: string[];
}
export interface Verdict {
  call: Call;
  score: number;
  parts: Part[];
  /** Why it is not a BUY although the points would allow it. */
  blocks: string[];
  plan: Plan | null;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** 0 at `a`, 1 at `b`, straight in between. */
const ramp = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const pc = (v: number, d = 0) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}%`;
const two = (v: number) => v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const BUY_FROM = 70;
export const HOLD_FROM = 50;

export function judge(c: Company | null, p: PriceSide, news: News[] | null, kind: 'bank' | 'normal'): Verdict {
  const parts: Part[] = [];
  const part = (name: string, items: [points: number, v: number | null, text: (v: number) => string][]) => {
    const r: Part = { name, got: 0, of: 0, lines: [] };
    for (const [of, v, text] of items) {
      if (v === null || !Number.isFinite(v)) continue;
      r.got += of * v;
      r.of += of;
      const t = text(v);
      if (t) r.lines.push({ text: t, side: v >= 0.65 ? 1 : v <= 0.35 ? -1 : 0 });
    }
    parts.push(r);
  };
  const on = (v: number | null, f: (v: number) => number) => (v === null ? null : f(v));
  const grew = (v: number, what: string) => `${what} ${v >= 0 ? 'grew' : 'fell'} ${Math.abs(v).toFixed(0)}%`;

  const sq = c && yearOnYear(c.qSales);
  const pq = c && yearOnYear(c.qProfit);
  const s3 = c && perYear(c.sales);
  const p3 = c && perYear(c.profit);
  const lossNow = !!c?.profit[0] && c.profit[0].value <= 0;
  const margin = (o: Point[], s: Point[], back: number) => {
    const a = o[0] && s[0] && monthNo(o[0].period) === monthNo(s[0].period) ? monthNo(o[0].period) - back : 0;
    const x = o.find((q) => monthNo(q.period) === a);
    const y = s.find((q) => monthNo(q.period) === a);
    return a && x && y && y.value > 0 ? (x.value / y.value) * 100 : null;
  };
  const m1 = c && margin(c.qOperating, c.qSales, 0);
  const m0 = c && margin(c.qOperating, c.qSales, 12);
  const dm = m1 !== null && m0 !== null ? m1 - m0 : null;
  part('Results', [
    [7, on(sq, (v) => ramp(v, 0, 20)), () => `Sales of the last quarter ${grew(sq!, '').trim()} in a year`],
    [8, on(pq, (v) => ramp(v, 0, 25)), () => `Net profit of the last quarter ${grew(pq!, '').trim()} in a year`],
    [5, on(s3, (v) => ramp(v, 0, 15)), () => `Sales ${s3! >= 0 ? 'grew' : 'fell'} ${pc(Math.abs(s3!))} a year over the long term`],
    [
      6,
      lossNow ? 0 : on(p3, (v) => ramp(v, 0, 20)),
      () =>
        lossNow
          ? 'The company made a loss last year'
          : `Net profit ${p3! >= 0 ? 'grew' : 'fell'} ${pc(Math.abs(p3!))} a year over the long term`,
    ],
    [4, on(dm, (v) => ramp(v, -3, 1.5)), () => `Profit margin went from ${pc(m0!, 1)} to ${pc(m1!, 1)} in a year`],
  ]);

  const R = (k: string) => c?.ratios[k]?.own ?? null;
  const debt = c && c.debts.length > 1 ? (c.debts[0].share - c.debts[1].share) * 100 : null;
  const sum = (a: Point[]) => a.slice(0, 3).reduce((q, x) => q + x.value, 0);
  const real = c && c.cash.length >= 2 && c.profit.length >= 2 && sum(c.profit) > 0 ? sum(c.cash) / sum(c.profit) : null;
  part(
    'Company strength',
    kind === 'bank'
      ? [
          [12, on(R('ROE'), (v) => ramp(v, 8, 17)), () => `Return on equity (ROE) is ${pc(R('ROE')!, 1)}`],
          [8, on(R('ROA'), (v) => ramp(v, 0.5, 1.8)), () => `Return on assets (ROA) is ${pc(R('ROA')!, 1)}`],
        ]
      : [
          [7, on(R('ROE'), (v) => ramp(v, 8, 20)), () => `Return on equity (ROE) is ${pc(R('ROE')!, 1)}`],
          [5, on(R('ROCE'), (v) => ramp(v, 8, 22)), () => `Return on all money used (ROCE) is ${pc(R('ROCE')!, 1)}`],
          [
            4,
            on(debt, (v) => ramp(-v, -4, 2)),
            () =>
              `Debts and dues are ${pc(c!.debts[0].share * 100)} of everything it owns, ${debt! > 0.5 ? 'up' : debt! < -0.5 ? 'down' : 'unchanged'} in a year`,
          ],
          [4, on(real, (v) => ramp(v, 0.4, 1)), () => `Cash earned was ${pc(real! * 100)} of the profit shown`],
        ],
  );

  const x6 = p.own6 - p.nifty6;
  const far = (p.ltp / p.high52 - 1) * 100;
  part('Price trend', [
    [5, p.ltp > p.sma200 ? 1 : 0, () => `Price is ${p.ltp > p.sma200 ? 'above' : 'below'} its 200-day average ${two(p.sma200)}`],
    [4, p.sma50 > p.sma200 ? 1 : 0, () => `The 50-day average is ${p.sma50 > p.sma200 ? 'above' : 'below'} the 200-day average`],
    [6, ramp(x6, -10, 15), () => `${Math.abs(x6).toFixed(0)}% ${x6 >= 0 ? 'better' : 'worse'} than the Nifty in half a year`],
    [5, ramp(far, -35, -8), () => `${Math.abs(far).toFixed(0)}% below its highest price of the year`],
  ]);

  const against = (k: string) => {
    const r = c?.ratios[k];
    if (!r || r.own === null || r.sector === null || r.sector <= 0) return null;
    return r.own <= 0 ? 9 : r.own / r.sector;
  };
  const cheap = (k: string, of: number): [number, number | null, () => string] => {
    const v = against(k);
    return [
      of,
      on(v, (q) => ramp(q, 1.6, 0.8)),
      () =>
        c!.ratios[k].own! <= 0
          ? `${k} is negative`
          : `${k} is ${c!.ratios[k].own!.toFixed(1)}, its sector ${c!.ratios[k].sector!.toFixed(1)}`,
    ];
  };
  part('Value', kind === 'bank' ? [cheap('P/B', 9), cheap('P/E', 6)] : [cheap('P/E', 7), cheap('EV/EBITDA', 4), cheap('P/B', 4)]);

  const count = (t: string) => (news ?? []).filter((x) => x.tone === t).length;
  const good = count('good');
  const poor = count('bad');
  const awful = (news ?? []).find((x) => x.tone === 'very bad');
  part('News', [
    [
      10,
      news === null ? null : awful ? 0 : clamp(0.5 + (good - poor) * 0.15),
      () =>
        !news!.length
          ? 'No news in the last 7 days'
          : awful
            ? `Very bad news: ${awful.title}`
            : `${news!.length} headlines in 7 days, ${good} good and ${poor} bad`,
    ],
  ]);

  const owner = (k: string) => c?.owners[k] ?? [];
  const big = ['promoters', 'fii', 'mutual_funds', 'other_dii'].map(owner).filter((a) => a.length > 1);
  const moved = big.length >= 3 ? big.reduce((q, a) => q + a[0].value - a.at(-1)!.value, 0) : null;
  part('Owners', [
    [
      5,
      on(moved, (v) => ramp(v, -3, 2)),
      () => `Promoters and funds together own ${Math.abs(moved!).toFixed(1)}% ${moved! >= 0 ? 'more' : 'less'} than a year ago`,
    ],
  ]);

  const of = parts.reduce((q, x) => q + x.of, 0);
  const score = of ? Math.round((parts.reduce((q, x) => q + x.got, 0) / of) * 100) : 0;
  const plan = planFor(c, p, p3, pq);
  // Results, strength and value together are 65 points. With less than half of them nobody can judge a company.
  const known = parts[0].of + parts[1].of + parts[3].of;
  if (!c || known < 33) return { call: 'NO DATA', score, parts, blocks: ['Not enough company data to judge this share.'], plan: null };
  const blocks: string[] = [];
  if (awful) blocks.push(`Very bad news: ${awful.title}`);
  if (lossNow) blocks.push('The company made a loss last year.');
  if (p.ltp <= p.sma200) blocks.push('The price is below its 200-day average. Wait until it is above.');
  if (score >= BUY_FROM && !plan) blocks.push('The price already counts on a lot of growth. The possible gain is too small for the risk.');
  const call: Call = score >= BUY_FROM && !blocks.length ? 'BUY' : score >= HOLD_FROM && !awful ? 'HOLD' : 'AVOID';
  return { call, score, parts, blocks: score >= HOLD_FROM ? blocks : [], plan: call === 'BUY' ? plan : null };
}

/** Buy range, stop loss and exits. Null when the possible gain is less than one and a half times the risk. */
function planFor(c: Company | null, p: PriceSide, p3: number | null, pq: number | null): Plan | null {
  const hi = Math.min(p.ltp * 1.02, p.sma50 * 1.08);
  const lo = Math.max(p.sma200, hi * 0.94);
  if (!(hi > lo)) return null;
  const mid = (lo + hi) / 2;
  const stop = Math.min(mid * 0.88, Math.max(p.sma200 * 0.93, mid * 0.8));
  const risk = mid - stop;
  const pe = c?.ratios['P/E'];
  const known = [p3, pq].filter((v): v is number => v !== null);
  const how = [
    `Buy range: up to 2% above today’s price, not more than 8% above the 50-day average ${two(p.sma50)}, and not below the 200-day average ${two(p.sma200)}.`,
    `Stop loss: 7% below the 200-day average, but 12% to 20% below the middle of the buy range. It counts on the closing price of a week.`,
  ];
  let x2: number;
  if (pe?.own && pe.own > 0 && known.length) {
    // Two years of careful growth, and a price for each rupee of profit that moves half way to the sector if the share is the costlier one
    const g = Math.min(20, Math.max(0, known.reduce((a, v) => a + v, 0) / known.length));
    const fair = pe.sector && pe.sector > 0 ? Math.min(pe.own, (pe.own + pe.sector) / 2) : pe.own;
    x2 = p.ltp * (1 + g / 100) ** 2 * (fair / pe.own);
    how.push(
      `Exit price 2: profit growing ${g.toFixed(0)}% a year for two years (never counted above 20%), at a P/E of ${fair.toFixed(1)}. Today it is ${pe.own.toFixed(1)}.`,
    );
  } else {
    x2 = mid + 3 * risk;
    how.push('Exit price 2: three times the risk, because P/E or growth is not known.');
  }
  if (x2 < mid + 1.5 * risk) return null;
  x2 = Math.min(x2, mid + 5 * risk);
  how.push('Exit price 1: half way. Sell half there and move the stop loss to your buying price.');
  return { lo, hi, stop, x1: (mid + x2) / 2, x2, how };
}

/** Should a share you own be kept? Checked in this order. */
export function keep(v: Verdict, p: PriceSide, bought: number, weekClose: number): { call: 'HOLD' | 'SELL' | 'NO DATA'; why: string } {
  const awful = v.parts.find((x) => x.name === 'News')?.lines.find((x) => x.text.startsWith('Very bad news'));
  if (awful) return { call: 'SELL', why: awful.text };
  const stop = Math.max(p.sma200 * 0.93, bought * 0.8);
  if (weekClose < stop) return { call: 'SELL', why: `Last week closed at ${two(weekClose)}, below the stop loss ${two(stop)}` };
  if (v.call === 'NO DATA') return { call: 'NO DATA', why: 'Company data is missing' };
  if (v.score < 40) return { call: 'SELL', why: `Only ${v.score} of 100 points` };
  return { call: 'HOLD', why: `${v.score} of 100 points. Stop loss ${two(stop)} on a weekly close` };
}

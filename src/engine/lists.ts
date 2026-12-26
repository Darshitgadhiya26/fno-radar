import { Stock, isoDay } from './core';

/** Stock and option-contract lists. Fyers publishes the exchange's own lists for anyone to read; exchange numbers are the same at every broker. */
const BASE = 'https://public.fyers.in/sym_details/';
const INDEX: Record<string, string> = { NIFTY: 'NSE_INDEX|Nifty 50', BANKNIFTY: 'NSE_INDEX|Nifty Bank', FINNIFTY: 'NSE_INDEX|Nifty Fin Service', MIDCPNIFTY: 'NSE_INDEX|NIFTY MID SELECT' };
const NAMES: Record<string, string> = { NIFTY: 'Nifty 50', BANKNIFTY: 'Bank Nifty', FINNIFTY: 'Fin Nifty', MIDCPNIFTY: 'Midcap Nifty' };
export interface Lists { stocks: Stock[]; contracts: Record<string, [number, string | null, string | null][]> }
const rows = async (f: string) => { const r = await fetch(BASE + f); if (!r.ok) throw new Error(f + ' ' + r.status); return (await r.text()).split('\n').map((x) => x.split(',')).filter((x) => x.length > 16); };

export async function fetchLists(today: string): Promise<Lists> {
  const [cm, fo] = await Promise.all([rows('NSE_CM.csv'), rows('NSE_FO.csv')]), out = new Map<string, Stock>(), contracts: Lists['contracts'] = {};
  const add = (symbol: string, name: string, key: string, isIndex: boolean) => out.set(symbol, { symbol, name, key, futKey: null, lot: 1, isIndex, expiries: [] });
  for (const [s, k] of Object.entries(INDEX)) add(s, NAMES[s], k, true);
  // Series EQ only: the exchange does not allow intraday trades in the others
  for (const x of cm) if (/^NSE:.+-EQ$/.test(x[9]) && /^INE/.test(x[5])) add(x[9].slice(4, -3), x[1], 'NSE_EQ|' + x[5], false);
  const fut = new Map<string, [number, string][]>(), chain = new Map<string, Map<number, [number, string | null, string | null]>>();
  for (const x of fo) {
    const s = out.get(x[13]), exp = +x[8], day = isoDay((exp + 19800) / 86400 | 0); if (!s || !exp || day < today) continue; const key = 'NSE_FO|' + x[12]; (s.lots ??= {})[day] = +x[3];
    if (x[16] === 'XX') { const f = fut.get(s.symbol) ?? []; f.push([exp, key]); fut.set(s.symbol, f); if (exp === Math.min(...f.map((q) => q[0]))) { s.futKey = key; s.futEnds = day; s.lot = +x[3]; } continue; }
    const id = s.symbol + '|' + day; let m = chain.get(id); if (!m) { chain.set(id, (m = new Map())); s.expiries.push(day); }
    const k = +x[15], r = m.get(k) ?? [k, null, null]; r[x[16] === 'CE' ? 1 : 2] = key; m.set(k, r);
  }
  for (const [symbol, f] of fut) { const s = out.get(symbol)!, next = f.sort((a, b) => a[0] - b[0])[1]; s.futNext = next?.[1]; if (next) s.futNextEnds = isoDay((next[0] + 19800) / 86400 | 0); }
  for (const s of out.values()) { s.expiries.sort(); for (const e of s.expiries.slice(0, 4)) contracts[s.symbol + '|' + e] = [...chain.get(s.symbol + '|' + e)!.values()].sort((a, b) => a[0] - b[0]); s.expiries = s.expiries.slice(0, 4); }
  const stocks = [...out.values()].filter((s) => !s.isIndex || s.futKey); if (stocks.length < 500) throw new Error('short list'); return { stocks, contracts };
}

import { useEffect, useMemo, useState } from 'react';
import { MarketView, Row, day, price, signed, useApi } from '../api';
import { useEvery } from '../hooks';

export const LISTS = [
  ['up', 'Rising'],
  ['down', 'Falling'],
  ['vol', 'Volume'],
  ['high', 'At high'],
  ['low', 'At low'],
] as const;

/** Everything the market page shows, worked out from the live prices. Each design draws it in its own way. */
export function useMarket() {
  const api = useApi();
  const [talking, setTalking] = useState(false);
  const [view, setView] = useState<MarketView | null>(null);
  const [fno, setFno] = useState(true);
  const [sector, setSector] = useState<string | null>(null);
  const [list, setList] = useState<(typeof LISTS)[number][0]>('up');
  const stocks = api.snap!.rows.filter((r) => r.fno);
  const nifty = api.snap!.indices.find((r) => r.symbol === 'NIFTY')!;
  const pool = fno
    ? stocks
    : api
        .snap!.rows.filter((r) => !r.fno)
        .sort((x, y) => y.turn - x.turn)
        .slice(0, 260);
  const headline = useMemo(() => {
    const a = stocks,
      up = a.filter((r) => r.chg > 0).length,
      dn = a.filter((r) => r.chg < 0).length,
      n = a.length;
    return !n
      ? 'Loading prices'
      : up === dn
        ? `An even day: ${up} rising, ${dn} falling`
        : `${Math.max(up, dn)} of ${n} F&O stocks ${api.snap!.open ? 'are ' + (up > dn ? 'rising' : 'falling') : 'closed ' + (up > dn ? 'higher' : 'lower')}`;
  }, [stocks, api.snap]);
  const range = useMemo(() => {
    const s = api.snap!,
      n = nifty,
      v = s.indices.find((r) => r.symbol === 'VIX');
    if (!n || !v?.ltp) return null;
    const prev = n.ltp / (1 + n.chg / 100),
      one = v.ltp / Math.sqrt(252),
      lo = prev * (1 - one / 100),
      hi = prev * (1 + one / 100),
      k = n.chg / one;
    return {
      lo,
      hi,
      prev,
      now: n.ltp,
      at: Math.min(98, Math.max(2, 50 + k * 37.5)),
      text: `India VIX at ${v.ltp.toFixed(1)} means about ±${one.toFixed(2)}% on two days out of three. ${Math.abs(k) > 1 ? 'Today is outside that.' : `Nifty has moved ${Math.round(Math.abs(k) * 100)}% of it.`}`,
    };
  }, [api.snap, nifty]);
  const sectors = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of stocks) m.set(r.sector, [...(m.get(r.sector) ?? []), r]);
    return [...m]
      .map(([name, a]) => ({ name, n: a.length, up: a.filter((r) => r.chg > 0).length, avg: a.reduce((s, r) => s + r.chg, 0) / a.length }))
      .sort((a, b) => b.avg - a.avg);
  }, [stocks]);
  const lines = useMemo(() => {
    const s = api.snap!,
      n = nifty,
      g = sectors,
      out: string[] = [];
    if (!n) return out;
    const is = s.open ? 'is' : 'closed';
    out.push(
      `Nifty ${is} ${n.chg === 0 ? 'unchanged' : (n.chg > 0 ? 'up ' : 'down ') + Math.abs(n.chg).toFixed(2) + '%'} at ${price(n.ltp)}${n.tag.includes('pdl') ? ', below yesterday’s low' : n.tag.includes('pdh') ? ', above yesterday’s high' : ', inside yesterday’s range'}.`,
    );
    if (g.length > 2)
      out.push(
        `${g[0].name} ${s.open ? 'leads' : 'led'} (${signed(g[0].avg)}%) and ${g.at(-1)!.name} ${s.open ? 'lags' : 'lagged'} (${signed(g.at(-1)!.avg)}%).`,
      );
    const big = stocks.filter((r) => r.turn >= 50 || !s.open).sort((a, b) => Math.abs(b.chg) - Math.abs(a.chg))[0];
    if (big) out.push(`${big.symbol} moved most, ${signed(big.chg, 1)}% on ${big.vol.toFixed(1)} times its usual volume.`);
    if (s.expiry)
      out.push(
        s.expiry === s.now.slice(0, 10)
          ? 'Nifty options expire today, so prices can swing hard in the last hour.'
          : `Nifty options next expire on ${day(s.expiry, true)}.`,
      );
    return out;
  }, [api.snap, nifty, sectors, stocks]);
  const tide = useMemo(() => {
    const b = view?.breadth,
      pc = (b?.up ?? []).map((u, i) => (100 * u) / Math.max(1, u + b!.down[i])),
      n = pc.length,
      at = (i: number) => `${((i / 74) * 100).toFixed(1)} ${(60 - pc[i] * 0.6).toFixed(1)}`,
      line = pc.map((_, i) => (i ? 'L' : 'M') + at(i)).join(' '),
      now = pc.at(-1) ?? 0,
      was = pc[Math.max(0, n - 7)] ?? 0,
      d = now - was;
    return {
      n,
      line,
      w: Math.max(0, ((n - 1) / 74) * 100),
      area: n ? `${line} L${(((n - 1) / 74) * 100).toFixed(1)} 60 L0 60Z` : '',
      title: !n
        ? 'Market breadth'
        : `${Math.round(now)}% of stocks are up${Math.abs(d) < 4 ? ', steady' : d > 0 ? ', improving' : ', weakening'}`,
    };
  }, [view]);
  const movers = useMemo(() => {
    const a = api.snap!.rows.filter((r) => r.turn >= 5),
      k = list,
      by = (f: (r: Row) => number) => [...a].sort((x, y) => f(y) - f(x)).slice(0, 10);
    return k === 'up'
      ? by((r) => r.chg)
      : k === 'down'
        ? by((r) => -r.chg)
        : k === 'vol'
          ? by((r) => r.vol)
          : a
              .filter((r) => r.tag.includes(k))
              .sort((x, y) => y.vol - x.vol)
              .slice(0, 10);
  }, [api.snap, list]);
  const wide = Math.max(0.5, ...sectors.map((s) => Math.abs(s.avg)));
  const best = useMemo(() => {
    const s = api.snap!;
    return s.setups.filter((x) => s.kinds[x.kind].verdict !== 'loses' && (x.state === 'Ready' || x.state === 'Running')).slice(0, 4);
  }, [api.snap]);
  useEvery(() => void api.call<MarketView>('market').then(setView, () => {}), 10000);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  function pick(n: string) {
    setFno(true);
    setSector((s) => (s === n ? null : n));
  }

  function listen() {
    if (talking) {
      speechSynthesis.cancel();
      setTalking(false);
      return;
    }
    if (api.say(headline + '. ' + lines.join(' '))) {
      setTalking(true);
      const t = setInterval(() => {
        if (!speechSynthesis.speaking) {
          setTalking(false);
          clearInterval(t);
        }
      }, 500);
    }
  }
  return {
    headline,
    lines,
    range,
    stocks,
    pool,
    movers,
    sectors,
    wide,
    tide,
    best,
    view,
    fno,
    setFno,
    sector,
    pick,
    list,
    setList,
    talking,
    listen,
  };
}

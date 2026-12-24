import { Bars, DAY, MIN, OPEN, emptyBars, r2 } from '../src/engine/core';
import { random } from '../src/engine/proof';
/** Made-up random-walk prices, for tests only. Nothing can predict them. drift above 0 adds real intraday trends, to prove the test can find an edge when there is one. */
export function fake(seed: number, drift: number, days: number, stocks: number) {
  const rnd = random(seed), g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()), list: number[] = [], sub = 5; for (let d = 20000; list.length < days; d++) { const w = new Date(d * DAY).getUTCDay(); if (w > 0 && w < 6) list.push(d); }
  const nb = days * 75, mkt = Float64Array.from({ length: nb * sub }, () => g() * 0.00028);
  const make = (px: number, beta: number, vol: number, baseVol: number): Bars => {
    const b = emptyBars(nb); let trend = 0;
    for (let i = 0; i < nb; i++) {
      const slot = i % 75; if (!slot) { px *= 1 + g() * 0.004; trend = drift * g(); } const o = px; let h = px, l = px, move = 0;
      for (let s = 0; s < sub; s++) { const r = beta * mkt[i * sub + s] + vol * g() + trend; px *= 1 + r; move += Math.abs(r); h = Math.max(h, px); l = Math.min(l, px); }
      b.t[i] = list[Math.floor(i / 75)] * DAY + (OPEN + slot * 5) * MIN; b.o[i] = r2(o); b.h[i] = r2(h); b.l[i] = r2(l); b.c[i] = r2(px); b.v[i] = baseVol && Math.round(baseVol * (0.6 + 1.6 * ((slot - 37) / 37) ** 2) * (0.5 + (move / (sub * vol)) * 0.5) * Math.exp(0.4 * g()));
    } return b;
  };
  return { nifty: make(25000, 1, 0.0001, 0), stocks: Array.from({ length: stocks }, (_, i) => ({ symbol: 'S' + i, bars: make(200 + rnd() * 3000, 0.6 + rnd(), 0.0005 + rnd() * 0.0004, 20000 + rnd() * 90000) })) };
}

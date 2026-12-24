import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  LineSeries,
  LineStyle,
  UTCTimestamp,
  createChart,
} from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import { css, useApi } from '../api';
import './Chart.css';

export interface ChartBar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  vwap?: number;
  ema?: number;
}
export type Study = 'ema50' | 'bands' | 'super' | 'rsi';
export interface Level {
  price: number;
  title: string;
  color: '--long' | '--short' | '--soft' | '--accent' | '--amber';
  solid?: boolean;
}

const LINE = { lineWidth: 2 as const, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };

/** Draws one candle chart with lightweight-charts. The React part below only passes it new data. */
class PriceChart {
  private chart?: IChartApi;
  private candles!: ISeriesApi<'Candlestick'>;
  private volume!: ISeriesApi<'Histogram'>;
  private vwap: ISeriesApi<'Line'>[] = [];
  private ema!: ISeriesApi<'Line'>;
  private lines: IPriceLine[] = [];
  private now?: IPriceLine;
  private fitted = '-';
  constructor(private box: HTMLElement) {}
  remove() {
    this.chart?.remove();
    this.chart = undefined;
  }
  /** Between downloads the newest candle still follows the live price. */
  follow(b: ChartBar | undefined, p: number | null) {
    if (!this.chart) return;
    if (p && b) this.candles.update({ time: b.t as UTCTimestamp, open: b.o, high: Math.max(b.h, p), low: Math.min(b.l, p), close: p });
    this.tag(p ?? b?.c, b?.o);
  }
  /** The price on the right edge, coloured by the newest candle. */
  tag(p?: number, o = 0) {
    if (!p) return;
    const x = {
      price: p,
      color: css(p >= o ? '--long' : '--short'),
      axisLabelTextColor: css('--bg'),
      lineWidth: 1 as const,
      lineStyle: LineStyle.Dotted,
      axisLabelVisible: true,
      title: '',
    };
    if (this.now) this.now.applyOptions(x);
    else this.now = this.candles.createPriceLine(x);
  }
  private make() {
    const c = (this.chart = createChart(this.box, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: css('--soft'),
        fontFamily: css('--font'),
        fontSize: 12,
      },
      grid: { vertLines: { visible: false }, horzLines: { color: css('--line') } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.06, bottom: 0.2 } },
      timeScale: { timeVisible: true, borderVisible: false },
      handleScroll: { vertTouchDrag: false },
      crosshair: { mode: 0 },
    }));
    const up = css('--long'),
      dn = css('--short');
    this.volume = c.addSeries(HistogramSeries, {
      priceScaleId: 'v',
      priceFormat: { type: 'volume' },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    c.priceScale('v').applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    this.candles = c.addSeries(CandlestickSeries, {
      upColor: 'transparent',
      borderUpColor: up,
      wickUpColor: up,
      downColor: dn,
      borderDownColor: dn,
      wickDownColor: dn,
      lastValueVisible: false,
      priceLineVisible: false,
    });
    this.ema = c.addSeries(LineSeries, { ...LINE, color: css('--amber') });
  }
  draw(b: ChartBar[], view: string) {
    if (!b.length) return;
    if (!this.chart) this.make();
    const t = (x: ChartBar) => x.t as UTCTimestamp,
      soft = css('--line');
    this.candles.setData(b.map((x) => ({ time: t(x), open: x.o, high: x.h, low: x.l, close: x.c })));
    this.volume.setData(b.map((x) => ({ time: t(x), value: x.v, color: soft })));
    this.ema.setData(b.filter((x) => x.ema !== undefined).map((x) => ({ time: t(x), value: x.ema! })));
    // VWAP restarts every morning, so each day is its own line
    const days: ChartBar[][] = [];
    for (const x of b)
      if (x.vwap !== undefined) {
        const q = days.at(-1);
        if (q && x.t - q.at(-1)!.t < 36000) q.push(x);
        else days.push([x]);
      }
    while (this.vwap.length < days.length) this.vwap.push(this.chart!.addSeries(LineSeries, { ...LINE, color: css('--accent') }));
    this.vwap.forEach((s, i) => s.setData((days[i] ?? []).map((x) => ({ time: t(x), value: x.vwap! }))));
    if (this.fitted !== view) {
      this.fitted = view;
      const n = b.length,
        room = Math.max(40, Math.round(this.box.clientWidth / 7));
      if (n > room) this.chart!.timeScale().setVisibleLogicalRange({ from: n - room, to: n + 3 });
      else this.chart!.timeScale().fitContent();
    }
  }
  private extra: ISeriesApi<'Line'>[] = [];
  /** Indicators worked out from the candles on screen. */
  study(b: ChartBar[], on: ReadonlySet<Study>) {
    if (!this.chart) return;
    this.extra.forEach((s) => {
      try {
        this.chart!.removeSeries(s);
      } catch {
        /* went with the old chart */
      }
    });
    this.extra = [];
    if (b.length < 25) return;
    const t = (i: number) => b[i].t as UTCTimestamp,
      c = b.map((x) => x.c);
    const add = (v: (number | null)[], color: string, pane = 0, more: object = {}) => {
      const s = this.chart!.addSeries(LineSeries, { ...LINE, lineWidth: 1, color, ...more }, pane);
      s.setData(v.flatMap((y, i) => (y === null ? [] : [{ time: t(i), value: y }])));
      this.extra.push(s);
      return s;
    };
    if (on.has('ema50')) {
      let e = c[0];
      add(
        c.map((x, i) => {
          e += (2 / 51) * (x - e);
          return i < 25 ? null : e;
        }),
        css('--soft'),
        0,
        { lineWidth: 2 },
      );
    }
    if (on.has('bands')) {
      const m = c.map((_, i) => {
        if (i < 19) return null;
        const w = c.slice(i - 19, i + 1),
          a = w.reduce((p, q) => p + q, 0) / 20;
        return [a, Math.sqrt(w.reduce((p, q) => p + (q - a) ** 2, 0) / 20)];
      });
      for (const k of [2, -2])
        add(
          m.map((x) => x && x[0] + k * x[1]),
          css('--accent'),
        );
    }
    if (on.has('super')) {
      let atr = b[0].h - b[0].l,
        up = 0,
        dn = 0,
        dir = 1;
      const s = this.chart!.addSeries(LineSeries, { ...LINE }, 0);
      s.setData(
        b
          .map((x, i) => {
            if (i) atr += (Math.max(x.h - x.l, Math.abs(x.h - c[i - 1]), Math.abs(x.l - c[i - 1])) - atr) / 10;
            const mid = (x.h + x.l) / 2,
              u = mid - 3 * atr,
              d = mid + 3 * atr;
            up = i && c[i - 1] > up ? Math.max(u, up) : u;
            dn = i && c[i - 1] < dn ? Math.min(d, dn) : d;
            if (i) dir = dir > 0 ? (x.c < up ? -1 : 1) : x.c > dn ? 1 : -1;
            return { time: t(i), value: dir > 0 ? up : dn, color: css(dir > 0 ? '--long' : '--short') };
          })
          .slice(12),
      );
      this.extra.push(s);
    }
    if (on.has('rsi')) {
      let u = 0,
        d = 0;
      const s = add(
        c.map((x, i) => {
          if (!i) return null;
          const m = x - c[i - 1];
          u += (Math.max(m, 0) - u) / 14;
          d += (Math.max(-m, 0) - d) / 14;
          return i < 15 ? null : u + d ? (100 * u) / (u + d) : 50;
        }),
        css('--brand'),
        1,
        { lastValueVisible: true, autoscaleInfoProvider: () => ({ priceRange: { minValue: 10, maxValue: 90 } }) },
      );
      for (const p of [30, 70])
        s.createPriceLine({
          price: p,
          color: css('--line'),
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
          title: '',
        });
      this.chart!.panes()[1]?.setHeight(90);
    }
  }
  mark(list: Level[]) {
    if (!this.chart) return;
    this.lines.forEach((l) => this.candles.removePriceLine(l));
    this.lines = list
      .filter((l) => l.price > 0)
      .map((l) =>
        this.candles.createPriceLine({
          price: l.price,
          title: l.title,
          color: css(l.color),
          lineWidth: l.solid ? 2 : 1,
          lineStyle: l.solid ? LineStyle.Solid : LineStyle.Dashed,
          axisLabelVisible: !!l.solid,
        }),
      );
  }
}

export function Chart({
  bars,
  levels = NONE,
  view = '',
  last = null,
  studies = OFF,
}: {
  bars: ChartBar[];
  levels?: Level[];
  view?: string;
  last?: number | null;
  studies?: ReadonlySet<Study>;
}) {
  const { theme, design } = useApi(),
    box = useRef<HTMLDivElement>(null),
    chart = useRef<PriceChart>(null);
  // The chart paints its own pixels, so a new theme or design needs a new chart
  useEffect(() => {
    chart.current = new PriceChart(box.current!);
    return () => {
      chart.current?.remove();
      chart.current = null;
    };
  }, [theme, design]);
  useEffect(() => {
    chart.current?.draw(bars, view);
    chart.current?.study(bars, studies);
    chart.current?.follow(bars.at(-1), last);
  }, [bars, view, theme, design]);
  useEffect(() => chart.current?.mark(levels), [levels, bars, theme, design]);
  useEffect(() => chart.current?.study(bars, studies), [studies]);
  useEffect(() => chart.current?.follow(bars.at(-1), last), [last]);
  return <div className="part c-chart" ref={box} />;
}
const NONE: Level[] = [];
const OFF: ReadonlySet<Study> = new Set();

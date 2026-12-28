import { BAR, CLOSE, DAY, MIN, OPEN } from './core';

/** How far a price can be trusted. Closed: the market is shut and this is the last price of the session. Off, bad and none come from quality.ts. */
export type Fresh = 'live' | 'delayed' | 'old' | 'closed' | 'off' | 'bad' | 'none';
export const LIVE = MIN, DELAYED = 15 * MIN;
/** A new paper trade needs a price from the last two minutes. Getting out may use one up to 15 minutes old. */
export const ENTRY_AGE = 2 * MIN, EXIT_AGE = DELAYED;

/** `at` is when the last trade happened, not when it was downloaded. 0 means no trade today. */
export function freshness(now: number, open: boolean, at: number): Fresh {
  if (!open) return 'closed';
  const age = now - at;
  return at > 0 && age <= LIVE ? 'live' : at > 0 && age <= DELAYED ? 'delayed' : 'old';
}

/** When a price was last read by this site, and when its trade happened. Indian clock in ms, 0 when it never was. */
export interface Seen { read: number; traded: number; fresh: Fresh; /** Read from one-minute candles, so never the trade of this moment. */ byMinute?: boolean }
/**
 * Upstox adds a minute to its candles about 25 seconds after it ends (measured on 28 Dec 2026: the 14:57 minute was missing at 14:58:24 and there
 * a second later). Longer candles are made of the same minutes, so until then a finished 5-minute candle still misses its last minute.
 */
export const SETTLE = 30_000;
/** A candle only says that its last trade came before it ended. One that is still being made holds the minutes that Upstox had by then, not this moment. */
export function tradedBy(start: number, minutes: number, now: number) {
  const end = start + minutes * MIN; if (minutes === 1 || end <= now - SETTLE) return Math.min(now, end);
  return Math.min(now, end, Math.max(start + MIN, Math.floor((now - SETTLE) / MIN) * MIN));
}

/** Finished 5-minute candles there should be today by the time they were read, and how many are not there. */
export function gaps(day: number, readAt: number, have: number) {
  const from = day * DAY + OPEN * MIN, to = Math.min(readAt - SETTLE, day * DAY + CLOSE * MIN), want = Math.max(0, Math.floor((to - from) / BAR));
  return { want, missing: Math.max(0, want - have) };
}
/** The newest candle can be a few seconds late, and one quiet spell is normal. More than a tenth missing is not. */
export const tooMany = (g: { want: number; missing: number }) => g.missing > Math.max(1, g.want * 0.1);

export const ago = (ms: number) => {
  const m = Math.round(ms / MIN);
  return m < 1 ? 'less than a minute' : m < 60 ? `${m} minute${m === 1 ? '' : 's'}` : `${Math.round(m / 60)} hour${Math.round(m / 60) === 1 ? '' : 's'}`;
};

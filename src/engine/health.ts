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
export interface Seen { read: number; traded: number; fresh: Fresh }
/** A candle only says that its last trade came before it ended. A candle still being made was read just now. */
export const tradedBy = (start: number, minutes: number, now: number) => Math.min(now, start + minutes * MIN);

/** Finished 5-minute candles there should be today by the time they were read, and how many are not there. */
export function gaps(day: number, readAt: number, have: number) {
  const from = day * DAY + OPEN * MIN, to = Math.min(readAt - 4000, day * DAY + CLOSE * MIN), want = Math.max(0, Math.floor((to - from) / BAR));
  return { want, missing: Math.max(0, want - have) };
}
/** The newest candle can be a few seconds late, and one quiet spell is normal. More than a tenth missing is not. */
export const tooMany = (g: { want: number; missing: number }) => g.missing > Math.max(1, g.want * 0.1);

export const ago = (ms: number) => {
  const m = Math.round(ms / MIN);
  return m < 1 ? 'less than a minute' : m < 60 ? `${m} minute${m === 1 ? '' : 's'}` : `${Math.round(m / 60)} hour${Math.round(m / 60) === 1 ? '' : 's'}`;
};

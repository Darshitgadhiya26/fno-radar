import type { useMarket } from '../screens/useMarket';

/** The share of stocks above yesterday's close, from 9:15 to now. */
export function Tide({ tide }: { tide: ReturnType<typeof useMarket>['tide'] }) {
  if (tide.n < 2) return null;
  return (
    <>
      <svg className="tide" viewBox="0 0 100 60" preserveAspectRatio="none" role="img" aria-label={tide.title}>
        <rect className="bad" height="60" width={tide.w} />
        <path className="good" d={tide.area} />
        <line x1="0" x2="100" y1="30" y2="30" />
        <path className="edge" d={tide.line} />
      </svg>
      <div className="axis">
        <span>9:15</span>
        <span>Half</span>
        <span>15:30</span>
      </div>
    </>
  );
}

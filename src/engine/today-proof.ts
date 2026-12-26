import type { PlanProof } from './today';

/** Real result of the plan with two exits on 5-minute NSE prices. Copied from the test in the app, never written by hand. */
export const TODAY_PROOF: PlanProof | null = {
  ranAt: '2026-12-26T16:25:00.032',
  from: '2025-07-02',
  split: '2026-07-16',
  to: '2026-12-23',
  stocks: 80,
  kinds: {
    trend: { all: [38628, 46.7, -0.154], last: [11570, 46.6, -0.158], low: -0.189, high: -0.124, pct: -0.119 },
    pullback: { all: [10681, 46.4, -0.205], last: [3243, 46.2, -0.206], low: -0.258, high: -0.158, pct: -0.127 },
    snapback: { all: [7538, 44, -0.377], last: [2263, 42.8, -0.397], low: -0.469, high: -0.326, pct: -0.167 },
    opening: { all: [3575, 47.5, -0.101], last: [1048, 50.1, -0.027], low: -0.09, high: 0.035, pct: -0.03 },
    level: { all: [7383, 47.9, -0.137], last: [2326, 48.7, -0.123], low: -0.175, high: -0.072, pct: -0.103 },
    leaders: { all: [3650, 46.7, -0.064], last: [1100, 48.9, -0.037], low: -0.075, high: 0.002, pct: -0.062 },
  },
};

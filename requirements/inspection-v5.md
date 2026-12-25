# FNO Radar v5: inspection report

Phase 1 of the v5 brief. Inspected on 25 December 2026, branch `fno-radar-v5`, commit `2298794` (same as `main`).
No application code was changed.

## Result in short

- The code is healthy: the type check passes and all 21 existing tests pass.
- 20 of the 78 new requirements reuse something that already exists.
- Six faults were found and proved. Four can let a paper trade break the risk limit or fill at a wrong or old price.
  They come first in the build order.
- No signal type has passed testing. Smart Opportunities must therefore say NO TRADE until one does.
- Upstox allows its data for private use only. The present page is public. This needs a decision (requirement 60).

## How the app is built

| Part | Where | What it does |
|---|---|---|
| Screens | `src/screens` (15 pages). The Market page is drawn by each design | React |
| Building blocks | `src/design/kit.tsx`, `design/pro`, `design/astryx` | One screen, two designs. New pages use the same blocks |
| Shared state | `src/api.ts`, `src/hooks.ts` | Asks the engine for data every 1 to 2 seconds |
| Engine | `src/engine` (about 1,000 lines, runs in a web worker) | Prices, indicators, signals, tests, paper trades |
| Storage | `src/engine/store.ts` (IndexedDB), `src/format.ts` (localStorage) | Saved in this browser only |
| Tests | `test/selftest.mjs` | 21 checks, about 9 seconds |

There is no server, no login and no database. Size for a first visit: about 175 KB of code plus 25 KB for the engine
(compressed, without fonts). Astryx adds about 335 KB when it is chosen.

### Where prices come from

| Source | Used for | Login |
|---|---|---|
| Upstox candles, 1 and 5 minutes and daily | Charts, signals, tests, paper prices | Works without |
| Upstox quotes, option chain, WebSocket | Tick-by-tick prices, full chain | Free read-only token |
| Fyers contract list | Stock names, lot sizes, expiries, strikes | None |

### Saved data that v5 must keep

- IndexedDB `fno-radar`: `rules2` (settings and token), `trades2` (paper trades), `watch`, `alerts`, `record3` (signal results),
  `proof2` (own test), `lists2`, `holidays`, `spent`, and price history under `c2:`.
- localStorage: `theme`, `design`, `learnt`, `lang`, `steps`, `studies`, `charts`, `chartsN`, `screens`.

New fields will be optional, so old trades and settings open unchanged.

## Faults found

Each was reproduced by running the engine code with made-up inputs.

| No. | Fault | Proof | Where |
|---|---|---|---|
| 54 | Futures and option paper trades ignore the risk limit. One lot always opens | Limit ₹500. A Nifty future with a 100-point stop opened with ₹6,500 at risk. A ₹180 option opened with ₹11,700 of premium | `trades.ts` 44, 45 |
| 55 | One lot size is used for every expiry | December lot 500, January lot 700: the app used 500 for both | `lists.ts` 19 |
| 56 | An option that has not traded today fills at its last session's price, marked as fresh | Fill price 55 from the last session, age shown 0 seconds | `scanner.ts` 275 |
| 57 | When a price read fails, an old price is used for the paper trade | A one-hour-old price was returned for a fill | `scanner.ts` 277 |
| 58 | Price age is counted from the download, not from the trade | A candle 90 minutes old was marked 0 minutes old | `scanner.ts` 103 |
| 59 | A late tick replaces a newer price. The trade time in the tick is not read | The older of two ticks, arriving second, won | `scanner.ts` 106, `feed.ts` |

About fault 55: Fyers' notice on the October 2026 lot revision says 27 stocks get bigger lots and 9 get special revisions from the
January 2027 expiry, while November and December keep the old size. The app opens the January expiry by default from
28 December.

Other gaps that are missing features, not faults:

- The same stock can be bought again and again. Three trades of ₹5,00,000 each opened on capital of ₹1,00,000.
- There is no margin check. A short strangle without a stop opened on capital of ₹1,00,000.
- Default capital is ₹1,00,000. The brief says not to assume an amount.
- A share trade that hit its stop while the site was closed is filled exactly at the stop, even if the price jumped past it.
- The signal test picks today's busiest stocks and looks back, so it has some survivorship bias.
- The test charges a flat 0.12% for every stock, whatever its spread.
- Only average test results are stored, so profit factor and drawdown need the test to run again.
- Supertrend and Bollinger are calculated only inside the chart. The scanner cannot use them yet.

The six signal algorithms were not found to be faulty. They stay as they are.

## Feature-to-code map

| v5 feature | Already there | To add |
|---|---|---|
| Beginner Mode (84 to 89) | `Learn.tsx`, `learn-text.ts` (word list in Gujarati and English), `reasons()` in `signals.ts`, `TradeLine` in the kit | A switch, tap-to-explain, reasons for and against, Gujarati text |
| Opportunity finder (99 to 105) | `Series` in `signals.ts`: VWAP, EMA, RSI, ADX, ATR, volume, yesterday's range, opening range. `insight.ts`: breadth and sectors. `scoreOf()` with 8 parts | New file `engine/market-type.ts` and `engine/ideas.ts`: market type, timeframe check, evidence groups, gate |
| Smart Opportunities page (106 to 109) | Kit blocks, `SignalCard`, `bill()` | New file `screens/Ideas.tsx` |
| Risk Manager (67 to 75) | `Rules` in `core.ts`, `stockQty()`, `day()` in `trades.ts`, Settings page | New file `engine/risk.ts`, one check used by every paper trade. New screen |
| Options (110 to 119) | `options.ts`: price, IV, delta, theta, vega. OI change in the chain | Bid, ask and quantities already arrive with the token and are thrown away today. Gamma, rho, basis, liquidity score |
| Paper trading (76 to 83) | `trades.ts`, `charges.ts`, replay after the site was closed | New file `engine/fills.ts`: spread, partial fills, rejection, jumps, expiry |
| Coach (120 to 123) | Journal numbers in `Trades.tsx`, notes | New file `engine/coach.ts`. Needs the conditions saved at entry (83) |
| Testing (90 to 98) | `proof.ts`: held-back period, confidence range, months. Look-ahead test | Trade list, more numbers, walk-forward, cost per stock, one pass rule |
| Data health (61 to 66) | Connection reasons and retry in `feed.ts`, growing waits from 3 to 60 seconds, warning when offline | Price state on every row, health panel, stop on old data |

## What the price source allows

Checked on 25 December 2026.

- **Private use.** The Upstox API usage policy allows analysis, storage and paper trading for your own private use. It does not allow
  showing its market data to other people, on free or paid sites, including educational and paper trading sites. It also says an
  Upstox account is needed. It does not mention the candle addresses that answer without a login.
- **Token.** The Analytics Token is free, read-only and lasts one year.
- **Option chain.** Sends bid, ask, their quantities, OI, yesterday's OI, IV, delta, gamma, theta and vega. It does not send rho.
- **IV history.** The option chain sends today's IV only. Prices of expired options are marked as an Upstox Plus feature. IV rank for
  stocks has to be collected day by day.
- **Requests.** 2,000 in 30 minutes. The scanner already plans for about 1,900, so new features must reuse what is downloaded.

Sources:

- https://upstox.com/developer/api-documentation/api-usage-policy
- https://upstox.com/developer/api-documentation/analytics-token/
- https://upstox.com/developer/api-documentation/get-pc-option-chain
- https://upstox.com/developer/api-documentation/get-expired-historical-candle-data
- https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication
- https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- https://fyers.in/notice-board/revision-in-market-lot-sizes-for-stock-and-index-derivative-contracts-on-nse-and-bse

## Private access: the choices

| Choice | Cost | Good | Not so good |
|---|---|---|---|
| Vercel with login | Free plan includes login protection | Works on every device, only you can open it | New address, so saved trades must be moved |
| One file on your device, repository private | Free | No website at all | Update by hand on each device. Saving trades from a file on a phone is not tested |
| Keep the public page | Free | Nothing changes | Does not fit the brief or the Upstox policy |

GitHub's free plan has no Pages for private repositories, and a paid personal plan still makes the page itself public.

## Not checked

- The app in an open market since the React rebuild. NSE opens on Monday 28 December at 9:15.
- A real Upstox token.
- The fields of the live contract list on this day. Fault 55 was proved with a made-up list in the same format.

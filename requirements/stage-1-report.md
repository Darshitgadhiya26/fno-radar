# FNO Radar v5: Stage 1 report

Requirements 54 to 75: safety fixes, data health and the Risk Manager. Built on 25 December 2026, branch `fno-radar-v5`.

## What was built

| No. | Result |
|---|---|
| 54 | Futures, options and strategies are refused when their planned loss is over the limit for one trade |
| 55 | Every expiry uses its own lot size from the exchange list |
| 56, 57 | A paper trade needs a price read at that moment and traded in the last 2 minutes. Closing accepts 15 minutes |
| 58, 59 | Price age counts from the trade. Late and repeated ticks are ignored |
| 61 to 66 | Data Health page, a Live / Delayed / Old label, missing candles, failed stocks, reconnects, clock check |
| 67 to 75 | Risk Manager page, a check before every paper trade, limits, warnings, emergency lock |

60 (private address) waits for access to Vercel.

## Rules used

- **Live**: last trade within 1 minute. **Delayed**: up to 15 minutes. **Old**: older, or no trade today.
- A new signal waits when Nifty prices are over 12 minutes old, when more than a tenth of the stock's candles are missing, or when its prices are old.
- Planned loss = loss at the stop + brokerage + taxes + slippage. Share quantity is chosen so that this fits the limit.
- Option loss at the stop comes from the option's own volatility. An option that expires today or tomorrow counts its full price as loss.
- Left today = daily limit - losses today - planned loss of open trades.
- Money needed: shares 20% of value, options their full price. Futures and sold options are an estimate (13% for an index, 22% for a stock), so they only warn.

## What changed for you

- Share quantities are a little smaller than in v4, because charges now count inside the limit.
- The app no longer assumes capital of Rs 1,00,000. Until you type yours, paper trades are refused.
- A trade opens after one extra step: the check.

## Tests

- `npm test`: 43 of 43 pass. 21 are the old ones, 22 are new and carry the requirement number.
- 21 page views in both designs, on phone and desktop, in an open market, on a holiday and after hours: no broken page, no error, nothing wider than the screen.
- 11 old pages compared with v4 picture by picture: only the new price label and the 2 new menu entries differ.
- Settings, trades, notes, watchlist and alerts saved by v4 open in v5.
- Price service down, quiet option, missing candles, cut WebSocket, wrong clock: each shows the right message.

All of this used made-up prices on a pretend trading day.

## Files

- New: `src/engine/risk.ts`, `src/engine/health.ts`, `src/parts/Safety.tsx`, `src/screens/Risk.tsx`, `src/screens/Health.tsx` with their styles, `vercel.json`
- Changed: `core.ts`, `lists.ts`, `feed.ts`, `trades.ts`, `scanner.ts`, `engine.worker.ts`, `api.ts`, `App.tsx`, `nav.ts`, both `Frame.tsx`, `Parts.tsx`, `icons.ts`, the Stock, Stocks, Options, Strategy, Trades and Settings pages, `learn-text.ts`, `selftest.mjs`
- Not changed: `signals.ts`, `proof.ts`, `charges.ts`, `options.ts`, `insight.ts`

## Limits that remain

- Not yet seen with real prices in an open market, or with a real Upstox token.
- Without the token, trade times come from 1-minute candles, so an age can be up to 1 minute wrong.
- If prices stop while a trade runs, its stop is checked again only when prices return. Better modelling is requirement 80.
- The clock check needs the hosted site. The one-file version cannot do it.

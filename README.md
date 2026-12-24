# FNO Radar

Live NSE prices, intraday signals with their real track record, option chain and strategy builder, screener, sector map, open interest build-up, multi chart, journal and paper trading. Angular 22 and TypeScript, no server.

## Run

Open https://darshitgadhiya26.github.io/fno-radar/ in any browser, or download `docs/index.html` and open it. That one file is the whole site.

## Change it

    npm install
    npm start        # development server
    npm test         # proves the engine cannot see the future and finds no edge in random prices
    npm run build    # writes a new docs/index.html, which GitHub Pages serves

## Where prices come from

- Candles: Upstox public market data, no login needed.
- Stock and option lists: the exchange list that Fyers publishes.
- Optional: a free, read-only Upstox Analytics Token (Settings page) adds tick-by-tick prices and quotes for every stock.

## Parts

- `src/engine/feed.ts`: prices, request limits, live ticks
- `src/engine/signals.ts`: indicators and the six signal types
- `src/engine/scanner.ts`: decides what to read next and what the screens show
- `src/engine/charges.ts`: brokerage, taxes and slippage, rates in force since 1 April 2026
- `src/engine/insight.ts`: market breadth, sector rotation and stock habits
- `src/engine/trades.ts`: paper trades and strategies
- `src/engine/proof.ts`: the test result shown under Track record
- `src/app`: the screens

Icons are from Lucide (ISC licence), charts use TradingView Lightweight Charts (Apache 2.0), the font is Anek Latin (OFL).

Not investment advice. The site cannot place orders.

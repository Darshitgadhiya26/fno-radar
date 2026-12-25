# FNO Radar

Live NSE prices, intraday signals with their real track record, option chain and strategy builder, screener, sector map, open interest build-up, multi chart, journal and paper trading. The Learn page explains every screen in Gujarati and English. React 19 and TypeScript, no server.

## Two designs

Settings has a **Design** choice, remembered in the browser:

- **UI UX Pro Max**: navy and amber, soft cards, menu on the side. The default.
- **Astryx**: Meta's open-source design system. White and concrete, sharp corners, tabs on top. Downloaded only when picked.

Each works in dark and light. Screens are written once with the building blocks in `src/design/kit.tsx` (Button, Seg, Num, Pick and so on). `src/design/pro` and `src/design/astryx` each supply their own version of those blocks, so a third design is one more folder.

## Run

The site is on Vercel: https://indian-fno-radar.vercel.app. Its login was turned off on 25 December 2026, so anyone with the address can open it. Every push to `fno-radar-v5` updates it.
`vercel.json` serves the ready-made `docs/` folder, so nothing is built there.

## Change it

    npm install
    npm start        # development server
    npm run check    # types only
    npm test         # proves the engine cannot see the future and finds no edge in random prices
    npm run build    # writes docs/, which GitHub Pages serves, and fno-radar.html, the whole site in one file

## Where prices come from

- Candles: Upstox public market data, no login needed.
- Stock and option lists: the exchange list that Fyers publishes.
- Optional: a free, read-only Upstox Analytics Token (Settings page) adds tick-by-tick prices and quotes for every stock.

## Parts

- `src/main.tsx`: loads the chosen design. `src/App.tsx`: picks the page, and shows loading and error messages
- `src/api.ts`: the shared state (`useApi`) and the line to the engine. `src/hooks.ts`: repeated loading
- `src/screens`: one file and one stylesheet per page. `src/parts`: chart, search, cards
- `src/screens/learn-text.ts`: every text of the Learn page, Gujarati first, then English
- `src/engine`: runs in a web worker and knows nothing about React
  - `feed.ts`: prices, request limits, live ticks
  - `signals.ts`: indicators and the six signal types
  - `scanner.ts`: decides what to read next and what the screens show
  - `charges.ts`: brokerage, taxes and slippage, rates in force since 1 April 2026
  - `insight.ts`: market breadth, sector rotation and stock habits
  - `trades.ts`: paper trades and strategies. `put` is the only way to open one
  - `risk.ts`: what a trade can lose, and whether it may be opened
  - `health.ts`: how old a price is and which candles are missing
  - `proof.ts`: the test result shown under Track record

Icons are from Lucide (ISC licence), charts use TradingView Lightweight Charts (Apache 2.0), Astryx is by Meta (MIT), the fonts are Anek Latin, Anek Gujarati and Hanken Grotesk (OFL).

The requirements and stage reports are in `requirements/`.

Not investment advice. The site cannot place orders.

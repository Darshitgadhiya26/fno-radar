# FNO Radar

NSE prices (trade by trade with a free Upstox token, about one minute behind without it), buy and sell calls for today, for swing trades and for the long term, each with entry, two exits, stop loss and its real test result, option chain and strategy builder, screener, sector map, open interest build-up, multi chart, journal and paper trading. The Learn page explains every screen in Gujarati and English. React 19 and TypeScript, no server.

## Two designs

Settings has a **Design** choice, remembered in the browser:

- **UI UX Pro Max**: navy and amber, soft cards, menu on the side. The default.
- **Astryx**: Meta's open-source design system. White and concrete, sharp corners, tabs on top. Downloaded only when picked.

Each works in dark and light. Screens are written once with the building blocks in `src/design/kit.tsx` (Button, Seg, Num, Pick and so on). `src/design/pro` and `src/design/astryx` each supply their own version of those blocks, so a third design is one more folder.

Where the menu stands (automatic, bottom, left side) and which five pages come first is a choice in Settings too.

## What the tests say

- Intraday, 80 shares, 2 July 2025 to 23 December 2026: every signal type lost money after costs. The Today page therefore starts with "No trade" and shows signals for practice only when asked.
- Swing, 216 shares, 2018 to 2026: in the years kept back for the final check (from April 2024) 9 of 10 rules lost. "Leader, buy" made a small profit on 137 trades, which is not proof. The page shows only that rule. On request it also shows "Dip in a trend", which lost 0.09% a trade, for practice.
- Long term: company results, strength, trend, value, news and owners give points. They cannot be tested on the past, because the price source gives no old news and no dates of old results.

The numbers are in `src/engine/today-proof.ts` and `src/engine/swing-proof.ts`. They are copied from the test in the app. Do not tune a rule after seeing them.

## Run

The site is on Vercel: https://indian-fno-radar.vercel.app. Require Log In is on for all deployments (Vercel Authentication, since 26 December 2026), so only the owner can open it. Every push to `fno-radar-v5` updates it. Pushes to `fno-radar-v6` only make a preview behind the same login: https://indian-fno-radar-git-fno-radar-v6-darshitgadhiya26s-projects.vercel.app.
`vercel.json` serves the ready-made `docs/` folder, so nothing is built there. It also holds the security rules: which code may run and which addresses may be asked. A test compares them with `index.html`.

The pages Today, Swing and Long term open only when an Upstox token is saved in that browser, or when the site is behind the Vercel login. Calls that the public can read may need a SEBI registration.

## Change it

    npm install
    npm start        # development server
    npm run check    # types only
    npm test         # rules, sums and tests, the V5 inventory (`baseline`), and bad data (`quality`)
    npm run build    # writes docs/, which Vercel serves, and fno-radar.html, the whole site in one file

## Where prices come from

- Candles: Upstox public market data, no login needed.
- How old: without a token Upstox hands out each minute about 25 seconds after it ends (measured on 28 December 2026), so prices are 25 to 85 seconds old. They are labelled Delayed, never Live. Signals wait 30 seconds after a candle ends, so that its last minute is in it. Open paper trades are checked every 10 seconds, the Nifty once a minute, shares on the page once a minute, all other F&O shares every 5 to 10 minutes. With the token each trade arrives at once.
- Stock and option lists: the exchange list that Fyers publishes.
- Optional: a free, read-only Upstox Analytics Token (Settings page) adds tick-by-tick prices, quotes for every stock, company results, owners and news.
- Ratings of TradingView and Trendlyne are their own widgets in closed frames. Their numbers are not read, saved or mixed into ours.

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
  - `today.ts`: the Today page, two exits and their test. `swing.ts`: the swing rules, their costs and their test
  - `company.ts`: points for a company, buy range, exits and stop loss. `news.ts`: marks headlines by fixed words
  - `desk.ts`: daily prices, company data and the record of every call
  - `insight.ts`: market breadth, sector rotation and stock habits
  - `paper.ts`: every number of the page Paper trades, worked out from a trade and the newest price. It changes nothing
  - `trades.ts`: paper trades and strategies. `put` is the only way to open one. Swing trades (`swing`) stay open overnight with delivery charges and the full price tied up. After a break `catchUp` reads the missed 5-minute candles before a new price may decide anything
  - `risk.ts`: what a trade can lose, and whether it may be opened
  - `health.ts`: how old a price is and which candles are missing
  - `quality.ts`: whether a price can be trusted. Strange prices wait here for a second trade. Every price goes through it
  - `proof.ts`: the test result shown under Track record

Icons are from Lucide (ISC licence), charts use TradingView Lightweight Charts (Apache 2.0), Astryx is by Meta (MIT), the fonts are Anek Latin, Anek Gujarati and Hanken Grotesk (OFL).

The requirements and stage reports are in `requirements/`. `v6-checklist.txt` traces every point of the V6 brief, `v6-phase-1.txt` is the first report, `v6-map.md` shows which part depends on which.

Not investment advice. The site cannot place orders.

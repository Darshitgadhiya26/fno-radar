# Which part depends on which

Made from the imports of version 6.0.0-1. A change in a file can touch everything in its last column, so those parts are tested with it.

| File | Uses | Used by |
| --- | --- | --- |
| App | api, design/kit, design/nav, parts/Parts, screens/Alerts, screens/Charts, screens/Costs, screens/Health, screens/Learn, screens/Long, screens/Oi, screens/Options, screens/Paper, screens/Practice, screens/Proof, screens/Risk, screens/Sectors, screens/Settings, screens/Signals, screens/Stock, screens/Stocks, screens/Strategy, screens/Swing, screens/Today, screens/Trades | main |
| api | engine/desk, engine/scanner, format | App, design/astryx/Blocks, design/astryx/Frame, design/astryx/Market, design/astryx/Ruler, design/astryx/index, design/kit, design/nav, design/pro/Frame, design/pro/Market, design/pro/Ruler, design/pro/Swarm, design/pro/index, hooks, main, parts/Backup, parts/Chart, parts/DesignPicker, parts/Find, parts/Idea, parts/MenuPicker, parts/Paper, parts/Parts, parts/RuleProof, parts/Safety, parts/Watch, screens/Alerts, screens/Charts, screens/Costs, screens/Health, screens/Learn, screens/Long, screens/Oi, screens/Options, screens/Paper, screens/Practice, screens/Proof, screens/Risk, screens/Sectors, screens/Settings, screens/Signals, screens/Stock, screens/Stocks, screens/Strategy, screens/Swing, screens/Today, screens/Trades, screens/learn-text, screens/useMarket |
| design/astryx/Blocks | api, design/astryx/Ruler | design/astryx/Market, design/astryx/index |
| design/astryx/Frame | api, design/astryx/theme, design/kit, design/nav, parts/Find, parts/Parts, parts/Safety, parts/Watch | design/astryx/index |
| design/astryx/Market | api, design/astryx/Blocks, design/astryx/Ruler, design/kit, engine/signals, parts/Parts, parts/Tide, screens/useMarket | design/astryx/index |
| design/astryx/Ruler | api | design/astryx/Blocks, design/astryx/Market, design/astryx/index |
| design/astryx/index | api, design/astryx/Blocks, design/astryx/Frame, design/astryx/Market, design/astryx/Ruler, design/kit | main |
| design/astryx/theme | nothing | design/astryx/Frame |
| design/kit | api | App, design/astryx/Frame, design/astryx/Market, design/astryx/index, design/pro/Frame, design/pro/Market, design/pro/index, main, parts/Backup, parts/DesignPicker, parts/Idea, parts/MenuPicker, parts/Paper, parts/Parts, parts/RuleProof, parts/Safety, screens/Alerts, screens/Charts, screens/Costs, screens/Health, screens/Learn, screens/Long, screens/Oi, screens/Options, screens/Paper, screens/Practice, screens/Proof, screens/Risk, screens/Settings, screens/Signals, screens/Stock, screens/Stocks, screens/Strategy, screens/Swing, screens/Today, screens/Trades |
| design/nav | api, parts/icons | App, design/astryx/Frame, design/pro/Frame, parts/MenuPicker |
| design/pro/Frame | api, design/kit, design/nav, parts/Find, parts/Parts, parts/Safety, parts/Watch | design/pro/index |
| design/pro/Market | api, design/kit, design/pro/Swarm, parts/Parts, parts/Tide, screens/useMarket | design/pro/index |
| design/pro/Ruler | api | design/pro/index |
| design/pro/Swarm | api | design/pro/Market, design/pro/index |
| design/pro/index | api, design/kit, design/pro/Frame, design/pro/Market, design/pro/Ruler, design/pro/Swarm | main |
| engine/charges | nothing | engine/risk, engine/scanner, engine/trades, screens/Costs, screens/Learn, screens/Strategy |
| engine/company | engine/news | engine/desk |
| engine/core | nothing | engine/desk, engine/engine.worker, engine/feed, engine/health, engine/insight, engine/lists, engine/options, engine/paper, engine/proof, engine/quality, engine/risk, engine/scanner, engine/signals, engine/swing, engine/today, engine/trades |
| engine/desk | engine/company, engine/core, engine/feed, engine/health, engine/news, engine/risk, engine/sectors, engine/store, engine/swing, engine/swing-proof, engine/today, engine/trades | api, engine/scanner |
| engine/engine.worker | engine/core, engine/scanner | nothing |
| engine/feed | engine/core, engine/health, engine/lists, engine/quality, engine/store | engine/desk, engine/scanner |
| engine/health | engine/core | engine/desk, engine/feed, engine/paper, engine/quality, engine/scanner, engine/swing, parts/Idea, parts/Paper, screens/Health |
| engine/insight | engine/core, engine/signals | engine/scanner |
| engine/liquid | nothing | engine/scanner |
| engine/lists | engine/core | engine/feed |
| engine/news | nothing | engine/company, engine/desk |
| engine/options | engine/core | engine/risk, engine/scanner, screens/Strategy |
| engine/paper | engine/core, engine/health, engine/trades | engine/scanner |
| engine/proof | engine/core, engine/signals | engine/scanner, engine/swing |
| engine/quality | engine/core, engine/health | engine/feed, engine/scanner, engine/swing, engine/trades, parts/Paper, parts/Safety |
| engine/risk | engine/charges, engine/core, engine/options | engine/desk, engine/scanner, engine/trades, screens/Stock |
| engine/scanner | engine/charges, engine/core, engine/desk, engine/feed, engine/health, engine/insight, engine/liquid, engine/options, engine/paper, engine/proof, engine/quality, engine/risk, engine/sectors, engine/signals, engine/store, engine/swing, engine/today, engine/today-proof, engine/trades | api, engine/engine.worker |
| engine/sectors | nothing | engine/desk, engine/scanner |
| engine/signals | engine/core | design/astryx/Market, engine/insight, engine/proof, engine/scanner, engine/today, engine/trades, parts/Parts, screens/Proof, screens/Signals, screens/Stock |
| engine/store | nothing | engine/desk, engine/feed, engine/scanner, engine/trades |
| engine/swing | engine/core, engine/health, engine/proof, engine/quality | engine/desk, engine/scanner, engine/swing-proof, parts/RuleProof, screens/Swing |
| engine/swing-proof | engine/swing | engine/desk |
| engine/today | engine/core, engine/signals | engine/desk, engine/scanner, engine/today-proof, screens/Today |
| engine/today-proof | engine/today | engine/scanner |
| engine/trades | engine/charges, engine/core, engine/quality, engine/risk, engine/signals, engine/store | engine/desk, engine/paper, engine/scanner |
| format | nothing | api |
| globals.d | nothing | nothing |
| hooks | api | parts/Paper, parts/RuleProof, screens/Charts, screens/Health, screens/Long, screens/Oi, screens/Options, screens/Paper, screens/Proof, screens/Risk, screens/Sectors, screens/Stock, screens/Strategy, screens/Swing, screens/Today, screens/Trades, screens/useMarket |
| main | App, api, design/astryx/index, design/kit, design/pro/index | nothing |
| parts/Backup | api, design/kit | screens/Settings |
| parts/Chart | api | screens/Charts, screens/Practice, screens/Stock |
| parts/DesignPicker | api, design/kit | screens/Settings |
| parts/Find | api, parts/Parts | design/astryx/Frame, design/pro/Frame, screens/Alerts, screens/Charts, screens/Options, screens/Strategy |
| parts/Idea | api, design/kit, engine/health, parts/Paper, parts/Parts | parts/Paper, screens/Long, screens/Stock, screens/Swing, screens/Today |
| parts/MenuPicker | api, design/kit, design/nav | screens/Settings |
| parts/Paper | api, design/kit, engine/health, engine/quality, hooks, parts/Idea, parts/Parts | parts/Idea, screens/Paper, screens/Swing, screens/Today |
| parts/Parts | api, design/kit, engine/signals, parts/icons | App, design/astryx/Frame, design/astryx/Market, design/pro/Frame, design/pro/Market, parts/Find, parts/Idea, parts/Paper, parts/RuleProof, parts/Watch, screens/Charts, screens/Learn, screens/Long, screens/Proof, screens/Signals, screens/Stock, screens/Stocks, screens/Strategy, screens/Swing |
| parts/RuleProof | api, design/kit, engine/swing, hooks, parts/Parts | screens/Proof, screens/Swing |
| parts/Safety | api, design/kit, engine/quality | design/astryx/Frame, design/pro/Frame, screens/Health, screens/Options, screens/Stock, screens/Stocks, screens/Strategy, screens/Swing, screens/Today |
| parts/Tide | screens/useMarket | design/astryx/Market, design/pro/Market |
| parts/Watch | api, parts/Parts | design/astryx/Frame, design/pro/Frame |
| parts/icons | nothing | design/nav, parts/Parts, screens/Learn |
| screens/Alerts | api, design/kit, parts/Find | App |
| screens/Charts | api, design/kit, hooks, parts/Chart, parts/Find, parts/Parts | App |
| screens/Costs | api, design/kit, engine/charges | App |
| screens/Health | api, design/kit, engine/health, hooks, parts/Safety | App |
| screens/Learn | api, design/kit, engine/charges, parts/Parts, parts/icons, screens/learn-text | App |
| screens/Long | api, design/kit, hooks, parts/Idea, parts/Parts | App |
| screens/Oi | api, design/kit, hooks | App |
| screens/Options | api, design/kit, hooks, parts/Find, parts/Safety | App |
| screens/Paper | api, design/kit, hooks, parts/Paper | App |
| screens/Practice | api, design/kit, parts/Chart | App |
| screens/Proof | api, design/kit, engine/signals, hooks, parts/Parts, parts/RuleProof, screens/Signals | App |
| screens/Risk | api, design/kit, hooks | App |
| screens/Sectors | api, hooks | App |
| screens/Settings | api, design/kit, parts/Backup, parts/DesignPicker, parts/MenuPicker | App |
| screens/Signals | api, design/kit, engine/signals, parts/Parts | App, screens/Proof |
| screens/Stock | api, design/kit, engine/risk, engine/signals, hooks, parts/Chart, parts/Idea, parts/Parts, parts/Safety | App |
| screens/Stocks | api, design/kit, parts/Parts, parts/Safety | App |
| screens/Strategy | api, design/kit, engine/charges, engine/options, hooks, parts/Find, parts/Parts, parts/Safety | App |
| screens/Swing | api, design/kit, engine/swing, hooks, parts/Idea, parts/Paper, parts/Parts, parts/RuleProof, parts/Safety | App |
| screens/Today | api, design/kit, engine/today, hooks, parts/Idea, parts/Paper, parts/Safety | App |
| screens/Trades | api, design/kit, hooks | App |
| screens/learn-text | api | screens/Learn |
| screens/useMarket | api, hooks | design/astryx/Market, design/pro/Market, parts/Tide |

## What each page asks the engine

| Page or part | Calls |
| --- | --- |
| App | retry |
| api | dock, hidden, learnt, menu, snapshot, start |
| parts/Backup | backup, restore |
| parts/Find | search |
| parts/Idea | addAlert |
| parts/Paper | closeTrade, paper, refreshPaper |
| parts/RuleProof | swingProof |
| screens/Alerts | addAlert, dropAlert |
| screens/Charts | charts, chartsN, stock |
| screens/Costs | settings |
| screens/Health | companyState, health, reload |
| screens/Learn | lang, steps |
| screens/Long | long, share |
| screens/Oi | oiView, scanOi |
| screens/Options | options, straddle |
| screens/Paper | paper |
| screens/Practice | replay |
| screens/Proof | proof, testHere, useBuiltIn |
| screens/Risk | lock, saveSettings, settings, trades, unlock |
| screens/Sectors | market |
| screens/Settings | saveSettings, settings |
| screens/Stock | addAlert, habits, oi, star, stock, studies |
| screens/Stocks | screens, star |
| screens/Strategy | options |
| screens/Swing | swing, swingPractice |
| screens/Today | today, todayPractice |
| screens/Trades | closeTrade, note, trades |
| screens/useMarket | market |

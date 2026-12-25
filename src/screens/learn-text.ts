import type { Page } from '../api';

/** Every text in Gujarati and English. Screen and button names stay in English, because that is how they look in the app. */
export type T = [gu: string, en: string];
export interface Step { id: string; page: Page; t: T }
export interface Screen { id: Page; name: string; what: T; how: T; care: T }

export const UI = {
  title: ['FNO Radar શીખો', 'Learn FNO Radar'], sub: ['સ્ક્રીન અને બટનના નામ અંગ્રેજીમાં જ રાખ્યા છે, જેથી એપમાં તરત મળી જાય.', 'Screen and button names are written exactly as they appear in the app.'],
  does: ['આ એપ શું કરે છે', 'What this app does'], week: ['તમારું પહેલું અઠવાડિયું', 'Your first week'], tick: ['કામ પૂરું થાય એટલે ટિક કરો. ટિક આ બ્રાઉઝરમાં સચવાય છે.', 'Tick each step when you finish it. Ticks are saved in this browser.'],
  any: ['ગમે ત્યારે, બજાર બંધ હોય તો પણ', 'Any time, even when the market is closed'], open: ['બજાર ચાલુ હોય તે દિવસે', 'On a trading day'], rules: ['પૈસા બચાવવાના પાંચ નિયમ', 'Five rules that protect your money'],
  sebi: ['SEBI ના અભ્યાસ મુજબ FY26 માં F&O કરનારા દર 10 માંથી લગભગ 9 વ્યક્તિગત ટ્રેડરે પૈસા ગુમાવ્યા.', 'SEBI found that nearly 9 in 10 individual F&O traders lost money in FY26.'], source: ['SEBI નો અભ્યાસ વાંચો', 'Read the SEBI study'],
  try: ['ભાવ ખસેડો અને જુઓ શું થાય છે', 'Move the price and see what happens'], eg: ['ઉદાહરણ: 50 શેર, ₹1,000 ના ભાવે. Stop સુધીનું જોખમ ₹500 છે.', 'Example: 50 shares at ₹1,000. The risk down to the stop is ₹500.'], price: ['ભાવ', 'Price'], parts: ['કાર્ડ પર લખેલા શબ્દો', 'The words on a signal card'], today: ['આજના signal જુઓ', 'See today’s signals'],
  use: ['કેવી રીતે વાપરવું', 'How to use it'], care: ['ધ્યાન રાખો', 'Watch out'], go: ['ખોલો', 'Open'], find: ['શબ્દ શોધો', 'Find a word'], none: ['આ શબ્દ અહીં નથી.', 'That word is not here yet.'],
  right: ['સાચું.', 'Right.'], wrong: ['આ વખતે નહીં.', 'Not this time.'], next: ['આગળનો પ્રશ્ન', 'Next question'], again: ['ફરીથી કરો', 'Try again'], end: ['પરિણામ જુઓ', 'See the result'],
} satisfies Record<string, T>;

export const TABS: { id: string; t: T }[] = [{ id: 'start', t: ['શરૂઆત', 'Start'] }, { id: 'signal', t: ['Signal વાંચો', 'Read a signal'] }, { id: 'screens', t: ['દરેક સ્ક્રીન', 'Every screen'] }, { id: 'words', t: ['શબ્દો', 'Words'] }, { id: 'quiz', t: ['જાતે ચકાસો', 'Check yourself'] }];

export const DOES: T[] = [
  ['NSE ના લાઇવ ભાવ વાંચે છે અને નક્કી નિયમો પ્રમાણે ટ્રેડની તક બતાવે છે. આવી દરેક તકને **signal** કહે છે.', 'It reads live NSE prices and shows trade ideas found by fixed rules. Each idea is called a **signal**.'],
  ['સાચા પૈસા વગર ટ્રેડ કરીને શીખવા દે છે. તેને **paper trade** કહે છે.', 'It lets you trade without real money, so you can learn. That is a **paper trade**.'],
  ['સાચો ઓર્ડર ક્યારેય મૂકી શકતી નથી, અને નફાની ખાતરી આપતી નથી.', 'It can never place a real order, and it does not promise a profit.'],
];

export const ANY: Step[] = [
  { id: 'a1', page: 'practice', t: ['જૂના 5 દિવસ પર ટ્રેડ કરી જુઓ. પૈસાનું કોઈ જોખમ નથી.', 'Trade 5 past days. No money is at risk.'] },
  { id: 'a2', page: 'costs', t: ['એક ટ્રેડ નાખો અને જુઓ કે બ્રોકરેજ અને ટેક્સમાં કેટલા રૂપિયા જાય છે.', 'Enter one trade and see how much brokerage and tax take.'] },
  { id: 'a3', page: 'stocks', t: ['જાણીતી કંપની ખોલો. ચાર્ટ, **Price levels** અને **Its habits** વાંચો.', 'Open a company you know. Read the chart, **Price levels** and **Its habits**.'] },
  { id: 'a4', page: 'risk', t: ['તમારી મૂડી લખો. તમે બદલો નહીં ત્યાં સુધી એક ટ્રેડનું જોખમ મૂડીના 0.5% રહે છે.', 'Enter your capital. One trade risks 0.5% of it unless you change that.'] },
];
export const OPEN: Step[] = [
  { id: 'b1', page: 'market', t: ['9:15 વાગ્યે જુઓ કે મોટા ભાગના શેર વધે છે કે ઘટે છે. હજી ટ્રેડ ન કરો.', 'At 9:15, see whether most stocks are rising or falling. Do not trade yet.'] },
  { id: 'b2', page: 'signals', t: ['10:15 પછી એક signal પસંદ કરો અને તેનો paper trade કરો.', 'After 10:15, pick one signal and paper trade it.'] },
  { id: 'b3', page: 'trades', t: ['15:30 પછી પરિણામ જુઓ. **Add a note** દબાવીને લખો કે ટ્રેડ કેમ લીધો હતો.', 'After 15:30, look at the result. Tap **Add a note** and write why you took the trade.'] },
  { id: 'b4', page: 'trades', t: ['આ રીતે 30 paper trade પૂરા કરો. પછી જ નક્કી કરો કે કઈ રીત તમને ફાવે છે.', 'Keep going until you have 30 paper trades. Only then judge which method suits you.'] },
];

export const RULES: T[] = [
  ['Stop વગર ક્યારેય ટ્રેડ ન કરો. Stop એટલે ખોટા પડો ત્યારે બહાર નીકળવાનો ભાવ.', 'Never trade without a stop, the price where you get out if you are wrong.'],
  ['એક ટ્રેડમાં થોડું જ જોખમ લો. ₹1,00,000 ની મૂડી પર 0.5% એટલે ₹500.', 'Risk only a little on one trade. With ₹1,00,000, 0.5% is ₹500.'],
  ['દિવસની ખોટની મર્યાદા આવી જાય એટલે ત્યાં જ અટકો. ખોટ પાછી મેળવવા ઉતાવળ ન કરો.', 'Stop for the day when you reach your loss limit. Do not rush to win it back.'],
  ['Futures માં, અને option વેચવામાં, ખોટ તમે મૂકેલા પૈસા કરતાં પણ વધી શકે છે.', 'Futures, and selling options, can lose more than the money you put in.'],
  ['ઉધારના કે ઘરખર્ચના પૈસાથી ક્યારેય ટ્રેડ ન કરો.', 'Never trade with borrowed money, or money your home needs.'],
];

export const PARTS: { name: string; t: T }[] = [
  { name: 'Buy / Sell', t: ['**Buy** માં ભાવ વધે તો નફો થાય. **Sell** માં પહેલા વેચીને પછી પાછું ખરીદવાનું હોય છે, એટલે ભાવ ઘટે તો નફો થાય.', '**Buy** gains when the price rises. **Sell** means you sell first and buy back later, so it gains when the price falls.'] },
  { name: 'Entry', t: ['જે ભાવે ટ્રેડ શરૂ થાય તે.', 'The price where the trade starts.'] },
  { name: 'Stop', t: ['ખોટા પડો તો બહાર નીકળવાનો ભાવ. ખોટ અહીં અટકે છે, પણ ભાવ અચાનક કૂદે તો થોડી વધારે પણ થઈ શકે.', 'The price where you get out if you are wrong. It limits the loss, though a sudden jump can make it a little bigger.'] },
  { name: 'Target', t: ['નફો લઈને બહાર નીકળવાનો ભાવ. **Morning leader** માં target નથી હોતો, તે 15:15 સુધી ચાલે છે.', 'The price where you take the profit. **Morning leader** has no target and runs until 15:15.'] },
  { name: 'R', t: ['તમે લીધેલું જોખમ. ₹500 નું જોખમ લઈને ₹1,000 કમાયા તો +2R. પૂરું જોખમ ગુમાવ્યું તો −1R.', 'The amount you risked. Risk ₹500 and make ₹1,000, and that is +2R. Lose all you risked, and it is −1R.'] },
  { name: 'Not proven', t: ['જૂના ભાવ પર ચકાસ્યું છે, પણ તેનાથી નફો થાય છે એવું સાબિત થયું નથી.', 'Tested on past prices, but not shown to make money.'] },
  { name: 'Lost in testing', t: ['ચકાસણીમાં ખોટ ગઈ હતી. ફક્ત શીખવા માટે રાખ્યું છે, ટ્રેડ માટે નહીં.', 'It lost money in testing. It is there to study, not to follow.'] },
];

export const SCREENS: Screen[] = [
  { id: 'market', name: 'Market', what: ['આખા બજારની એક નજરમાં સ્થિતિ. ઉપર લખેલું હોય છે કે F&O ના કેટલા શેર વધે છે કે ઘટે છે.', 'The whole market in one look. The headline says how many F&O stocks are rising or falling.'], how: ['ટપકાંવાળા ચિત્રમાં દરેક ટપકું એક શેર છે: ડાબે ઘટતા, જમણે વધતા. ટપકા પર ટેપ કરો એટલે તે શેર ખૂલશે. **Listen** દબાવો તો આજનો સાર બોલીને સંભળાવશે.', 'In the dot picture each dot is a stock: falling on the left, rising on the right. Tap a dot to open it. Tap **Listen** to hear the summary.'], care: ['Nifty વધતો હોય તો પણ ઘણા શેર ઘટતા હોઈ શકે.', 'Many stocks can fall even while the Nifty rises.'] },
  { id: 'signals', name: 'Signals', what: ['નિયમો પ્રમાણે આજે મળેલી ટ્રેડની તકો, entry, stop અને target સાથે. **Opening breakout** 9:30 થી અને **Morning leader** 10:15 થી આવે છે.', 'Trade ideas the rules found today, with entry, stop and target. **Opening breakout** starts at 9:30 and **Morning leader** at 10:15.'], how: ['કાર્ડ ખોલો, પહેલા stop વાંચો, પછી **Paper trade** માં Shares પસંદ કરો.', 'Open a card, read the stop first, then choose shares next to **Paper trade**.'], care: ['આ બંને પ્રકાર **Not proven** છે. બાકીના ચાર પ્રકારમાં ચકાસણીમાં ખોટ ગઈ, એટલે તે બંધ રાખ્યા છે.', 'Both types are **Not proven**. The other four lost money in testing, so they are switched off.'] },
  { id: 'stocks', name: 'Stocks', what: ['NSE ના intraday શેરની યાદી, ભાવ અને વોલ્યુમ સાથે.', 'A list of NSE intraday stocks with price and volume.'], how: ['**Volume surge** કે **Oversold** જેવું તૈયાર ફિલ્ટર દબાવો, અથવા **Build your own** થી જાતે બનાવો. તારા પર ટેપ કરો એટલે શેર watchlist માં આવશે.', 'Tap a ready-made filter such as **Volume surge** or **Oversold**, or make one with **Build your own**. Tap the star to add a stock to your watchlist.'], care: ['ફિલ્ટરમાં શેર આવ્યો એટલે ખરીદવો જ, એવું નથી.', 'A stock appearing in a filter is not a reason to buy it.'] },
  { id: 'stock', name: 'Stock page', what: ['એક શેરની પૂરી માહિતી: ચાર્ટ, મહત્ત્વના ભાવ, ભૂતકાળની ટેવો અને તમારો પોતાનો ટ્રેડ.', 'Everything about one stock: chart, key prices, past habits and your own trade plan.'], how: ['**Plan your own trade** માં Buy કે Sell પસંદ કરો અને stop લખો. તમારા જોખમ પ્રમાણે કેટલા શેર લેવાય તે એપ ગણી આપશે.', 'In **Plan your own trade**, choose Buy or Sell and set the stop. The app works out how many shares fit your risk.'], care: ['**Its habits** ભૂતકાળ બતાવે છે. કાલે પણ એવું જ થશે એવું નક્કી નથી.', '**Its habits** shows the past. Tomorrow can be different.'] },
  { id: 'options', name: 'Options', what: ['Option chain: વચ્ચે strike, એક બાજુ call અને બીજી બાજુ put.', 'The option chain: strikes in the middle, calls on one side and puts on the other.'], how: ['ઉપરથી expiry પસંદ કરો. બજાર કેટલી હલચલની અપેક્ષા રાખે છે તે પણ ઉપર લખેલું છે. **Straddle chart** બતાવે છે કે option મોંઘા થાય છે કે સસ્તા.', 'Pick the expiry at the top. The panel above the chain says how big a move the market expects. **Straddle chart** shows whether options are getting dearer or cheaper.'], care: ['ભાવથી બહુ દૂરના સસ્તા option મોટે ભાગે શૂન્ય થઈ જાય છે.', 'Cheap options far from the price usually end at zero.'] },
  { id: 'strategy', name: 'Strategy builder', what: ['બે કે વધારે option ભેગા કરીને ટ્રેડ બનાવવાની જગ્યા.', 'A place to combine two or more options into one trade.'], how: ['**Up**, **Down**, **Big move** કે **Calm** પસંદ કરો. એપ તૈયાર રીતો બતાવશે, સાથે સૌથી વધારે નફો, સૌથી વધારે ખોટ અને નફાની શક્યતા.', 'Choose **Up**, **Down**, **Big move** or **Calm**. The app shows ready-made strategies with the most you can make, the most you can lose and the chance of profit.'], care: ['હંમેશા પહેલા **Most you can lose** જુઓ.', 'Always read **Most you can lose** first.'] },
  { id: 'charts', name: 'Multi chart', what: ['2, 4 કે 6 ચાર્ટ એકસાથે.', 'Two, four or six charts together.'], how: ['ચાર્ટ ઉપરના નામ પર ટેપ કરીને શેર બદલો. તમારી ગોઠવણી સચવાઈ રહે છે.', 'Tap the name above a chart to change the stock. Your layout is remembered.'], care: ['શરૂઆતમાં 2 ચાર્ટ પૂરતા છે: Nifty અને તમારો શેર.', 'Two charts are enough at first: the Nifty and your stock.'] },
  { id: 'sectors', name: 'Sectors', what: ['Banks, IT, Pharma જેવા કયા ક્ષેત્ર મજબૂત છે અને કયા નબળા.', 'Which sectors, such as Banks, IT or Pharma, are strong and which are weak.'], how: ['ચિત્રમાં જમણે એટલે Nifty કરતાં મજબૂત, ઉપર એટલે મજબૂતી વધે છે. ક્ષેત્ર પર ટેપ કરો એટલે તેના શેર દેખાશે.', 'On the map, right means stronger than the Nifty and higher means gaining strength. Tap a sector to see its stocks.'], care: ['આ ચિત્ર છેલ્લા પાંચ દિવસનું છે, આવતી કાલની આગાહી નથી.', 'The map covers the last five sessions. It does not forecast tomorrow.'] },
  { id: 'oi', name: 'OI build-up', what: ['છેલ્લા પૂરા દિવસે કયા શેરના futures માં નવા સોદા થયા અને કયામાં લોકો બહાર નીકળ્યા.', 'In which stocks traders opened new futures positions on the last finished day, and where they left.'], how: ['**Read the positions** દબાવો. **Buyers added** એટલે ભાવ વધ્યો અને નવા સોદા પણ વધ્યા.', 'Tap **Read the positions**. **Buyers added** means the price rose and new positions came in.'], care: ['આ ગયા દિવસની વાત છે. **Today** માં જુઓ કે આજે પણ એ જ દિશા છે કે નહીં.', 'This is about the last finished day. The **Today** column shows whether the move carried on.'] },
  { id: 'trades', name: 'Journal', what: ['તમારા બધા paper trade અને તેનું પરિણામ, ચાર્જ કાપીને.', 'All your paper trades and their results, after charges.'], how: ['દરેક ટ્રેડ પછી નોંધ લખો. થોડા દિવસ પછી **What works for you** જુઓ.', 'Write a note after each trade. After some days, read **What works for you**.'], care: ['30 થી ઓછા ટ્રેડ હોય ત્યારે સારું કે ખરાબ પરિણામ મોટે ભાગે નસીબ હોય છે.', 'With fewer than 30 trades, a good or bad result is mostly luck.'] },
  { id: 'practice', name: 'Practice', what: ['ગયા મહિનાનો કોઈ સાચો દિવસ, છુપાયેલા શેર સાથે, એક-એક candle કરીને.', 'A real day from the last month, with a hidden stock, one candle at a time.'], how: ['**Next candle** દબાવતા જાઓ. તક લાગે ત્યારે Buy કે Sell કરો, પછી **Exit trade** દબાવો.', 'Keep tapping **Next candle**. Buy or Sell when you see a chance, then tap **Exit trade**.'], care: ['બજાર બંધ હોય ત્યારે શીખવાની આ સૌથી સારી જગ્યા છે.', 'This is the best place to learn while the market is closed.'] },
  { id: 'alerts', name: 'Alerts', what: ['શેર તમે લખેલા ભાવે પહોંચે ત્યારે એપ જણાવે છે.', 'The app tells you when a stock reaches a price you set.'], how: ['શેર પસંદ કરો, ભાવ લખો અને **Add alert** દબાવો.', 'Pick a stock, type a price and tap **Add alert**.'], care: ['સાઇટ ખુલ્લી હોય તો જ alert આવે છે. ફોન લોક હોય તો કદાચ ન આવે.', 'Alerts work only while the site is open. They may not arrive when the phone is locked.'] },
  { id: 'risk', name: 'Risk Manager', what: ['તમારી મૂડી અને ખોટની મર્યાદા અહીં નક્કી થાય છે. દરેક paper trade પહેલાં એપ આ મર્યાદા તપાસે છે.', 'Where you set your capital and your loss limits. The app checks them before every paper trade.'], how: ['મૂડી લખો અને **Save limits** દબાવો. આજે હજી કેટલી ખોટ થઈ શકે તે ઉપર લખેલું હોય છે. ગુસ્સામાં કે થાકેલા હો ત્યારે **Lock for today** દબાવો.', 'Type your capital and tap **Save limits**. The top line says how much you can still lose today. When you are angry or tired, tap **Lock for today**.'], care: ['ખોટ પાછી મેળવવા ક્યારેય મોટો ટ્રેડ ન કરો.', 'Never take a bigger trade to win a loss back.'] },
  { id: 'health', name: 'Data Health', what: ['ભાવ તાજા છે કે જૂના તે બતાવે છે.', 'Shows whether prices are fresh or old.'], how: ['**Live** એટલે છેલ્લો સોદો એક મિનિટની અંદર થયો. **Delayed** એટલે 15 મિનિટ સુધી જૂનો. **Old** એટલે તેનાથી પણ જૂનો. કોઈ શેર લોડ ન થયો હોય તો **Read them again** દબાવો.', '**Live** means the last trade was within a minute. **Delayed** means up to 15 minutes old. **Old** means older than that. If a stock did not load, tap **Read them again**.'], care: ['જૂના ભાવ પરથી એપ નવો signal કે paper trade આપતી નથી.', 'The app gives no new signal or paper trade from old prices.'] },
  { id: 'costs', name: 'Costs', what: ['ટ્રેડમાં બ્રોકરેજ, ટેક્સ અને બીજા ચાર્જ કેટલા લાગે તેનો હિસાબ.', 'What brokerage, tax and other charges a trade really costs.'], how: ['ખરીદ ભાવ, વેચાણ ભાવ અને સંખ્યા લખો. નીચે લખેલું હોય છે કે નફો-નુકસાન સરખાં થવા ભાવ કેટલો ખસવો જોઈએ.', 'Type the buy price, sell price and quantity. It also says how far the price must move to break even.'], care: ['ખરેખર મળતો ભાવ થોડો જુદો હોય છે. તે ફરક અહીં ગણ્યો નથી.', 'The price you really get is slightly different. That slippage is not counted here.'] },
  { id: 'proof', name: 'Track record', what: ['દરેક પ્રકારના signal નું જૂના ભાવ પરનું સાચું પરિણામ, ખોટ સાથે.', 'The real test result of every signal type on past prices, losses included.'], how: ['**Average** જુઓ. 0 થી નીચે એટલે સરેરાશ ખોટ.', 'Look at **Average**. Below 0 means it lost money on average.'], care: ['અત્યારે એક પણ પ્રકાર નફાકારક સાબિત થયો નથી.', 'At present, no signal type is proven to make money.'] },
  { id: 'settings', name: 'Settings', what: ['તમારી મૂડી, એક ટ્રેડનું જોખમ, દિવસની ખોટની મર્યાદા અને બ્રોકરેજ.', 'Your capital, the risk on one trade, the daily loss limit and your brokerage.'], how: ['**Design** માં **Astryx** અથવા **UI UX Pro Max** પસંદ કરો. ભાવ અને ફીચર બંનેમાં સરખા છે. આંકડા બદલો અને **Save** દબાવો. **Speak alerts aloud** ચાલુ કરો તો એપ બોલીને જણાવશે.', 'Under **Design**, pick **Astryx** or **UI UX Pro Max**. Both show the same prices and features. Change the numbers and tap **Save**. Turn on **Speak alerts aloud** to hear alerts.'], care: ['Upstox token જરૂરી નથી. નાખો તો પણ તે કોઈને મોકલશો નહીં.', 'The Upstox token is optional. If you use one, never send it to anyone.'] },
];

export const WORDS: { t: T; list: [string, string, string][] }[] = [
  { t: ['બજારના મૂળ શબ્દો', 'Market basics'], list: [
    ['Intraday', 'એક જ દિવસમાં ખરીદવું અને વેચવું.', 'Buying and selling within the same day.'],
    ['F&O', 'Futures અને Options. તેની કિંમત શેર કે Nifty ના ભાવ પ્રમાણે બદલાય છે.', 'Futures and options: contracts whose value follows a share or an index.'],
    ['Nifty 50', 'NSE ની 50 મોટી કંપનીઓનો આંક.', 'An index of 50 large NSE companies.'],
    ['Bank Nifty', 'મોટી બેંકોના શેરનો આંક.', 'An index of large bank stocks.'],
    ['India VIX', 'બજાર કેટલી ઊથલપાથલની અપેક્ષા રાખે છે. વધારે VIX એટલે મોટી હલચલ.', 'How much movement the market expects. A higher number means bigger swings.'],
    ['Volume', 'કેટલા શેરની લે-વેચ થઈ. 2× એટલે આ સમયે સામાન્ય કરતાં બમણી.', 'How many shares changed hands. 2× means double the usual for this time.'],
    ['Gap', 'ગઈકાલના બંધ ભાવ અને આજના શરૂઆતના ભાવ વચ્ચેનો ફરક.', 'The difference between yesterday’s close and today’s opening price.'],
    ['Short selling', 'પહેલા વેચવું અને પછી પાછું ખરીદવું. ભાવ ઘટે તો નફો થાય.', 'Selling first and buying back later. It gains when the price falls.'] ] },
  { t: ['ટ્રેડ અને ખર્ચ', 'Trades and costs'], list: [
    ['Paper trade', 'સાચા પૈસા વગરનો, શીખવા માટેનો ટ્રેડ.', 'A trade without real money, for learning.'],
    ['Break-even', 'જે ભાવે નફો પણ નહીં અને ખોટ પણ નહીં.', 'The price where you neither gain nor lose.'],
    ['Slippage', 'ધારેલા ભાવ અને ખરેખર મળેલા ભાવ વચ્ચેનો ફરક.', 'The gap between the price you wanted and the price you got.'],
    ['STT', 'Securities Transaction Tax. લે-વેચ પર લાગતો સરકારી ટેક્સ.', 'Securities Transaction Tax, a government tax on trades.'],
    ['Win rate', '100 માંથી કેટલા ટ્રેડમાં નફો થયો.', 'How many trades out of 100 made money.'],
    ['Profit factor', 'કુલ નફો ભાગ્યા કુલ ખોટ. 1 થી ઉપર હોય તો એકંદરે નફો.', 'Total profit divided by total loss. Above 1 means you are ahead.'],
    ['Worst fall', 'ખાતું તેના સૌથી ઊંચા સ્તરથી કેટલું નીચે ગયું. તેને drawdown પણ કહે છે.', 'How far the account dropped from its best point. Also called drawdown.'] ] },
  { t: ['ચાર્ટના શબ્દો', 'Chart words'], list: [
    ['Candle', 'નક્કી સમયનો શરૂઆતનો, બંધ, સૌથી ઊંચો અને સૌથી નીચો ભાવ. લીલી ખાલી candle એટલે ભાવ વધ્યો, લાલ ભરેલી એટલે ઘટ્યો.', 'The open, close, high and low of one period. A hollow green candle rose, a filled red one fell.'],
    ['VWAP', 'આજે લોકોએ ચૂકવેલો સરેરાશ ભાવ.', 'The average price paid today.'],
    ['EMA', 'છેલ્લા ભાવોની સરેરાશ, જેમાં તાજા ભાવનું વજન વધારે હોય છે.', 'An average of recent prices that gives newer prices more weight.'],
    ['Supertrend', 'ભાવની સાથે ચાલતી રેખા. ભાવ તેની ઉપર હોય તો વલણ વધારાનું, નીચે હોય તો ઘટાડાનું.', 'A line that follows the price. Above it the trend is up, below it the trend is down.'],
    ['Bollinger', 'સરેરાશની ઉપર અને નીચેની બે રેખા. ભાવ મોટે ભાગે તેની વચ્ચે રહે છે.', 'Two lines above and below an average. The price stays between them most of the time.'],
    ['RSI', '0 થી 100 નો આંક. 70 થી ઉપર એટલે ભાવ ઝડપથી વધ્યો, 30 થી નીચે એટલે ઝડપથી ઘટ્યો.', 'A number from 0 to 100. Above 70 the price rose fast, below 30 it fell fast.'],
    ['ADX', 'વલણ કેટલું મજબૂત છે તે. 25 થી ઉપર એટલે મજબૂત. દિશા નથી બતાવતું.', 'How strong a trend is. Above 25 is strong. It does not show direction.'],
    ['Opening range', 'બજાર ખૂલ્યા પછીની પહેલી 15 મિનિટનો સૌથી ઊંચો અને સૌથી નીચો ભાવ.', 'The high and low of the first 15 minutes.'],
    ['Pivot', 'ગઈકાલના ભાવ પરથી ગણેલા સ્તર. ઘણા ટ્રેડર તેના પર નજર રાખે છે.', 'Levels worked out from yesterday’s prices. Many traders watch them.'] ] },
  { t: ['Futures અને options', 'Futures and options'], list: [
    ['Future', 'નક્કી તારીખ માટેનો લે-વેચનો કરાર. થોડા પૈસાથી મોટો સોદો થાય છે, એટલે નફો અને ખોટ બંને મોટાં.', 'A contract to buy or sell on a set date. A small deposit controls a big position, so gains and losses are both large.'],
    ['Call (CE)', 'ભાવ પૂરતો વધે તો ખરીદનારને ફાયદો થાય તેવો option.', 'An option whose buyer gains if the price rises enough.'],
    ['Put (PE)', 'ભાવ પૂરતો ઘટે તો ખરીદનારને ફાયદો થાય તેવો option.', 'An option whose buyer gains if the price falls enough.'],
    ['Strike', 'Option જે ભાવ માટે બનેલો છે તે નક્કી ભાવ.', 'The fixed price an option is built around.'],
    ['Premium', 'Option ખરીદવા માટે ચૂકવવાની કિંમત.', 'What you pay to buy an option.'],
    ['Lot', 'F&O માં એકસાથે લેવી પડતી સંખ્યા. અત્યારે Nifty નો એક lot 65 નો છે.', 'The fixed quantity you must trade in F&O. One Nifty lot is 65 at present.'],
    ['Expiry', 'કરારનો છેલ્લો દિવસ. શેરના option નફામાં હોય અને expiry સુધી રાખો તો શેરની ડિલિવરી થાય છે, જેમાં ઘણા વધારે પૈસા જોઈએ.', 'The last day of a contract. Stock options held in profit to expiry are settled in shares, which needs far more money.'],
    ['Open interest (OI)', 'હજી ખુલ્લા હોય તેવા સોદાની કુલ સંખ્યા.', 'The total number of positions still open.'],
    ['Long build-up', 'ભાવ વધ્યો અને OI પણ વધ્યો: નવા ખરીદદાર આવ્યા.', 'Price up and OI up: new buyers came in.'],
    ['Short build-up', 'ભાવ ઘટ્યો અને OI વધ્યો: નવા વેચનાર આવ્યા.', 'Price down and OI up: new sellers came in.'],
    ['Short covering', 'ભાવ વધ્યો અને OI ઘટ્યો: વેચનારા બહાર નીકળ્યા.', 'Price up and OI down: sellers got out.'],
    ['Long unwinding', 'ભાવ ઘટ્યો અને OI પણ ઘટ્યો: ખરીદનારા બહાર નીકળ્યા.', 'Price down and OI down: buyers got out.'],
    ['IV', 'Option ની કિંમતમાં સમાયેલી હલચલની અપેક્ષા. IV વધારે એટલે option મોંઘો.', 'The movement built into an option’s price. High IV means dearer options.'],
    ['Delta', 'શેર ₹1 ખસે ત્યારે option આશરે કેટલો ખસે.', 'Roughly how much an option moves when the share moves ₹1.'],
    ['Theta', 'એક દિવસ પસાર થવાથી option ની કિંમત આશરે કેટલી ઘટે.', 'Roughly how much value an option loses with each day.'],
    ['Straddle', 'એક જ strike ના call અને put બંને સાથે.', 'A call and a put at the same strike, held together.'],
    ['Spread', 'એક option ખરીદવો અને બીજો વેચવો, જેથી ખોટ મર્યાદામાં રહે.', 'Buying one option and selling another, so the loss is limited.'],
    ['Max pain', 'જે ભાવે expiry થાય તો option ખરીદનારાને કુલ સૌથી ઓછું મળે.', 'The expiry price at which option buyers together would receive the least.'] ] },
];

export const QUIZ: { q: T; a: T[]; ok: number; why: T }[] = [
  { q: ['તમે ₹1,000 ના ભાવે 50 શેર ખરીદ્યા. Stop ₹990 છે. Stop આવે તો કેટલી ખોટ?', 'You buy 50 shares at ₹1,000 with a stop at ₹990. What do you lose if the stop is hit?'], a: [['₹50', '₹50'], ['₹500', '₹500'], ['₹1,000', '₹1,000']], ok: 1, why: ['એક શેર પર ₹10 ની ખોટ. 50 શેર એટલે ₹500, અને ચાર્જ અલગ.', 'You lose ₹10 on each share. With 50 shares that is ₹500, plus charges.'] },
  { q: ['Signal પર **Sell** લખ્યું છે. નફો ક્યારે થાય?', 'A signal says **Sell**. When does it make money?'], a: [['ભાવ વધે ત્યારે', 'When the price rises'], ['ભાવ ઘટે ત્યારે', 'When the price falls'], ['ભાવ સ્થિર રહે ત્યારે', 'When the price stays still']], ok: 1, why: ['પહેલા ઊંચા ભાવે વેચીને પછી નીચા ભાવે ખરીદો, એટલે વચ્ચેનો ફરક નફો.', 'You sell at a higher price first and buy back lower. The difference is your profit.'] },
  { q: ['તમારું જોખમ ₹500 હતું અને પરિણામ +2R આવ્યું. કેટલા કમાયા?', 'You risked ₹500 and the result is +2R. How much did you make?'], a: [['₹250', '₹250'], ['₹502', '₹502'], ['₹1,000', '₹1,000']], ok: 2, why: ['R એટલે તમારું જોખમ. 2 × ₹500 = ₹1,000.', 'R is your risk, so 2 × ₹500 is ₹1,000.'] },
  { q: ['**Not proven** નો અર્થ શું?', 'What does **Not proven** mean?'], a: [['ચકાસણીમાં નફો સાબિત થયો નથી', 'Testing did not show that it makes money'], ['હજી ચકાસ્યું જ નથી', 'It was never tested'], ['થોડા દિવસમાં નફો થશે', 'It will make money in a few days']], ok: 0, why: ['જૂના ભાવ પર ચકાસ્યું છે, પણ પરિણામ નફો સાબિત કરવા પૂરતું નથી.', 'It was tested on past prices, but the result is not strong enough to prove a profit.'] },
  { q: ['આજની ખોટની મર્યાદા આવી ગઈ. હવે શું કરવું?', 'You have reached today’s loss limit. What now?'], a: [['મોટો ટ્રેડ કરીને ખોટ પાછી મેળવવી', 'Take a bigger trade to win it back'], ['આજે ટ્રેડ બંધ કરવો', 'Stop trading for today'], ['Stop કાઢી નાખવો', 'Remove the stop']], ok: 1, why: ['ઉતાવળે કરેલા ટ્રેડ ખોટ વધારે છે. બજાર કાલે પણ ખૂલશે.', 'Rushed trades make losses bigger. The market opens again tomorrow.'] },
  { q: ['તમે ₹100 ના premium પર Nifty નો એક call ખરીદ્યો. Lot 65 છે. વધુમાં વધુ કેટલી ખોટ?', 'You buy one Nifty call at a premium of ₹100. The lot is 65. What is the most you can lose?'], a: [['₹100', '₹100'], ['₹6,500', '₹6,500'], ['કોઈ મર્યાદા નથી', 'There is no limit']], ok: 1, why: ['Option ખરીદનાર ચૂકવેલી કિંમત ગુમાવી શકે: ₹100 × 65 = ₹6,500, અને ચાર્જ અલગ.', 'An option buyer can lose what was paid: ₹100 × 65 is ₹6,500, plus charges.'] },
  { q: ['આમાંથી શેમાં ખોટ સૌથી મોટી થઈ શકે?', 'Which of these can lose the most?'], a: [['Option ખરીદવો', 'Buying an option'], ['એકલો option વેચવો', 'Selling an option on its own'], ['Paper trade', 'A paper trade']], ok: 1, why: ['વેચનારને ફક્ત premium મળે છે, પણ ભાવ સામે જાય તો ખોટ ઘણી મોટી થઈ શકે.', 'The seller only earns the premium, but can lose far more if the price goes the wrong way.'] },
  { q: ['10 માંથી 8 paper trade માં નફો થયો. શું આ રીત સાબિત થઈ ગઈ?', '8 of your 10 paper trades made money. Is your method proven?'], a: [['હા, હવે સાચા પૈસા લગાવવા', 'Yes, time for real money'], ['ના, 10 ટ્રેડ બહુ ઓછા છે', 'No, 10 trades are too few']], ok: 1, why: ['થોડા ટ્રેડમાં નસીબ મોટો ભાગ ભજવે છે. પહેલા ઓછામાં ઓછા 30 પૂરા કરો.', 'Luck plays a big part in a few trades. Finish at least 30 first.'] },
];

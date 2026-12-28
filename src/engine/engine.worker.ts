/// <reference lib="webworker" />
import { UserError } from './core';
import { Scanner } from './scanner';

/** Runs off the main thread, so scanning hundreds of stocks never freezes the page. */
const s = new Scanner(); type Args = any[]; // eslint-disable-line @typescript-eslint/no-explicit-any
const calls: Record<string, (...a: Args) => unknown> = {
  start: () => { void s.start(); }, retry: () => s.retry(), hidden: (h) => { s.hidden = h; }, snapshot: () => s.snapshot(), search: (q) => s.search(q), stock: (x, f) => s.stock(x, f), oi: (x) => s.oi(x), options: (x, e) => s.options(x, e), replay: (x) => s.replay(x),
  proof: () => s.proofView(), testHere: (long) => { void s.testHere(long); }, useBuiltIn: () => s.useBuiltIn(), settings: () => s.settings(), saveSettings: (x) => s.saveSettings(x), trades: () => s.trades(), take: (i, k, e) => s.take(i, k, e), takeOwn: (x, k, d, st, t) => s.takeOwn(x, k, d, st, t), market: () => s.market(), habits: (x) => s.habits(x), oiView: () => s.oiView(), scanOi: () => { void s.scanOi(); }, straddle: (x, e) => s.straddle(x, e), takeStrategy: (...a) => (s.takeStrategy as (...q: Args) => unknown).apply(s, a), note: (i, t) => s.note(i, t), closeTrade: (i) => s.closeTrade(i), paper: () => s.paper(), refreshPaper: () => s.refreshPaper(),
  checkTake: (i, k, e) => s.checkTake(i, k, e), checkOwn: (x, k, d, st, t) => s.checkOwn(x, k, d, st, t), checkStrategy: (...a) => (s.checkStrategy as (...q: Args) => unknown).apply(s, a), lock: (d) => s.lock(d), unlock: () => s.unlock(), health: () => s.health(), reload: () => s.reload(),
  checkIdea: (i) => s.checkIdea(i), takeIdea: (i) => s.takeIdea(i), today: (p) => s.todayView(p), swing: (p) => s.swingView(p), checkSwing: (i) => s.checkSwing(i), takeSwing: (i) => s.takeSwing(i), long: () => s.longView(), share: (x) => s.share(x), swingProof: () => s.desk.proofView(), swingTest: () => { void s.desk.test(); }, swingBuiltIn: () => s.desk.builtIn(), addOwn: (x, q, p) => s.desk.addOwn(x, q, p), dropOwn: (i) => s.desk.dropOwn(i), companyState: () => s.desk.companyState(), backup: () => s.backup(), restore: (f) => s.restore(f),
  star: (x) => s.star(x), addAlert: (x, p) => s.addAlert(x, p), dropAlert: (i) => s.dropAlert(i),
};
addEventListener('message', async ({ data: { id, name, args } }) => {
  try { postMessage({ id, value: await calls[name](...args) }); }
  catch (e) { if (!(e instanceof UserError)) console.error(e); postMessage({ id, error: e instanceof UserError ? e.message : 'Something went wrong. Reload the page.' }); }
});

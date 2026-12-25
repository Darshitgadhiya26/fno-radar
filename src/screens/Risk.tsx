import { useEffect, useState } from 'react';
import { Settings, Trade, clock, cx, day, errorText, rupees, useApi } from '../api';
import { Button, Notice, Num } from '../design/kit';
import { useEvery } from '../hooks';
import './Risk.css';

type Key = 'capital' | 'riskPct' | 'dailyLossPct' | 'maxTradesPerDay' | 'maxOpen';
const FIELDS: { k: Key; n: string; u: string; step: number }[] = [
  { k: 'capital', n: 'Your trading capital', u: '₹', step: 1000 },
  { k: 'riskPct', n: 'Most you risk on one trade', u: '% of capital', step: 0.1 },
  { k: 'dailyLossPct', n: 'Stop for the day after losing', u: '% of capital', step: 0.1 },
  { k: 'maxTradesPerDay', n: 'Most trades in a day', u: '', step: 1 },
  { k: 'maxOpen', n: 'Most trades open at once', u: '', step: 1 },
];

export function Risk() {
  const api = useApi();
  const [v, setV] = useState<Settings | null>(null);
  const [open, setOpen] = useState<Trade[]>([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  useEffect(() => void load(), []);
  useEvery(
    () =>
      void api.call<Trade[]>('trades').then(
        (t) => setOpen(t.filter((x) => x.status === 'Open')),
        () => {},
      ),
    3000,
  );
  const load = async () => setV(await api.call<Settings>('settings'));

  async function act(work: () => Promise<unknown>, ok: string) {
    setMsg('');
    setError('');
    try {
      await work();
      await api.refresh();
      await load();
      setMsg(ok);
    } catch (e) {
      setError(errorText(e));
    }
  }
  const save = () =>
    act(async () => {
      if (!v!.capital) throw new Error('Type your trading capital first.');
      await api.call('saveSettings', { ...v, token: '' });
    }, 'Saved.');

  const s = api.snap!;
  const d = s.day;
  const set = s.capital > 0;
  const lost = Math.max(0, d.limit - d.left - d.openRisk);
  const share = (x: number) => `${d.limit ? Math.min(100, (100 * x) / d.limit) : 0}%`;
  const one = v ? (v.capital * v.riskPct) / 100 : 0;
  const all = v ? (v.capital * v.dailyLossPct) / 100 : 0;
  return (
    <div className="part c-risk">
      <div>
        <h2>
          {!set
            ? 'Start with your trading capital'
            : d.locked
              ? 'Trading is locked'
              : d.block
                ? 'No more trades right now'
                : `You can still lose ${rupees(d.left)} today`}
        </h2>
        <p className="soft">
          {!set
            ? 'Type only money you can afford to lose. Every limit in this app is worked out from it.'
            : (d.block ?? 'Every paper trade is checked against these limits before it opens.')}
        </p>
      </div>
      {error && <Notice>{error}</Notice>}
      {set && (
        <section className="panel">
          <h3>Today’s loss limit of {rupees(d.limit)}</h3>
          <div
            className="use"
            role="img"
            aria-label={`${rupees(lost)} lost, ${rupees(d.openRisk)} at risk in open trades, ${rupees(d.left)} left`}
          >
            <i className="a" style={{ width: share(lost) }} />
            <i className="b" style={{ width: share(d.openRisk) }} />
          </div>
          <dl className="key">
            <div>
              <dt>
                <i className="a" /> Lost today
              </dt>
              <dd>{rupees(lost)}</dd>
            </div>
            <div>
              <dt>
                <i className="b" /> At risk in open trades
              </dt>
              <dd>{rupees(d.openRisk)}</dd>
            </div>
            <div>
              <dt>
                <i /> Left for new trades
              </dt>
              <dd>{rupees(d.left)}</dd>
            </div>
          </dl>
          <dl className="facts">
            <div>
              <dt>Trades today</dt>
              <dd>
                {d.trades} of {d.max}
              </dd>
            </div>
            <div>
              <dt>Open now</dt>
              <dd>
                {d.open} of {d.maxOpen}
              </dd>
            </div>
            <div>
              <dt>Losses in a row</dt>
              <dd className={cx(d.streak >= 2 && 'dn')}>{d.streak}</dd>
            </div>
          </dl>
          {d.streak >= 2 && (
            <Notice>
              Your last {d.streak} trades lost money. Take a break. The next trade should be the same size or smaller, never bigger.
            </Notice>
          )}
          {open.length > 0 && (
            <ul>
              {open.map((t) => (
                <li key={t.id}>
                  <a href="#/trades">{t.label}</a>
                  <span className="soft">since {t.openedAt.slice(0, 10) === s.now.slice(0, 10) ? clock(t.openedAt) : day(t.openedAt)}</span>
                  <b>{t.risk === undefined ? '' : 'can lose ' + rupees(t.risk)}</b>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <div className="cols">
        {v && (
          <section className="panel">
            <h3>Your limits</h3>
            {FIELDS.map((f) => (
              <Num
                key={f.k}
                label={f.n}
                unit={f.u}
                step={f.step}
                placeholder={f.k === 'capital' ? 'Type an amount' : undefined}
                value={v[f.k] || null}
                onChange={(x) => setV({ ...v, [f.k]: x })}
              />
            ))}
            {one > 0 && (
              <p className="soft">
                One trade may lose {rupees(one)} with all charges. After {rupees(all)} the day is over.
              </p>
            )}
            {v.riskPct > 1 && <Notice>More than 1% on one trade is a lot for a beginner. Ten losses in a row can happen to anyone.</Notice>}
            <p className="acts">
              <Button kind="main" onClick={() => void save()}>
                Save limits
              </Button>
              {msg && (
                <span className="up" role="status">
                  {msg}
                </span>
              )}
            </p>
          </section>
        )}
        <section className={cx('panel lock', d.locked && 'on')}>
          <h3>Emergency lock</h3>
          <p>
            {d.locked
              ? d.locked + ' Open trades keep their stops, and you can still close them.'
              : 'Angry, tired or trying to win money back? Lock trading. No new paper trade can open and signal alerts stay silent. Open trades keep their stops.'}
          </p>
          {d.locked ? (
            d.canUnlock && <Button onClick={() => void act(() => api.call('unlock'), 'Trading is open again.')}>Unlock trading</Button>
          ) : (
            <p className="acts">
              <Button kind="sell" onClick={() => void act(() => api.call('lock', true), 'Locked until tomorrow.')}>
                Lock for today
              </Button>
              <Button onClick={() => void act(() => api.call('lock', false), 'Locked.')}>Lock until I unlock it</Button>
            </p>
          )}
          <p className="soft sm">A lock for today cannot be undone before tomorrow. That is its purpose.</p>
        </section>
      </div>
      <section className="panel">
        <h3>What this app refuses to do</h3>
        <ul className="plain">
          <li>It never suggests a bigger trade after a loss.</li>
          <li>It does not open a trade whose planned loss is over your limit, not even for one futures or option lot.</li>
          <li>It does not trade on old prices.</li>
          <li>It cannot send a real order. If you trade with a broker, these limits do not protect you there.</li>
        </ul>
      </section>
    </div>
  );
}

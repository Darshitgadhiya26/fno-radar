import { useEffect, useState } from 'react';
import { Settings, errorText, rupees, useApi } from '../api';
import { Button, Check, Notice, Num, Words } from '../design/kit';
import { Backup } from '../parts/Backup';
import { DesignPicker } from '../parts/DesignPicker';
import { MenuPicker } from '../parts/MenuPicker';
import './Settings.css';

type NumKey = { [K in keyof Settings]-?: Settings[K] extends number ? K : never }[keyof Settings];

const FIELDS: { k: NumKey; n: string; u: string; step: number }[] = [
  { k: 'capital', n: 'Trading capital', u: '₹', step: 1000 },
  { k: 'riskPct', n: 'Risk on one trade', u: '% of capital', step: 0.1 },
  { k: 'dailyLossPct', n: 'Stop for the day after losing', u: '% of capital', step: 0.1 },
  { k: 'maxTradesPerDay', n: 'Most trades in a day', u: '', step: 1 },
  { k: 'maxOpen', n: 'Most trades open at once', u: '', step: 1 },
  { k: 'brokerage', n: 'Your broker’s charge per order', u: '₹', step: 1 },
  { k: 'costPct', n: 'Cost used when testing signals', u: '% of value', step: 0.01 },
  { k: 'testDays', n: 'Days in “Test in my browser”', u: 'days', step: 30 },
  { k: 'testStocks', n: 'Stocks in that test', u: '', step: 10 },
];

export function SettingsPage() {
  const api = useApi();
  const [v, setV] = useState<Settings | null>(null);
  const [msg, setMsg] = useState('');
  const [bad, setBad] = useState(false);
  const [token, setToken] = useState('');
  useEffect(() => void load(), []);
  async function load() {
    setV(await api.call<Settings>('settings'));
  }

  function set(k: keyof Settings, x: unknown) {
    setV((v) => v && { ...v, [k]: x });
  }

  async function save(forget = false) {
    try {
      await api.call('saveSettings', { ...v, token, forget });
      setToken('');
      setBad(false);
      setMsg(forget ? 'Token removed.' : 'Saved.');
      await load();
    } catch (e) {
      setBad(true);
      setMsg(errorText(e));
    }
  }
  const s = api.snap;
  return (
    <div className="part c-settings">
      {v && (
        <>
          <h2>Settings</h2>
          <DesignPicker />
          <MenuPicker />
          <section className="panel">
            <h3>
              {v.hasToken ? (s?.ticks ? 'Tick-by-tick prices are on' : 'Your Upstox token is saved') : 'Tick-by-tick prices, optional'}
            </h3>
            <p>
              Live prices already work without any login. They refresh every few seconds for the stock you are looking at and every few
              minutes for the rest. A free Upstox Analytics Token makes every price move with each trade and fills the option chain at once.
            </p>
            {!v.hasToken && (
              <ol>
                <li>
                  Open an Upstox account, or log in at{' '}
                  <a href="https://account.upstox.com/developer/apps" target="_blank" rel="noopener">
                    account.upstox.com/developer/apps
                  </a>
                  .
                </li>
                <li>Go to the Analytics tab and choose Generate Token. It is free, read-only and lasts one year.</li>
                <li>Paste it here.</li>
              </ol>
            )}
            <div className="f">
              <Words
                kind="password"
                label="Upstox Analytics Token"
                placeholder={v.hasToken ? 'Saved. Paste a new one to replace it' : 'Analytics Token'}
                value={token}
                onChange={setToken}
              />
              <Button kind="main" onClick={() => save()}>
                Save
              </Button>
              {v.hasToken && (
                <Button kind="link" onClick={() => save(true)}>
                  Remove token
                </Button>
              )}
            </div>
            <p className="soft sm">
              The token stays in this browser and goes only to Upstox. An Analytics Token cannot place orders, and neither can this site.
            </p>
          </section>
          <section className="panel">
            <h3>Your trading rules</h3>
            <p className="soft">
              {v.capital > 0 ? (
                <>
                  With these rules one trade risks {rupees((v.capital * v.riskPct) / 100)} and the day ends at a loss of{' '}
                  {rupees((v.capital * v.dailyLossPct) / 100)}.
                </>
              ) : (
                'Type your trading capital first. Every limit is worked out from it.'
              )}{' '}
              <a href="#/risk">Risk Manager</a> shows how much of them is used today.
            </p>
            <div className="grid">
              {FIELDS.map((f) => (
                <Num
                  key={f.k}
                  label={f.n}
                  unit={f.u}
                  step={f.step}
                  value={v[f.k] || (f.k === 'capital' ? null : v[f.k])}
                  onChange={(x) => set(f.k, x)}
                />
              ))}
            </div>
            <Check on={!!v.signalAlerts} onChange={(on) => set('signalAlerts', on)}>
              Tell me about new signals, except types that lost in testing
            </Check>
            <Check on={!!v.sound} onChange={(on) => set('sound', on)}>
              Play a sound with alerts
            </Check>
            <Check
              on={!!v.voice}
              onChange={(on) => {
                set('voice', on);
                if (on) api.say('Voice alerts are on.');
              }}
            >
              Speak alerts aloud
            </Check>
            <p>
              <Button kind="main" onClick={() => save()}>
                Save
              </Button>
            </p>
          </section>
          <Backup />
          {msg && <div role="status">{bad ? <Notice>{msg}</Notice> : <p className="up">{msg}</p>}</div>}
        </>
      )}
    </div>
  );
}

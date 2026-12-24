import { useState } from 'react';
import { clock, cx, errorText, price, useApi } from '../api';
import { Button, Notice, Num } from '../design/kit';
import { Find } from '../parts/Find';
import './Alerts.css';

export function Alerts() {
  const api = useApi();
  const [sym, setSym] = useState('');
  const [error, setError] = useState('');
  const [canAsk, setCanAsk] = useState('Notification' in window && Notification.permission === 'default');

  const [at, setAt] = useState<number | null>(null);

  async function add() {
    try {
      setError('');
      await api.call('addAlert', sym, at);
      setAt(null);
      await api.refresh();
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function drop(id: string) {
    await api.call('dropAlert', id);
    await api.refresh();
  }

  async function ask() {
    try {
      await Notification.requestPermission();
    } catch {
      /* not offered here */
    }
    setCanAsk(false);
  }
  const s = api.snap!;
  return (
    <div className="part c-alerts">
      <div>
        <h2>Alerts</h2>
        <p className="soft">
          Alerts work while this page is open in a tab. {s.sound ? 'They make a short sound.' : 'Sound is off in Settings.'}
        </p>
      </div>
      <section className="panel">
        <h3>New price alert</h3>
        <div className="f">
          <Find hint={sym || 'Stock'} onPick={(e) => setSym(e)} />
          <Num label="Price" hidden step={0.05} placeholder="Price" value={at} onChange={setAt} />
          <Button kind="main" disabled={!sym} onClick={add}>
            Add alert
          </Button>
        </div>
        {sym && (
          <p className="soft">
            {sym}
            {api.rows.get(sym) ? ' is at ' + price(api.rows.get(sym)!.ltp) : ''}
          </p>
        )}
        {error && <Notice>{error}</Notice>}
      </section>
      {s.alerts.length ? (
        <section className="panel">
          <ul>
            {s.alerts.map((x) => (
              <li key={x.id} className={cx(x.done && 'done')}>
                <a href={'#/stock/' + encodeURIComponent(x.symbol)}>{x.symbol}</a>
                <span>
                  {x.above ? 'rises to' : 'falls to'} {price(x.price)}
                </span>
                <span className="soft">{x.done ? 'Reached at ' + clock(x.done) : 'Waiting'}</span>
                <Button kind="link" onClick={() => drop(x.id)}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="soft">No alerts yet.</p>
      )}
      {canAsk && (
        <section className="panel">
          <h3>Show alerts when you are in another tab</h3>
          <p>
            <Button onClick={() => ask()}>Allow notifications</Button>
          </p>
        </section>
      )}
    </div>
  );
}

import { Fragment, useEffect, useMemo, useState } from 'react';
import { Page, cx, keep, price, recall, useApi } from '../api';
import { Button, Choice, Notice, Seg, Slide, Verdict, Words } from '../design/kit';
import { bill } from '../engine/charges';
import { IconName } from '../parts/icons';
import { Ico } from '../parts/Parts';
import { ANY, DOES, OPEN, PARTS, QUIZ, RULES, SCREENS, T, TABS, UI, WORDS } from './learn-text';
import './Learn.css';
/** Text with **bold** parts. */
export function Tx({ t }: { t: string }) {
  return (
    <span className="part c-tx">
      {t.split('**').map((x, i) => (
        <span key={i} className={cx(i % 2 === 1 && 'b')}>
          {x}
        </span>
      ))}
    </span>
  );
}

const SHARES = 50,
  ENTRY = 1000;

export function Learn() {
  const api = useApi();
  const whole = (n: number) => n.toLocaleString('en-IN');
  const [gu, setGu] = useState(() => recall<string>('lang', 'gu') !== 'en');
  const s = (t: T) => t[gu ? 0 : 1];
  const topic = api.topic;
  const tab = useMemo(
    () => (TABS.some((t) => t.id === topic) ? topic : SCREENS.some((x) => x.id === topic) ? 'screens' : 'start'),
    [topic],
  );
  const [shown, setShown] = useState('');
  const name = (p: Page) => SCREENS.find((x) => x.id === p)?.name ?? p;
  const icon = (p: Page): IconName => (p === 'stock' ? 'star' : (p as IconName));
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set(recall<string[]>('steps', [])));
  const [dir, setDir] = useState(1);
  const [move, setMove] = useState(5);
  const at = ENTRY + move * dir;
  const r = move / 10;
  const pos = ((move + 10) / 30) * 100;
  const sr = useMemo(() => {
    return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(r % 1 ? ((r * 10) % 1 ? 2 : 1) : 0) + 'R';
  }, [r]);
  const story = useMemo(() => {
    const g = gu,
      m = move,
      rs = '₹' + price(Math.abs(m * SHARES)).replace('.00', ''),
      px = '₹' + price(at).replace('.00', '');
    if (m <= -10) return g ? `Stop આવી ગયો. ટ્રેડ બંધ, ${rs} ની ખોટ.` : `The stop is hit. The trade closes with a loss of ${rs}.`;
    if (m >= 20) return g ? `Target આવી ગયો. ટ્રેડ બંધ, ${rs} નો નફો.` : `The target is hit. The trade closes with a profit of ${rs}.`;
    if (!m) return g ? `ભાવ ${px} છે. હજી નફો પણ નથી, ખોટ પણ નથી.` : `The price is ${px}. No profit or loss yet.`;
    return g
      ? `ભાવ ${px} છે. અત્યારે ${rs} ${m > 0 ? 'નો નફો' : 'ની ખોટ'}.`
      : `The price is ${px}. Right now that is a ${m > 0 ? 'profit' : 'loss'} of ${rs}.`;
  }, [gu, move, at]);
  const charge = useMemo(() => {
    const e = ENTRY * SHARES,
      x = at * SHARES,
      t = bill('STOCK', dir > 0 ? e : x, dir > 0 ? x : e, 20).total.toFixed(0);
    return gu ? `ચાર્જ આશરે ₹${t} અલગથી લાગે.` : `Charges of about ₹${t} come on top.`;
  }, [at, dir, gu]);
  const [look, setLook] = useState('');
  const words = useMemo(() => {
    const q = look.trim().toLowerCase();
    return q
      ? WORDS.map((g) => ({ ...g, list: g.list.filter((w) => w.join(' ').toLowerCase().includes(q)) })).filter((g) => g.list.length)
      : WORDS;
  }, [look]);
  const [at_, setAt_] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [good, setGood] = useState(0);
  const verdict = useMemo(() => {
    const a = good >= 7,
      g = gu;
    return a
      ? g
        ? 'સરસ. મૂળ વાત સમજાઈ ગઈ છે. હવે Practice માં હાથ અજમાવો.'
        : 'Well done. You have the basics. Now try them in Practice.'
      : g
        ? '"Signal વાંચો" અને "શબ્દો" ફરી એક વાર વાંચો, પછી ફરી પ્રયત્ન કરો.'
        : 'Read “Read a signal” and “Words” once more, then try again.';
  }, [good, gu]);
  useEffect(() => api.markLearnt(), []);
  useEffect(() => {
    if (!SCREENS.some((x) => x.id === topic)) return;
    setShown(topic);
    const t = setTimeout(() => document.getElementById('s-' + topic)?.scrollIntoView({ block: 'start' }), 60);
    return () => clearTimeout(t);
  }, [topic]);
  function speak(l: string) {
    setGu(l === 'gu');
    keep('lang', JSON.stringify(l));
  }

  function toggle(id: string, open: boolean) {
    if (open) setShown(id);
    else if (shown === id) setShown('');
  }

  function tick(id: string) {
    const n = new Set(ticked);
    if (!n.delete(id)) n.add(id);
    setTicked(n);
    keep('steps', JSON.stringify([...n]));
  }

  function turn(d: number) {
    setDir(d);
    setMove(5);
  }

  function answer(i: number) {
    setChosen(i);
    if (i === QUIZ[at_].ok) setGood((n) => n + 1);
  }

  function onward() {
    setAt_((n) => n + 1);
    setChosen(null);
  }

  function restart() {
    setAt_(0);
    setGood(0);
    setChosen(null);
  }

  const x = QUIZ[at_];
  return (
    <div className={cx('part c-learn', gu && 'gu')} lang={gu ? 'gu' : 'en'}>
      <div className="head">
        <div>
          <h2>{s(UI.title)}</h2>
          <p className="soft">{s(UI.sub)}</p>
        </div>
        <Seg label="Language">
          <Choice on={gu} onPick={() => speak('gu')}>
            ગુજરાતી
          </Choice>
          <Choice on={!gu} onPick={() => speak('en')}>
            English
          </Choice>
        </Seg>
      </div>
      <nav className="tabs" aria-label="Learn">
        {TABS.map((t) => (
          <a key={t.id} href={'#/learn/' + t.id} aria-current={tab === t.id ? 'page' : undefined}>
            {s(t.t)}
          </a>
        ))}
      </nav>
      {tab === 'start' && (
        <>
          <section className="panel">
            <h3>{s(UI.does)}</h3>
            <ul className="plain">
              {DOES.map((t, i) => (
                <li key={i}>
                  <Tx t={s(t)} />
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <div className="row">
              <h3>{s(UI.week)}</h3>
              <b className="n">
                {ticked.size}/{ANY.length + OPEN.length}
              </b>
            </div>
            <div className="bar" aria-hidden="true">
              <i style={{ width: `${(100 * ticked.size) / (ANY.length + OPEN.length)}%` }} />
            </div>
            <p className="soft sm">{s(UI.tick)}</p>
            {[
              { t: UI.any, l: ANY },
              { t: UI.open, l: OPEN },
            ].map((g, i) => (
              <Fragment key={i}>
                <h4>{s(g.t)}</h4>
                <ul className="steps">
                  {g.l.map((x) => (
                    <li key={x.id} className={cx(ticked.has(x.id) && 'did')}>
                      <label>
                        <input type="checkbox" checked={ticked.has(x.id)} onChange={() => tick(x.id)} />
                        <Tx t={s(x.t)} />
                      </label>
                      <Button href={'#/' + x.page}>{name(x.page)}</Button>
                    </li>
                  ))}
                </ul>
              </Fragment>
            ))}
          </section>
          <section className="panel">
            <h3>{s(UI.rules)}</h3>
            <ul className="plain">
              {RULES.map((t, i) => (
                <li key={i}>{s(t)}</li>
              ))}
            </ul>
            <Notice>
              {s(UI.sebi)}{' '}
              <a href="https://www.sebi.gov.in/sebi_data/attachdocs/aug-2026/1787233601328.pdf" target="_blank" rel="noopener">
                {s(UI.source)}
              </a>
            </Notice>
          </section>
        </>
      )}
      {tab === 'signal' && (
        <>
          <section className="panel try">
            <div className="row">
              <h3>{s(UI.try)}</h3>
              <Seg label="Buy or Sell">
                <Choice on={dir > 0} onPick={() => turn(1)}>
                  Buy
                </Choice>
                <Choice on={dir < 0} onPick={() => turn(-1)}>
                  Sell
                </Choice>
              </Seg>
            </div>
            <p className="soft">{s(UI.eg)}</p>
            <div className="slide">
              <Slide min={-10} max={20} step={0.5} value={move} label={s(UI.price)} says={'₹' + price(at)} onChange={setMove} />
              <div className="track" aria-hidden="true">
                <i className="loss" />
                <i className="gain" />
                <i className="mark" />
                <span className={cx('dot', r > 0 && 'good')} style={{ left: `${pos}%` }} />
              </div>
            </div>
            <div className="ends">
              <span>
                <small>Stop</small>₹{whole(ENTRY - 10 * dir)}
              </span>
              <span className="mid">
                <small>Entry</small>₹{whole(ENTRY)}
              </span>
              <span>
                <small>Target</small>₹{whole(ENTRY + 20 * dir)}
              </span>
            </div>
            <p className="say" role="status">
              <b className={cx(r > 0 && 'up', r < 0 && 'dn')}>{sr}</b> {story}
            </p>
            <p className="soft sm">{charge}</p>
          </section>
          <section className="panel">
            <h3>{s(UI.parts)}</h3>
            <dl>
              {PARTS.map((x) => (
                <div key={x.name}>
                  <dt>
                    {x.name === 'Not proven' ? (
                      <Verdict of="unproven">{x.name}</Verdict>
                    ) : x.name === 'Lost in testing' ? (
                      <Verdict of="loses">{x.name}</Verdict>
                    ) : (
                      <> {x.name} </>
                    )}
                  </dt>
                  <dd>
                    <Tx t={s(x.t)} />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="foot">
              <Button kind="main" href="#/signals">
                {s(UI.today)}
              </Button>
            </p>
          </section>
        </>
      )}
      {tab === 'screens' && (
        <div className="acc">
          {SCREENS.map((x) => (
            <details key={x.id} id={'s-' + x.id} open={shown === x.id} onToggle={(e) => toggle(x.id, e.currentTarget.open)}>
              <summary>
                <Ico n={icon(x.id)} />
                <b>{x.name}</b>
                <Ico className="chev" n="chev" s={18} />
              </summary>
              <div className="in">
                <p>
                  <Tx t={s(x.what)} />
                </p>
                <h4>{s(UI.use)}</h4>
                <p>
                  <Tx t={s(x.how)} />
                </p>
                <Notice>
                  <b className="gap">{s(UI.care)}:</b>
                  <Tx t={s(x.care)} />
                </Notice>
                <p className="foot">
                  <Button kind="main" href={x.id === 'stock' ? '#/stock/RELIANCE' : '#/' + x.id}>
                    {gu
                      ? (x.id === 'stock' ? 'RELIANCE' : x.name) + ' ' + s(UI.go)
                      : s(UI.go) + ' ' + (x.id === 'stock' ? 'RELIANCE' : x.name)}
                  </Button>
                </p>
              </div>
            </details>
          ))}
        </div>
      )}
      {tab === 'words' && (
        <>
          <div className="look">
            <Ico n="search" s={18} />
            <Words kind="search" label={s(UI.find)} placeholder={s(UI.find)} value={look} onChange={setLook} />
          </div>
          {words.map((g, i) => (
            <section key={i} className="panel">
              <h3>{s(g.t)}</h3>
              <dl>
                {g.list.map((w) => (
                  <div key={w[0]}>
                    <dt>{w[0]}</dt>
                    <dd>{gu ? w[1] : w[2]}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          {words.length === 0 && <p className="panel empty">{s(UI.none)}</p>}
        </>
      )}
      {tab === 'quiz' && (
        <section className="panel quiz">
          {x ? (
            <>
              <p className="soft">
                {at_ + 1} / {QUIZ.length}
              </p>
              <h3>
                <Tx t={s(x.q)} />
              </h3>
              <div className="ans">
                {x.a.map((a, i) => (
                  <button
                    key={i}
                    className={cx('btn', chosen !== null && i === x.ok && 'ok', chosen === i && i !== x.ok && 'no')}
                    disabled={chosen !== null}
                    onClick={() => answer(i)}
                  >
                    {s(a)}
                    {chosen !== null && i === x.ok ? <Ico n="check" s={18} /> : chosen === i ? <Ico n="close" s={18} /> : null}
                  </button>
                ))}
              </div>
              {chosen !== null && (
                <>
                  <p role="status">
                    <b>{s(chosen === x.ok ? UI.right : UI.wrong)}</b> {s(x.why)}
                  </p>
                  <p>
                    <Button kind="main" onClick={() => onward()}>
                      {s(at_ + 1 < QUIZ.length ? UI.next : UI.end)}
                    </Button>
                  </p>
                </>
              )}
            </>
          ) : (
            <>
              <h3>{gu ? QUIZ.length + ' માંથી ' + good + ' સાચા' : good + ' of ' + QUIZ.length + ' right'}</h3>
              <p>{verdict}</p>
              <p className="foot">
                <Button onClick={() => restart()}>{s(UI.again)}</Button>
                <Button kind="main" href="#/practice">
                  Practice
                </Button>
              </p>
            </>
          )}
        </section>
      )}
    </div>
  );
}

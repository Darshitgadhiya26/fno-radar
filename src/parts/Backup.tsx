import { useRef, useState } from 'react';
import { errorText, useApi } from '../api';
import { Button, Notice } from '../design/kit';

/** Saves everything the person made as one file, and brings it back. The token is never in the file. */
export function Backup() {
  const api = useApi();
  const pick = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const [bad, setBad] = useState('');
  const [file, setFile] = useState<{ name: string; data: unknown; made: string } | null>(null);
  async function save() {
    setBad('');
    try {
      const b = await api.call<{ made: string }>('backup');
      const url = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `fno-radar-${b.made.slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setMsg('The backup is in your downloads. Your Upstox token is not in it.');
    } catch (e) {
      setBad(errorText(e));
    }
  }
  async function read(f?: File) {
    setMsg('');
    setBad('');
    setFile(null);
    if (!f) return;
    try {
      if (f.size > 20e6) throw 0;
      const data = JSON.parse(await f.text()) as { app?: string; made?: string };
      if (data?.app !== 'fno-radar') throw 0;
      setFile({ name: f.name, data, made: String(data.made ?? '').slice(0, 10) });
    } catch {
      setBad('This is not a backup of FNO Radar.');
    }
  }
  async function restore() {
    try {
      await api.call('restore', file!.data);
      location.reload();
    } catch (e) {
      setBad(errorText(e));
      setFile(null);
    }
  }
  return (
    <section className="panel">
      <h3>Backup</h3>
      <p>
        Your trades, watchlist, alerts, limits, own shares and the record of all calls live in this browser only. Clearing the browser
        deletes them. Save a copy from time to time, or use it to move to another phone.
      </p>
      <div className="f">
        <Button onClick={() => void save()}>Save a backup</Button>
        <Button onClick={() => pick.current?.click()}>Bring back a backup</Button>
        <input
          ref={pick}
          type="file"
          accept="application/json,.json"
          hidden
          aria-label="Backup file"
          onChange={(e) => {
            void read(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {file && (
        <Notice>
          {file.name}
          {file.made && ` from ${file.made}`} will replace everything that is in this browser now, including your paper trades.{' '}
          <Button kind="main" onClick={() => void restore()}>
            Replace now
          </Button>{' '}
          <Button kind="link" onClick={() => setFile(null)}>
            Cancel
          </Button>
        </Notice>
      )}
      {msg && (
        <p className="up" role="status">
          {msg}
        </p>
      )}
      {bad && <Notice>{bad}</Notice>}
    </section>
  );
}

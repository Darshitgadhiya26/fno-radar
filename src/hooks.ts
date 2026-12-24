import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorText } from './api';

/** Runs now and then again every few milliseconds, for as long as the screen is open. */
export function useEvery(work: () => void, ms: number, deps: unknown[] = []) {
  const latest = useRef(work);
  latest.current = work;
  useEffect(() => {
    latest.current();
    const t = setInterval(() => latest.current(), ms);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, ...deps]);
}

/** One engine call whose answer stays fresh while the screen is open. An old answer never replaces a newer one. */
export function useCall<T>(name: string, args: unknown[] = [], ms = 0) {
  const [value, setValue] = useState<T | null>(null);
  const [error, setError] = useState('');
  const turn = useRef(0);
  const key = JSON.stringify(args);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const v = await api.call<T>(name, ...(JSON.parse(key) as unknown[]));
      if (mine === turn.current) {
        setValue(v);
        setError('');
      }
    } catch (e) {
      if (mine === turn.current) setError(errorText(e));
    }
  }, [name, key]);
  useEffect(() => {
    void load();
    const t = ms ? setInterval(load, ms) : 0;
    return () => {
      turn.current++;
      clearInterval(t);
    };
  }, [load, ms]);
  return { value, error, load, setValue };
}

/** Runs work, waits as long as it asks for, and runs again, until something in deps changes. Null means stop. */
export function useLoop(work: (live: () => boolean) => Promise<number | null>, deps: unknown[]) {
  const latest = useRef(work);
  latest.current = work;
  useEffect(() => {
    let on = true;
    let timer = 0;
    const run = async () => {
      const wait = await latest.current(() => on);
      if (on && wait !== null) timer = window.setTimeout(run, wait);
    };
    timer = window.setTimeout(run);
    return () => {
      on = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

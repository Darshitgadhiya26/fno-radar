import { useEffect, useState } from 'react';
import { cx } from '../../api';
import type { ButtonProps, CheckProps, Kit, NumProps, PickProps, SegProps, SlideProps, WordsProps } from '../kit';
import { Frame } from './Frame';
import { Market } from './Market';
import { Ruler } from './Ruler';
import { Swarm } from './Swarm';
import './pro.css';

/** The design made with the UI UX Pro Max skill: dark navy and amber, soft corners, coloured side labels. */
function Button({ kind = 'plain', className, href, label, pressed, children, ...rest }: ButtonProps) {
  const name = cx(
    kind === 'icon' || kind === 'link' ? kind : 'btn',
    kind !== 'icon' && kind !== 'link' && kind !== 'plain' && kind,
    className,
  );
  return href ? (
    <a className={name} href={href} aria-label={label} title={rest.title} onClick={rest.onClick}>
      {children}
    </a>
  ) : (
    <button className={name} aria-label={label} aria-pressed={pressed} {...rest}>
      {children}
    </button>
  );
}
const Seg = ({ label, chips, className, children }: SegProps) => (
  <div className={cx(chips ? 'chips' : 'seg', className)} role="group" aria-label={label}>
    {children}
  </div>
);
/** Keeps what is being typed, so a half-typed number such as "12." is left alone. */
function Num({ value, onChange, label, hidden, unit, placeholder, step, min, max }: NumProps) {
  const show = (v: number | null) => (v === null || Number.isNaN(v) ? '' : String(v));
  const [text, setText] = useState(show(value));
  useEffect(() => {
    if (value !== null && !Number.isNaN(value) && Number(text) !== value) setText(show(value));
    if (value === null) setText('');
  }, [value]);
  const box = (
    <input
      type="number"
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      step={step}
      min={min}
      max={max}
      aria-label={hidden ? label : undefined}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.valueAsNumber);
      }}
    />
  );
  if (hidden) return box;
  if (unit === undefined)
    return (
      <label>
        {label}
        {box}
      </label>
    );
  return (
    <label>
      <span>{label}</span>
      <span className="i">
        {box}
        {unit}
      </span>
    </label>
  );
}
const Words = ({ value, onChange, label, placeholder, kind = 'text', max }: WordsProps) =>
  kind === 'long' ? (
    <textarea rows={2} aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
  ) : (
    <input
      type={kind}
      autoComplete="off"
      aria-label={label}
      placeholder={placeholder}
      maxLength={max}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
const Pick = ({ value, onChange, label, options }: PickProps) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
    {options.map(([v, name]) => (
      <option key={v} value={v}>
        {name}
      </option>
    ))}
  </select>
);
const Check = ({ on, onChange, children }: CheckProps) => (
  <label className="check">
    <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /> {children}
  </label>
);
const Slide = ({ value, onChange, label, says, min, max, step }: SlideProps) => (
  <input
    type="range"
    min={min}
    max={max}
    step={step}
    value={value}
    aria-label={label}
    aria-valuetext={says}
    onChange={(e) => onChange(e.target.valueAsNumber)}
  />
);

export const pro: Kit = {
  Button,
  Seg,
  Num,
  Words,
  Pick,
  Check,
  Slide,
  Notice: ({ children }) => <p className="warn">{children}</p>,
  Verdict: ({ of, children }) => <span className={'verdict ' + of}>{children}</span>,
  Frame,
  Picture: Swarm,
  TradeLine: Ruler,
  Market,
};

import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button as AButton } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Link } from '@astryxdesign/core/Link';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Selector } from '@astryxdesign/core/Selector';
import { Switch } from '@astryxdesign/core/Switch';
import { Tab, TabList } from '@astryxdesign/core/TabList';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { ToggleButton } from '@astryxdesign/core/ToggleButton';
import { Children, ReactElement, ReactNode, isValidElement, useEffect, useState } from 'react';
import { cx } from '../../api';
import type { ButtonProps, CheckProps, ChoiceProps, Kit, NumProps, PickProps, SegProps, SlideProps, WordsProps } from '../kit';
import { Blocks } from './Blocks';
import { Frame } from './Frame';
import { Market } from './Market';
import { TradeRuler } from './Ruler';
import './astryx.css';

/** Meta's Astryx design system: white, black and concrete grey, square corners, and one yellow mark that always means "now". */

/** Astryx controls want their name as plain text, so read it out of whatever is inside. */
function words(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(words).join('');
  return isValidElement<{ children?: ReactNode }>(node) ? words(node.props.children) : '';
}

function Button({ kind = 'plain', className, href, label, title, pressed, disabled, onClick, children }: ButtonProps) {
  const name = label ?? words(children).trim();
  if (kind === 'icon')
    return (
      <IconButton
        className={cx('icon', className)}
        label={name}
        tooltip={title}
        icon={children}
        variant="ghost"
        href={href}
        isDisabled={disabled}
        aria-pressed={pressed}
        onClick={onClick}
      />
    );
  if (kind === 'link' && href)
    return (
      <Link className={cx('link', className)} href={href} isStandalone>
        {children}
      </Link>
    );
  return (
    <AButton
      className={cx(kind === 'link' ? 'link' : 'btn', kind === 'buy' && 'buy', kind === 'sell' && 'sell', className)}
      label={name}
      variant={kind === 'main' ? 'primary' : kind === 'link' ? 'ghost' : 'secondary'}
      size={kind === 'link' ? 'md' : 'lg'}
      href={href}
      isDisabled={disabled}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <span className="ax-in">{children}</span>
    </AButton>
  );
}

function Seg({ label, many, chips, className, children }: SegProps) {
  const items = Children.toArray(children).filter(isValidElement) as ReactElement<ChoiceProps>[];
  const now = String(items.findIndex((x) => x.props.on));
  const pick = (v: string) => items[+v]?.props.onPick();
  if (many || chips)
    return (
      <div className={cx('chips', className)} role="group" aria-label={label}>
        {items.map((x) => (
          <ToggleButton
            key={x.key}
            size="lg"
            label={words(x.props.children).trim()}
            isPressed={x.props.on}
            onPressedChange={() => x.props.onPick()}
          >
            <span className="ax-in">{x.props.children}</span>
          </ToggleButton>
        ))}
      </div>
    );
  // Too long for one row on a phone, so use tabs, which slide sideways
  const length = items.reduce((n, x) => n + words(x.props.children).length * 8 + 24, 0);
  if (items.length > 4 || length > 345)
    return (
      <TabList size="lg" className={cx('seg', className)} edge="outsetStart" aria-label={label} value={now} onChange={pick}>
        {items.map((x, i) => (
          <Tab key={x.key} value={String(i)} label={words(x.props.children)} />
        ))}
      </TabList>
    );
  return (
    <SegmentedControl size="lg" className={cx('seg', className)} label={label} value={now} onChange={pick}>
      {items.map((x, i) => (
        <SegmentedControlItem key={x.key} value={String(i)} label={words(x.props.children)} />
      ))}
    </SegmentedControl>
  );
}

/** Keeps what is being typed, so a half-typed number such as "12." is left alone. */
function Num({ value, onChange, label, hidden, unit, placeholder, min, max }: NumProps) {
  const show = (v: number | null) => (v === null || Number.isNaN(v) ? '' : String(v));
  const [text, setText] = useState(show(value));
  useEffect(() => {
    if (value === null) setText('');
    else if (!Number.isNaN(value) && Number(text) !== value) setText(show(value));
  }, [value]);
  const n = text.trim() === '' ? NaN : Number(text);
  const wrong = text.trim() !== '' && (Number.isNaN(n) || (min !== undefined && n < min) || (max !== undefined && n > max));
  return (
    <TextInput
      width="100%"
      size="lg"
      inputMode="decimal"
      autoComplete="off"
      label={unit ? `${label}, ${unit}` : label}
      isLabelHidden={hidden}
      placeholder={placeholder}
      value={text}
      status={wrong ? { type: 'error' } : undefined}
      onChange={(v) => {
        setText(v);
        onChange(v.trim() === '' ? NaN : Number(v));
      }}
    />
  );
}
const Words = ({ value, onChange, label, placeholder, kind = 'text', max }: WordsProps) =>
  kind === 'long' ? (
    <TextArea label={label} isLabelHidden rows={2} placeholder={placeholder} value={value} onChange={(v) => onChange(v)} width="100%" />
  ) : (
    <TextInput
      size="lg"
      type={kind}
      label={label}
      isLabelHidden
      autoComplete="off"
      placeholder={placeholder}
      value={value}
      onChange={(v) => onChange(max ? v.slice(0, max) : v)}
      width="100%"
    />
  );
const Pick = ({ value, onChange, label, options }: PickProps) => (
  <Selector
    size="lg"
    label={label}
    isLabelHidden
    presentation="adaptive"
    value={value}
    options={options.map(([v, name]) => ({ value: v, label: name }))}
    onChange={(v) => v !== null && onChange(v)}
  />
);
const Check = ({ on, onChange, children }: CheckProps) => <Switch label={words(children)} value={on} onChange={(v) => onChange(v)} />;
/** The page draws the scale itself, with the stop, entry and target on it, so this is only the handle's reach. */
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

export const astryx: Kit = {
  Button,
  Seg,
  Num,
  Words,
  Pick,
  Check,
  Slide,
  Notice: ({ children }) => <Banner status="warning" title={children} />,
  Verdict: ({ of, children }) => (
    <Badge className="verdict" variant={of === 'works' ? 'success' : of === 'loses' ? 'error' : 'neutral'} label={children} />
  ),
  Frame,
  Picture: Blocks,
  TradeLine: TradeRuler,
  Market,
};

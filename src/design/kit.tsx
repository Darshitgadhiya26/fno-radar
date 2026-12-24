import { ComponentType, Context, ReactNode, createContext, useContext } from 'react';
import type { Row, Signal } from '../api';

/**
 * The building blocks every screen is made of. Each design in this folder (pro, astryx) supplies its own version,
 * so a screen is written once and never needs to know which design is on.
 */
export interface ButtonProps {
  /** main: the one thing to do here. buy, sell: coloured by side. icon: a picture only, so give it a label. link: reads as text. */
  kind?: 'plain' | 'main' | 'buy' | 'sell' | 'icon' | 'link';
  children: ReactNode;
  onClick?: () => void;
  /** Makes it a link instead. */
  href?: string;
  label?: string;
  title?: string;
  pressed?: boolean;
  disabled?: boolean;
  className?: string;
}
export interface ChoiceProps {
  on: boolean;
  onPick: () => void;
  children: ReactNode;
  title?: string;
}
export interface SegProps {
  /** What the group chooses, for screen readers. */
  label: string;
  /** Several can be on at once. */
  many?: boolean;
  /** Round, wrapping buttons instead of one joined row. */
  chips?: boolean;
  className?: string;
  children: ReactNode;
}
export interface NumProps {
  value: number | null;
  onChange: (v: number) => void;
  /** Shown above the box. Use hidden to keep it for screen readers only. */
  label: string;
  hidden?: boolean;
  unit?: string;
  step?: number | 'any';
  min?: number;
  max?: number;
  placeholder?: string;
}
export interface WordsProps {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder?: string;
  kind?: 'text' | 'password' | 'search' | 'long';
  max?: number;
}
export interface PickProps {
  value: string;
  onChange: (v: string) => void;
  label: string;
  options: [value: string, name: string][];
}
export interface CheckProps {
  on: boolean;
  onChange: (on: boolean) => void;
  children: ReactNode;
}
export interface SlideProps {
  value: number;
  onChange: (v: number) => void;
  label: string;
  says: string;
  min: number;
  max: number;
  step: number;
}
export interface Kit {
  Button: ComponentType<ButtonProps>;
  Seg: ComponentType<SegProps>;
  Num: ComponentType<NumProps>;
  Words: ComponentType<WordsProps>;
  Pick: ComponentType<PickProps>;
  Check: ComponentType<CheckProps>;
  Slide: ComponentType<SlideProps>;
  Notice: ComponentType<{ children: ReactNode }>;
  Verdict: ComponentType<{ of: 'works' | 'unproven' | 'loses'; children: ReactNode }>;
  /** Everything around the page: the top bar, the menus and the messages that pop up. */
  Frame: ComponentType<{ children: ReactNode }>;
  /** Every stock in one picture. */
  Picture: ComponentType<{ rows: Row[]; sector?: string | null }>;
  /** One trade from stop to target. */
  TradeLine: ComponentType<{ s: Signal }>;
  Market: ComponentType;
}

export const KitContext: Context<Kit> = createContext<Kit>(null!);
const useKit = () => useContext(KitContext);

export const Button = (p: ButtonProps) => {
  const K = useKit();
  return <K.Button {...p} />;
};
export const Seg = (p: SegProps) => {
  const K = useKit();
  return <K.Seg {...p} />;
};
/** One option inside Seg. Seg reads what is written here and draws it. */
export const Choice = (p: ChoiceProps) => (
  <button aria-pressed={p.on} onClick={p.onPick} title={p.title}>
    {p.children}
  </button>
);
export const Num = (p: NumProps) => {
  const K = useKit();
  return <K.Num {...p} />;
};
export const Words = (p: WordsProps) => {
  const K = useKit();
  return <K.Words {...p} />;
};
export const Pick = (p: PickProps) => {
  const K = useKit();
  return <K.Pick {...p} />;
};
export const Check = (p: CheckProps) => {
  const K = useKit();
  return <K.Check {...p} />;
};
export const Slide = (p: SlideProps) => {
  const K = useKit();
  return <K.Slide {...p} />;
};
export const Notice = (p: { children: ReactNode }) => {
  const K = useKit();
  return <K.Notice {...p} />;
};
export const Verdict = (p: { of: 'works' | 'unproven' | 'loses'; children: ReactNode }) => {
  const K = useKit();
  return <K.Verdict {...p} />;
};
export const Frame = (p: { children: ReactNode }) => {
  const K = useKit();
  return <K.Frame {...p} />;
};
export const Picture = (p: { rows: Row[]; sector?: string | null }) => {
  const K = useKit();
  return <K.Picture {...p} />;
};
export const TradeLine = (p: { s: Signal }) => {
  const K = useKit();
  return <K.TradeLine {...p} />;
};
export const MarketScreen = () => {
  const K = useKit();
  return <K.Market />;
};

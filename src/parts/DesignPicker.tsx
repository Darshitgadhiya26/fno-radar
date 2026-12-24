import { Design, cx, useApi } from '../api';
import { Choice, Seg } from '../design/kit';
import './DesignPicker.css';

interface Look {
  id: Design;
  name: string;
  says: string;
  /** page, block, line, text, rising, falling, highlight */
  dark: string[];
  light: string[];
}
const LOOKS: Look[] = [
  {
    id: 'pro',
    name: 'UI UX Pro Max',
    says: 'Navy and amber, soft cards, menu on the side.',
    dark: ['#0a1120', '#121b2e', '#24334f', '#eef3fc', '#45d6a0', '#ff7b8e', '#ffc24b'],
    light: ['#e9eef4', '#ffffff', '#d3dce8', '#12264a', '#08775a', '#bf2a45', '#ffc24b'],
  },
  {
    id: 'astryx',
    name: 'Astryx',
    says: 'White and concrete, sharp corners, tabs on top.',
    dark: ['#1a1a19', '#2c2c2a', '#45453f', '#f5f5f1', '#4fd3a0', '#ff8496', '#ffe600'],
    light: ['#ffffff', '#dededa', '#d0d0cb', '#000000', '#00694a', '#bf1f3d', '#ffe600'],
  },
];

/** A small drawing of the market page in that design. */
function Preview({ look, theme }: { look: Look; theme: 'dark' | 'light' }) {
  const [page, block, line, ink, up, dn, mark] = look[theme];
  const dots = [-46, -38, -31, -25, -20, -14, -9, -4, 3, 8, 14, 21, 30, 41];
  const bars = [1, 2, 4, 5, 7, 6, 3, 5, 4, 3, 1, 1];
  return (
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <rect width="160" height="100" fill={page} />
      {look.id === 'pro' ? (
        <>
          <rect width="26" height="100" fill={theme === 'dark' ? '#0d1627' : '#12264a'} />
          {[14, 24, 34, 44].map((y, i) => (
            <rect key={y} x="5" y={y} width="16" height="4" rx="2" fill={i ? '#a9b8d3' : mark} opacity={i ? 0.5 : 1} />
          ))}
          <rect x="33" y="8" width="120" height="22" rx="4" fill={block} stroke={line} />
          <rect x="39" y="14" width="54" height="5" rx="2" fill={ink} />
          <rect x="33" y="36" width="120" height="56" rx="4" fill={block} stroke={line} />
          {dots.map((x, i) => (
            <circle key={x} cx={93 + x} cy={64 + ((i * 7) % 17) - 8} r={3 + (i % 3)} fill={x < 0 ? dn : up} />
          ))}
        </>
      ) : (
        <>
          {[8, 34, 56, 78].map((x, i) => (
            <rect key={x} x={x} y="7" width={i ? 14 : 20} height="4" fill={ink} opacity={i > 1 ? 0.4 : 1} />
          ))}
          <rect y="18" width="160" height="82" fill={block} />
          <rect x="8" y="25" width="74" height="7" fill={ink} />
          {bars.flatMap((n, i) =>
            Array.from({ length: n }, (_, j) => (
              <rect key={i + '-' + j} x={9 + i * 12} y={86 - j * 6.5} width="11" height="5.5" fill={i < 7 ? dn : up} />
            )),
          )}
          <rect x="70" y="38" width="3" height="54" fill={mark} stroke="#000" strokeWidth="0.6" />
          <rect x="8" y="92" width="145" height="1" fill={ink} />
        </>
      )}
    </svg>
  );
}

/** Lets a person choose between the two designs. The choice is used at once and remembered in this browser. */
export function DesignPicker() {
  const api = useApi();
  return (
    <section className="panel part c-designs">
      <h3>Design</h3>
      <p className="soft">Both designs show the same prices and have the same features. Your choice is remembered in this browser.</p>
      <div className="looks" role="radiogroup" aria-label="Design">
        {LOOKS.map((x) => (
          <button
            key={x.id}
            role="radio"
            aria-checked={api.design === x.id}
            className={cx('look', api.design === x.id && 'on')}
            onClick={() => api.look({ design: x.id })}
          >
            <Preview look={x} theme={api.theme} />
            <span className="name">
              <b>{x.name}</b>
              {api.design === x.id && <span>In use</span>}
            </span>
            <span className="soft sm">{x.says}</span>
          </button>
        ))}
      </div>
      <div className="mode">
        <span>Colours</span>
        <Seg label="Colours">
          <Choice on={api.theme === 'dark'} onPick={() => api.look({ theme: 'dark' })}>
            Dark
          </Choice>
          <Choice on={api.theme === 'light'} onPick={() => api.look({ theme: 'light' })}>
            Light
          </Choice>
        </Seg>
      </div>
    </section>
  );
}

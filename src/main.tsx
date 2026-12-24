import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Design, start, useApi } from './api';
import { Kit, KitContext } from './design/kit';
import { pro } from './design/pro';
import './styles.css';

/** Hands every screen the building blocks of the chosen design. */
function Root() {
  const api = useApi();
  const [shown, setShown] = useState<{ design: Design; kit: Kit } | null>(api.design === 'pro' ? { design: 'pro', kit: pro } : null);
  useEffect(() => {
    let on = true;
    const show = (design: Design, kit: Kit) => {
      if (!on) return;
      document.documentElement.dataset.design = design;
      setShown({ design, kit });
    };
    if (api.design === 'pro') show('pro', pro);
    // Astryx is a big library, so it is only downloaded when someone picks it
    else
      import('./design/astryx').then(
        (m) => show('astryx', m.astryx),
        () => {
          api.look({ design: 'pro' });
          api.message('Astryx did not load', 'Check your internet, reload the page, then pick it again in Settings.');
        },
      );
    return () => {
      on = false;
    };
  }, [api.design]);
  if (!shown) return null;
  return (
    <KitContext.Provider value={shown.kit}>
      <App key={shown.design} />
    </KitContext.Provider>
  );
}

start();
createRoot(document.getElementById('root')!).render(<Root />);

import { useEffect, useLayoutEffect, useState } from 'react';
import { startUrlSync } from '../state/url';
import { hostTheme, useApp } from '../state/store';
import { catalogEntry } from '../stations/catalog';
import { AnthroPanel } from '../ui/AnthroPanel';
import { Console } from '../ui/Console';
import { InfoDialog } from '../ui/InfoDialog';
import { LogBar } from '../ui/LogBar';
import { LogDialog } from '../ui/LogDialog';
import { Header } from './Header';
import { HubView } from './HubView';
import { StationView } from './StationView';

export function App() {
  const route = useApp((s) => s.route);
  const theme = useApp((s) => s.theme);
  const themeLocked = useApp((s) => s.themeLocked);
  // Las dos vistas se quedan montadas: al ir y volver entre el gimnasio y una estación no se destruye
  // ni se recrea su contexto WebGL (eso bloqueaba la página) y la oculta queda en pausa.
  const [stationId, setStationId] = useState<string | null>(route.name === 'station' ? route.id : null);
  if (route.name === 'station' && route.id !== stationId) setStationId(route.id);

  useEffect(() => startUrlSync(), []);
  // Antes del pintado: sin fotograma con el tema anterior.
  useLayoutEffect(() => {
    document.documentElement.dataset.skin = theme;
  }, [theme]);
  // Sin elección explícita, el tema sigue al sistema o al visor que aloja la página.
  useEffect(() => {
    if (themeLocked) return;
    const sync = () => useApp.setState({ theme: hostTheme() });
    sync();
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    mq.addEventListener('change', sync);
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      mq.removeEventListener('change', sync);
      mo.disconnect();
    };
  }, [themeLocked]);
  // Antes del pintado: en cuanto se ve la interfaz, el atajo ya responde.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (typing) return;
      if (e.key === ':' || e.key === '`' || e.key === 'º') {
        e.preventDefault();
        useApp.getState().set({ consoleOpen: true });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // Antes del pintado: en ventanas muy bajas (donde la página sí se desplaza), la vista nueva no
  // aparece un fotograma con el desplazamiento anterior.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0 });
    document.body.style.cursor = '';
  }, [route]);
  // Título de la pestaña del navegador según la vista.
  useEffect(() => {
    const entry = route.name === 'station' ? catalogEntry(route.id) : undefined;
    document.title = entry ? `${entry.name} · MyGym` : 'MyGym · Guion articular';
  }, [route]);

  return (
    <div className="app">
      <Header />
      <main className="main">
        <HubView active={route.name === 'hub'} />
        {stationId && <StationView id={stationId} active={route.name === 'station'} />}
      </main>
      <LogBar />
      <Console />
      <AnthroPanel />
      <InfoDialog />
      <LogDialog />
    </div>
  );
}

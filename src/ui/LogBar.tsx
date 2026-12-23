import { useEffect } from 'react';
import { preferredVariant } from '../logbook/exercises';
import { agoText, setText, suggestSet } from '../logbook/model';
import { useLogbook } from '../logbook/store';
import { clock, useRestLeft } from '../logbook/useRest';
import { settingsFor, useApp } from '../state/store';

/** Abre el formulario con la máquina que se está viendo (o el último ejercicio apuntado). */
export function openLog(): void {
  const app = useApp.getState();
  const log = useLogbook.getState();
  if (app.route.name === 'station') {
    log.show('apuntar', { exerciseId: app.route.id, variantId: settingsFor(app, app.route.id).variantId });
  } else {
    const last = [...log.book.sets].sort((a, b) => b.at - a.at)[0];
    log.show('apuntar', last ?? { exerciseId: log.exerciseId, variantId: log.variantId ?? preferredVariant(log.book, log.exerciseId) });
  }
}

/** Barra fija del móvil, al alcance del pulgar: apuntar la serie y abrir el cuaderno. */
export function LogBar() {
  const route = useApp((s) => s.route);
  const variantId = useApp((s) => (s.route.name === 'station' ? settingsFor(s, s.route.id).variantId : undefined));
  const book = useLogbook((s) => s.book);
  const left = useRestLeft();
  const done = left === 0;
  useEffect(() => {
    if (done) navigator.vibrate?.([200, 100, 200]);
  }, [done]);
  const now = Date.now();
  const last = route.name === 'station' ? suggestSet(book, route.id, variantId, now) : undefined;
  return (
    <div className="log-bar">
      <button type="button" className="log-save" onClick={openLog}>
        Apuntar serie
        {last && (
          <small className="mono">
            {setText(last)} · {agoText(last.at, now)}
          </small>
        )}
      </button>
      <button type="button" className={`ghost-btn${done ? ' is-done' : ''}`} onClick={() => useLogbook.getState().show('historial')}>
        Cuaderno
        {left !== null && <small className="mono">{done ? '¡Listo!' : clock(left)}</small>}
      </button>
    </div>
  );
}

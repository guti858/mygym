import { useMemo } from 'react';
import { balance, equipped, owns } from '../gym/shop';
import { FINISHES, FINISH_SLOTS, SLOT_LABEL, finishById, swatch, type FinishSlot } from '../gym/finishes';
import { useLogbook } from '../logbook/store';
import { useApp } from '../state/store';

/** Tienda de acabados: al tocar uno se ve puesto en el gimnasio; si no es tuyo, se puede comprar. */
export function GymPanel() {
  const book = useLogbook((s) => s.book);
  const { buyFinish, wearFinish } = useLogbook.getState();
  const theme = useApp((s) => s.theme);
  const trying = useApp((s) => s.gymPreview);
  const set = useApp((s) => s.set);
  const coins = useMemo(() => balance(book, Date.now()), [book]);
  const worn = equipped(book);
  const wanted = finishById(trying ?? undefined);
  const missing = wanted ? wanted.price - coins : 0;

  const choose = (slot: FinishSlot, id: string | null) => {
    // Pintura, suelo: la sala entera. Lo que va en las máquinas, de cerca.
    set({ gymFocus: slot === 'pared' || slot === 'suelo' ? null : 'press_banca' });
    if (id === null || owns(book, id)) {
      wearFinish(slot, id);
      set({ gymPreview: null });
    } else set({ gymPreview: id });
  };

  return (
    <section className="block gym" aria-labelledby="gym-title">
      <h2 className="block__title" id="gym-title">
        Mi gimnasio
        <button type="button" className="link-btn" onClick={() => set({ gymOpen: false, gymPreview: null, gymFocus: null })}>
          Listo
        </button>
      </h2>
      <p className="gym__coins">
        <strong>{coins}</strong> {coins === 1 ? 'moneda' : 'monedas'}
      </p>
      {FINISH_SLOTS.map((slot) => {
        const current = wanted?.slot === slot ? wanted.id : (worn[slot] ?? null);
        const options = [null, ...FINISHES.filter((f) => f.slot === slot)];
        return (
          <div key={slot} className="gym__slot" role="group" aria-label={SLOT_LABEL[slot]}>
            <h3>
              {SLOT_LABEL[slot]} <span className="muted">{finishById(current ?? undefined)?.name ?? 'De serie'}</span>
            </h3>
            <div className="gym__swatches">
              {options.map((f) => {
                const mine = !f || owns(book, f.id);
                const name = f?.name ?? 'De serie';
                return (
                  <button
                    key={f?.id ?? 'serie'}
                    type="button"
                    className={`gym-swatch${current === (f?.id ?? null) ? ' is-picked' : ''}`}
                    aria-pressed={current === (f?.id ?? null)}
                    aria-label={mine ? name : `${name}, ${f.price} monedas`}
                    title={name}
                    onClick={() => choose(slot, f?.id ?? null)}
                  >
                    <i style={{ background: swatch(theme, slot, f ?? undefined) }} />
                    <span>{mine ? (f ? 'Tuyo' : 'Serie') : f.price}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="gym__buy" role="status">
        {wanted ? (
          <>
            <span>
              <strong>
                {SLOT_LABEL[wanted.slot]}: {wanted.name}
              </strong>
              <br />
              <span className="muted">{missing > 0 ? `Te faltan ${missing} monedas` : 'Así quedaría'}</span>
            </span>
            <button
              type="button"
              className="log-save"
              disabled={missing > 0}
              onClick={() => {
                if (buyFinish(wanted.id)) set({ gymPreview: null });
              }}
            >
              Comprar por {wanted.price}
            </button>
          </>
        ) : (
          <span className="muted">Toca un acabado para verlo puesto. Las monedas se ganan con los retos.</span>
        )}
      </div>
    </section>
  );
}

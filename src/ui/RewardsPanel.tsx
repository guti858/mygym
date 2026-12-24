import { useMemo } from 'react';
import { balance } from '../gym/shop';
import { rewards, STREAK_DAYS, XP, XP_DAY_MAX, type Challenge } from '../logbook/rewards';
import { useLogbook } from '../logbook/store';
import { useApp } from '../state/store';

const WEEK = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });
const MONTH = new Intl.DateTimeFormat('es', { month: 'long' });

function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <span className="rw-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <i style={{ width: `${(value / max) * 100}%` }} />
    </span>
  );
}

function Challenges({ title, items }: { title: string; items: Challenge[] }) {
  return (
    <section className="rw-list" aria-label={title}>
      <h3>{title}</h3>
      <ul>
        {items.map((c) => (
          <li key={c.id} className={c.complete ? 'is-complete' : ''}>
            <span className="rw-list__title">
              {c.complete && <span aria-hidden>✔ </span>}
              {c.title}
            </span>
            <span className="rw-list__coins">{c.complete ? `+${c.coins} ganadas` : `${c.coins} monedas`}</span>
            <Bar value={c.done} max={c.goal} label={c.title} />
            <span className="rw-list__n">
              {c.done} de {c.goal}
            </span>
            {c.hint && !c.complete && <p className="fine">{c.hint}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Retos, nivel y monedas: la capa de recompensas, que se puede ocultar. */
export function RewardsPanel() {
  const book = useLogbook((s) => s.book);
  const setRewards = useLogbook((s) => s.setRewards);
  const r = useMemo(() => rewards(book, Date.now()), [book]);
  const coins = useMemo(() => balance(book, Date.now()), [book]);
  return (
    <>
      <section className="rw-top" aria-label="Nivel y monedas">
        <div className="rw-level">
          <strong>Nivel {r.level}</strong>
          <span className="muted">
            {r.into} / {r.cost} XP
          </span>
          <Bar value={r.into} max={r.cost} label={`Experiencia del nivel ${r.level}`} />
        </div>
        <dl className="prog-stats rw-stats">
          <div>
            <dt>Monedas</dt>
            <dd>{coins}</dd>
          </div>
          <div>
            <dt>Racha</dt>
            <dd>
              {r.streak} {r.streak === 1 ? 'semana' : 'semanas'}
            </dd>
          </div>
        </dl>
        <button
          type="button"
          className="ghost-btn rw-gym"
          onClick={() => {
            useLogbook.getState().close();
            useApp.getState().go({ name: 'hub' });
            useApp.getState().set({ gymOpen: true, hubSelected: null, hubTour: null });
          }}
        >
          Personalizar mi gimnasio
        </button>
      </section>
      <Challenges title="Esta semana" items={r.week} />
      <Challenges title={`Este mes (${MONTH.format(Date.now())})`} items={r.month} />
      {r.earned.length > 0 && (
        <details className="prog-table">
          <summary>Retos completados ({r.earned.length})</summary>
          <table>
            <tbody>
              {r.earned.map((c) => (
                <tr key={c.id}>
                  <td>{c.kind === 'semana' ? `Semana del ${WEEK.format(c.start)}` : MONTH.format(c.start)}</td>
                  <td>{c.title}</td>
                  <td>+{c.coins}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      <details className="prog-table">
        <summary>Cómo se gana</summary>
        <ul className="rw-rules">
          <li>
            Cada día que entrenas da {XP.day} XP, más {XP.set} por serie apuntada. Repasar la técnica de una máquina da {XP.review}. El tope es de {XP_DAY_MAX} al día.
          </li>
          <li>Las monedas salen de los retos. Se gastan en acabados para tu gimnasio.</li>
          <li>La racha cuenta semanas seguidas con al menos {STREAK_DAYS} días de entrenamiento. Los días de descanso no la rompen; una semana con menos días, sí.</li>
          <li>El peso que levantas no da puntos.</li>
        </ul>
      </details>
      <p>
        <button type="button" className="link-btn" onClick={() => {
            setRewards(false);
            useApp.getState().set({ gymOpen: false, gymPreview: null, gymFocus: null });
          }}>
          Ocultar retos y recompensas
        </button>
      </p>
    </>
  );
}

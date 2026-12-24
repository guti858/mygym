import { useMemo, useState } from 'react';
import { MUSCLE_GROUP_LABEL, type MuscleId } from '../content/muscles';
import { exerciseInfo } from '../logbook/exercises';
import { agoText, formatKg, setText, type LoadUnit } from '../logbook/model';
import { MUSCLE_GROUPS, bestSet, loggedExercises, sessions, setsOf, weekSummary } from '../logbook/progress';
import { useLogbook } from '../logbook/store';
import { BodyMap, type BodyMapEntry } from './BodyMap';
import { ProgressChart, type ChartPoint } from './ProgressChart';

const DAY = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' });
const SHORT = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const UNIT_TEXT: Record<LoadUnit, string> = { total: 'kg', discos: 'kg en discos', pila: 'kg en la pila', mancuerna: 'kg por mancuerna', corporal: 'kg de lastre (− asistencia)' };

/** Semana: series por grupo muscular, sobre el mapa corporal y en barras. */
function Week() {
  const book = useLogbook((s) => s.book);
  const [offset, setOffset] = useState(0);
  const w = useMemo(() => weekSummary(book, Date.now(), offset), [book, offset]);
  const first = useMemo(() => Math.min(...book.sets.map((s) => s.at)), [book]);
  const active: Partial<Record<MuscleId, BodyMapEntry>> = {};
  for (const [m, c] of Object.entries(w.muscles) as [MuscleId, { main: number; support: number }][]) {
    active[m] = c.main > 0 ? { role: 'principal', level: c.main >= 10 ? 3 : c.main >= 5 ? 2 : 1 } : { role: 'sinergista', level: 1 };
  }
  const max = Math.max(1, ...MUSCLE_GROUPS.map((g) => w.groups[g].main + w.groups[g].support));
  const end = new Date(w.start);
  end.setDate(end.getDate() + 6);
  return (
    <section className="prog-week" aria-labelledby="prog-week">
      <header className="prog-head">
        <div>
          <h3 id="prog-week">{offset === 0 ? 'Esta semana' : offset === -1 ? 'Semana pasada' : `${SHORT.format(w.start)} – ${SHORT.format(end)}`}</h3>
          <p className="fine" role="status">
            {w.sets ? `${plural(w.sets, 'serie')} en ${plural(w.days, 'día')}` : 'Sin series apuntadas'}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={() => setOffset(offset - 1)} disabled={w.start <= first} aria-label="Semana anterior">
          ‹
        </button>
        <button type="button" className="icon-btn" onClick={() => setOffset(offset + 1)} disabled={offset === 0} aria-label="Semana siguiente">
          ›
        </button>
      </header>
      <BodyMap active={active} compact />
      <p className="legend">
        <span>
          <i className="sw sw--p" /> Motor principal (más intenso, más series)
        </span>
        <span>
          <i className="sw sw--s" /> De apoyo
        </span>
      </p>
      <ul className="prog-groups">
        {MUSCLE_GROUPS.map((g) => {
          const c = w.groups[g];
          return (
            <li key={g}>
              <span>{MUSCLE_GROUP_LABEL[g]}</span>
              <span className="prog-bar" aria-hidden>
                {c.main > 0 && <i className="prog-bar__main" style={{ width: `${(c.main / max) * 100}%` }} />}
                {c.support > 0 && <i className="prog-bar__support" style={{ width: `${(c.support / max) * 100}%` }} />}
              </span>
              <span className="prog-groups__n">
                {plural(c.main, 'serie')}
                {c.support > 0 && <small> + {c.support} de apoyo</small>}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="fine">
        Una serie puede contar en varios grupos.
        {w.unassigned > 0 && ` ${plural(w.unassigned, 'serie')} sin músculo indicado: edita el ejercicio propio para que ${w.unassigned === 1 ? 'cuente' : 'cuenten'}.`}
      </p>
    </section>
  );
}

type Measure = 'peso' | 'reps';
const RANGES: Array<[number, string]> = [
  [90, '3 meses'],
  [365, '1 año'],
  [Infinity, 'Todo'],
];

/** Evolución de un ejercicio: mejor serie y repeticiones de cada sesión. */
function Exercise() {
  const { book, exerciseId, variantId } = useLogbook();
  const options = useMemo(() => loggedExercises(book), [book]);
  const [measure, setMeasure] = useState<Measure>('peso');
  const [range, setRange] = useState(Infinity);
  const key = (e: { exerciseId: string; variantId?: string }) => `${e.exerciseId}|${e.variantId ?? ''}`;
  const current = options.find((e) => key(e) === key({ exerciseId, variantId })) ?? options[0]!;
  const info = exerciseInfo(book, current.exerciseId, current.variantId);
  const sets = setsOf(book, current.exerciseId, current.variantId);
  const all = sessions(sets);
  const now = Date.now();
  const long = now - all[0]!.at > 90 * 864e5;
  const visible = long ? all.filter((s) => now - s.at <= range * 864e5) : all;
  const best = bestSet(sets)!;
  const lastDay = all[all.length - 1]!;
  const points: ChartPoint[] = visible.map((s) => ({
    at: s.at,
    value: measure === 'peso' ? s.best.kg : s.reps,
    title: measure === 'peso' ? setText(s.best) : plural(s.reps, 'repetición', 'repeticiones'),
    detail: `${DAY.format(s.at)} · ${plural(s.sets, 'serie')}`,
  }));
  return (
    <section className="prog-exercise" aria-label="Evolución por ejercicio">
      <h3>Evolución</h3>
      <select
        className="select"
        aria-label="Ejercicio y modalidad"
        value={key(current)}
        onChange={(e) => {
          const next = options.find((o) => key(o) === e.target.value)!;
          useLogbook.getState().pick(next.exerciseId, next.variantId);
        }}
      >
        {options.map((o) => {
          const i = exerciseInfo(book, o.exerciseId, o.variantId);
          return (
            <option key={key(o)} value={key(o)}>
              {i.name}
              {i.variant ? ` · ${i.variant}` : ''}
            </option>
          );
        })}
      </select>
      <dl className="prog-stats">
        <div>
          <dt>Récord</dt>
          <dd>{setText(best)}</dd>
          <dd className="fine">{DAY.format(best.at)}</dd>
        </div>
        <div>
          <dt>Última sesión</dt>
          <dd>{setText(lastDay.best)}</dd>
          <dd className="fine">{agoText(lastDay.at, now)}</dd>
        </div>
        <div>
          <dt>Sesiones</dt>
          <dd>{all.length}</dd>
          <dd className="fine">{plural(sets.length, 'serie')}</dd>
        </div>
      </dl>
      {all.length > 1 && (
        <>
          <div className="prog-filters">
            <div className="chip-list" role="group" aria-label="Medida">
              {(
                [
                  ['peso', 'Mejor serie'],
                  ['reps', 'Repeticiones totales'],
                ] as const
              ).map(([id, text]) => (
                <button key={id} type="button" className={`chip${measure === id ? ' is-picked' : ''}`} aria-pressed={measure === id} onClick={() => setMeasure(id)}>
                  {text}
                </button>
              ))}
            </div>
            {long && (
              <div className="chip-list" role="group" aria-label="Periodo">
                {RANGES.map(([d, text]) => (
                  <button key={text} type="button" className={`chip${range === d ? ' is-picked' : ''}`} aria-pressed={range === d} onClick={() => setRange(d)}>
                    {text}
                  </button>
                ))}
              </div>
            )}
          </div>
          {points.length > 0 ? (
            <figure className="prog-figure">
              <figcaption className="fine">{measure === 'peso' ? `Peso de la mejor serie de cada sesión, ${UNIT_TEXT[info.unit]}` : 'Repeticiones sumadas de cada sesión'}</figcaption>
              <ProgressChart points={points} label={measure === 'peso' ? 'Mejor serie' : 'Repeticiones totales'} format={formatKg} />
            </figure>
          ) : (
            <p className="log-empty">Sin sesiones en este periodo.</p>
          )}
          <details className="prog-table">
            <summary>Ver los datos</summary>
            <table>
              <thead>
                <tr>
                  <th scope="col">Día</th>
                  <th scope="col">Mejor serie</th>
                  <th scope="col">Series</th>
                  <th scope="col">Reps</th>
                </tr>
              </thead>
              <tbody>
                {[...visible].reverse().map((s) => (
                  <tr key={s.day}>
                    <td>{DAY.format(s.at)}</td>
                    <td>{setText(s.best)}</td>
                    <td>{s.sets}</td>
                    <td>{s.reps}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
      {all.length === 1 && <p className="fine">Con una segunda sesión verás aquí la gráfica.</p>}
    </section>
  );
}

export function ProgressPanel() {
  const empty = useLogbook((s) => s.book.sets.length === 0);
  if (empty) return <p className="log-empty">Apunta tu primera serie y aquí verás los músculos que trabajas cada semana y tu evolución.</p>;
  return (
    <>
      <Week />
      <Exercise />
    </>
  );
}

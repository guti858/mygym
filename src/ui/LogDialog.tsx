import { useEffect, useMemo, useRef, useState } from 'react';
import { MUSCLES, MUSCLE_IDS, type MuscleId } from '../content/muscles';
import { bodyMass, exerciseInfo, firstKg, preferredVariant } from '../logbook/exercises';
import { MAX_KG, MAX_REPS, agoText, barKg, byDay, cleanKg, cleanReps, dayKey, formatKg, lastSession, loadText, parseNumber, setText, setsToday, stepFor, suggestSet, type SetEntry } from '../logbook/model';
import { exportText, useLogbook, type LogTab } from '../logbook/store';
import { clock, useRestLeft } from '../logbook/useRest';
import { beats, bestSet, setsOf } from '../logbook/progress';
import { gained, rewards } from '../logbook/rewards';
import { applyUpdate, useUpdate } from '../pwa';
import { CATALOG } from '../stations/catalog';
import { getModule } from '../stations/modules';
import { ProgressPanel } from './ProgressPanel';
import { RewardsPanel } from './RewardsPanel';

const MUSCLE_OPTIONS = [...MUSCLE_IDS].sort((a, b) => MUSCLES[a].name.localeCompare(MUSCLES[b].name, 'es'));
const NEW = 'nuevo';

/** Valor con botones − y +, también escribible. `text` puede ser un número a medio escribir. */
function Stepper({ label, unit, text, step, onText, onStep, toggleSign, invalid }: { label: string; unit: string; text: string; step: number; onText: (t: string) => void; onStep: (d: number) => void; toggleSign?: () => void; invalid: boolean }) {
  return (
    <div className="log-step">
      <span className="log-step__label" aria-hidden>
        {label} <small>{unit}</small>
      </span>
      <div className="log-step__row">
        <button type="button" onClick={() => onStep(-step)} aria-label={`Menos ${label.toLowerCase()}`}>
          −
        </button>
        <input
          className="mono"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          aria-label={`${label} (${unit})`}
          aria-invalid={invalid}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onText(e.target.value)}
        />
        <button type="button" onClick={() => onStep(step)} aria-label={`Más ${label.toLowerCase()}`}>
          +
        </button>
      </div>
      {/* Los teclados numéricos del móvil no tienen signo menos. */}
      {toggleSign && (
        <button type="button" className="link-btn" onClick={toggleSign}>
          Cambiar lastre / asistencia
        </button>
      )}
    </div>
  );
}

function SetForm({ editing }: { editing: SetEntry | undefined }) {
  const log = useLogbook();
  const { exerciseId, variantId, book } = log;
  const info = exerciseInfo(book, exerciseId, variantId);
  const unit = editing?.unit ?? info.unit;
  const [start] = useState(() => editing ?? suggestSet(book, exerciseId, variantId, Date.now()));
  const [kg, setKg] = useState(() => formatKg(start?.kg ?? firstKg(exerciseId)));
  const [reps, setReps] = useState(() => String(start?.reps ?? 10));
  // Tras apuntar, el botón descansa un momento: un doble toque no duplica la serie.
  const [saved, setSaved] = useState(false);
  /** Serie superada, si la última apuntada es un récord. */
  const [record, setRecord] = useState<{ now: string; before: string } | null>(null);
  /** Retos completados y nivel alcanzado con la última serie. */
  const [won, setWon] = useState<ReturnType<typeof gained> | null>(null);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 1000);
    return () => clearTimeout(t);
  }, [saved]);

  const kgN = parseNumber(kg);
  const repsN = parseNumber(reps);
  const kgOk = kgN !== null && kgN <= MAX_KG && (unit === 'corporal' || kgN >= 0);
  const repsOk = repsN !== null && Number.isInteger(repsN) && repsN >= 1 && repsN <= MAX_REPS;
  const bar = unit === 'total' ? barKg(info.spec) : 0;
  const step = stepFor(info.spec);

  const save = () => {
    if (!kgOk || !repsOk || saved) return;
    const values = { kg: cleanKg(kgN, unit), reps: cleanReps(repsN) };
    if (editing) return log.editSet(editing.id, values);
    const before = bestSet(setsOf(book, exerciseId, variantId));
    setRecord(before && beats(values, before) ? { now: setText({ ...values, unit }), before: setText(before) } : null);
    const had = rewards(book, Date.now());
    log.addSet({ exerciseId, ...(variantId ? { variantId } : {}), ...values, unit, ...(unit === 'corporal' ? { bodyKg: bodyMass() } : {}) });
    setWon(gained(had, rewards(useLogbook.getState().book, Date.now())));
    setSaved(true);
  };

  return (
    <form
      className="log-form"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="log-form__steps">
        <Stepper
          label="Peso"
          unit={unit === 'corporal' ? 'kg de lastre' : unit === 'discos' ? 'kg en discos' : unit === 'mancuerna' ? 'kg por mancuerna' : unit === 'pila' ? 'kg en la pila' : bar ? 'kg con la barra' : 'kg'}
          text={kg}
          step={step}
          invalid={!kgOk}
          onText={setKg}
          onStep={(d) => setKg(formatKg(cleanKg((kgN ?? 0) + d, unit)))}
          toggleSign={unit === 'corporal' ? () => setKg(formatKg(cleanKg(-(kgN ?? 0), unit))) : undefined}
        />
        <Stepper label="Repeticiones" unit="reps" text={reps} step={1} invalid={!repsOk} onText={setReps} onStep={(d) => setReps(String(cleanReps((repsN ?? 0) + d)))} />
      </div>
      <p className="fine log-form__note">
        {!kgOk || !repsOk
          ? 'Revisa los números: peso en kilos y repeticiones enteras.'
          : bar > 0 && kgN >= bar
            ? `Barra de ${bar} kg + ${formatKg((kgN - bar) / 2)} kg por lado`
            : unit === 'corporal'
              ? loadText(kgN, unit)
              : ' '}
      </p>
      {editing ? (
        <div className="log-form__edit">
          <button type="submit" className="log-save" disabled={!kgOk || !repsOk}>
            Guardar cambios
          </button>
          <button type="button" className="ghost-btn" onClick={() => log.removeSet(editing.id)}>
            Borrar serie
          </button>
          <button type="button" className="ghost-btn" onClick={() => useLogbook.setState({ editing: null })}>
            Cancelar
          </button>
        </div>
      ) : (
        <button type="submit" className="log-save" disabled={!kgOk || !repsOk} aria-disabled={saved}>
          {saved ? '✔ Apuntada' : 'Apuntar serie'}
        </button>
      )}
      {won && !editing && log.showRewards && (won.challenges.length > 0 || won.level !== null) && (
        <p className="log-record" role="status">
          {won.challenges.map((c) => (
            <span key={c.id} className="log-won">
              <strong>Reto completado: {c.title}</strong> · +{c.coins} monedas
            </span>
          ))}
          {won.level !== null && (
            <span className="log-won">
              <strong>Subes al nivel {won.level}</strong>
            </span>
          )}
        </p>
      )}
      {record && !editing && (
        <p className="log-record" role="status">
          <strong>Nuevo récord: {record.now}</strong> · antes, {record.before}
        </p>
      )}
    </form>
  );
}

function ExerciseForm({ id, onDone }: { id: string | null; onDone: () => void }) {
  const log = useLogbook();
  const current = log.book.exercises.find((e) => e.id === id);
  const [name, setName] = useState(current?.name ?? '');
  const [muscle, setMuscle] = useState<MuscleId | ''>(current?.muscle ?? '');
  const used = log.book.sets.some((s) => s.exerciseId === id);
  return (
    <form
      className="log-exercise"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        log.pick(log.saveExercise({ name: name.trim(), muscle: muscle || null }, current?.id));
        onDone();
      }}
    >
      <label>
        Nombre
        <input className="select" value={name} maxLength={60} placeholder="Sentadilla con barra" onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <label>
        Músculo principal
        <select className="select" value={muscle} onChange={(e) => setMuscle(e.target.value as MuscleId | '')}>
          <option value="">Sin indicar</option>
          {MUSCLE_OPTIONS.map((m) => (
            <option key={m} value={m}>
              {MUSCLES[m].name}
            </option>
          ))}
        </select>
      </label>
      <div className="log-form__edit">
        <button type="submit" className="log-save" disabled={!name.trim()}>
          {current ? 'Guardar' : 'Crear ejercicio'}
        </button>
        {current && !used && (
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              log.removeExercise(current.id);
              log.pick(CATALOG[0]!.id, preferredVariant(log.book, CATALOG[0]!.id));
              onDone();
            }}
          >
            Borrar ejercicio
          </button>
        )}
        <button type="button" className="ghost-btn" onClick={onDone}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function Rest() {
  const left = useRestLeft();
  const { restSec, setRest, stopRest } = useLogbook();
  return (
    <div className={`log-rest${left === 0 ? ' is-done' : ''}`}>
      <span className="log-rest__label" role="status">
        {left === 0 ? 'Descanso terminado' : 'Descanso'}
      </span>
      <strong className="mono">{clock(left || restSec)}</strong>
      <button type="button" className="icon-btn" onClick={() => setRest(restSec - 15)} aria-label="15 segundos menos de descanso">
        −15
      </button>
      <button type="button" className="icon-btn" onClick={() => setRest(restSec + 15)} aria-label="15 segundos más de descanso">
        +15
      </button>
      {left !== null && left > 0 && (
        <button type="button" className="link-btn" onClick={stopRest}>
          Saltar
        </button>
      )}
    </div>
  );
}

function SetChips({ sets, onEdit, editing }: { sets: SetEntry[]; onEdit: (s: SetEntry) => void; editing?: string | null }) {
  return (
    <div className="chip-list">
      {sets.map((s) => (
        <button key={s.id} type="button" className={`chip log-set mono${editing === s.id ? ' is-on is-ok' : ''}`} onClick={() => onEdit(s)} aria-label={`${loadText(s.kg, s.unit)}, ${s.reps} repeticiones. Corregir`}>
          {setText(s)}
        </button>
      ))}
    </div>
  );
}

function LogPanel() {
  const log = useLogbook();
  const { book, exerciseId, variantId } = log;
  const [form, setForm] = useState<string | null>(null);
  const now = Date.now();
  const mod = getModule(exerciseId);
  const editing = book.sets.find((s) => s.id === log.editing);
  const last = lastSession(book, exerciseId, variantId, now);
  const today = setsToday(book, exerciseId, variantId, now);
  if (form) return <ExerciseForm id={form === NEW ? null : form} onDone={() => setForm(null)} />;
  return (
    <>
      <div className="log-pick">
        <select
          className="select"
          aria-label="Ejercicio"
          value={exerciseId}
          onChange={(e) => (e.target.value === NEW ? setForm(NEW) : log.pick(e.target.value, preferredVariant(book, e.target.value)))}
        >
          <optgroup label="Estaciones">
            {CATALOG.map((c) => (
              <option key={c.id} value={c.id}>
                {c.short}
              </option>
            ))}
          </optgroup>
          <optgroup label="Mis ejercicios">
            {book.exercises.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
            <option value={NEW}>+ Ejercicio propio…</option>
          </optgroup>
        </select>
        {mod ? (
          <select className="select" aria-label="Modalidad" value={variantId} onChange={(e) => log.pick(exerciseId, e.target.value)}>
            {mod.content.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        ) : (
          <button type="button" className="link-btn" onClick={() => setForm(exerciseId)}>
            Editar ejercicio
          </button>
        )}
      </div>
      {editing ? (
        <p className="log-last">
          Corrigiendo la serie de <strong>{agoText(editing.at, now)}</strong>
        </p>
      ) : (
        <p className="log-last">
          {last.length > 0 ? (
            <>
              Última vez, {agoText(last[0]!.at, now)}: <strong className="mono">{last.map(setText).join(' · ')}</strong>
            </>
          ) : (
            'Aún no has apuntado este ejercicio.'
          )}
        </p>
      )}
      <SetForm key={`${exerciseId}|${variantId}|${log.editing}`} editing={editing} />
      <Rest />
      <h3 className="sec__head">Hoy</h3>
      {today.length > 0 ? <SetChips sets={today} editing={log.editing} onEdit={(s) => useLogbook.setState({ editing: s.id })} /> : <p className="fine">Ninguna serie todavía.</p>}
      {today.length > 0 && <p className="fine">Toca una serie para corregirla o borrarla.</p>}
    </>
  );
}

const DAY_FORMAT = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const PAGE = 20;

async function exportFile(): Promise<void> {
  const file = new File([exportText()], `mygym-cuaderno-${dayKey(Date.now())}.json`, { type: 'application/json' });
  // En el móvil, la hoja de compartir permite elegir dónde guardarlo.
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function HistoryPanel() {
  const log = useLogbook();
  const { book } = log;
  const days = useMemo(() => byDay(book), [book]);
  const [shown, setShown] = useState(PAGE);
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const importFile = async (file: File) => {
    const r = log.importText(await file.text());
    if (!r) return setMessage('Ese archivo no es una copia del cuaderno. No se ha cambiado nada.');
    setMessage(`${r.added === 1 ? '1 serie añadida' : `${r.added} series añadidas`}.${r.dropped ? ` ${r.dropped} entradas ilegibles se han dejado fuera.` : ''}`);
  };
  return (
    <>
      {days.length === 0 && <p className="log-empty">Todavía no hay series. Apunta la primera y aquí verás cada entrenamiento.</p>}
      {days.slice(0, shown).map((d) => (
        <section key={d.day} className="log-day">
          <h3>
            {DAY_FORMAT.format(d.at)} <small>{agoText(d.at, Date.now())}</small>
          </h3>
          {d.exercises.map((e) => {
            const info = exerciseInfo(book, e.exerciseId, e.variantId);
            return (
              <div key={`${e.exerciseId}|${e.variantId}`} className="log-day__exercise">
                <p>
                  <strong>{info.name}</strong>
                  {info.variant && <span className="muted"> · {info.variant}</span>}
                </p>
                <SetChips
                  sets={e.sets}
                  onEdit={(s) => {
                    log.show('apuntar', { exerciseId: s.exerciseId, variantId: s.variantId });
                    useLogbook.setState({ editing: s.id });
                  }}
                />
              </div>
            );
          })}
        </section>
      ))}
      {days.length > shown && (
        <button type="button" className="ghost-btn" onClick={() => setShown(shown + PAGE)}>
          Ver días anteriores
        </button>
      )}
      <section className="log-backup">
        <h3 className="sec__head">Copia de seguridad</h3>
        <p className="fine">El cuaderno se guarda solo en este dispositivo y navegador. Exporta una copia de vez en cuando: si borras los datos del navegador, se pierde.</p>
        <div className="presets">
          <button type="button" className="ghost-btn" onClick={() => void exportFile()} disabled={book.sets.length === 0 && book.exercises.length === 0}>
            Exportar
          </button>
          <button type="button" className="ghost-btn" onClick={() => fileRef.current?.click()}>
            Importar
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="Archivo del cuaderno"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importFile(f);
            }}
          />
        </div>
        <p className="fine" role="status">
          {message}
        </p>
      </section>
      {!log.showRewards && (
        <p>
          <button type="button" className="link-btn" onClick={() => log.setRewards(true)}>
            Mostrar retos y recompensas
          </button>
        </p>
      )}
    </>
  );
}

const TABS: Array<[LogTab, string]> = [
  ['apuntar', 'Apuntar'],
  ['historial', 'Historial'],
  ['progreso', 'Progreso'],
  ['retos', 'Retos'],
];

/** Cuaderno de entrenamiento: apuntar series y ver el historial. En móvil sube desde abajo. */
export function LogDialog() {
  const open = useLogbook((s) => s.open);
  const removed = useLogbook((s) => s.removed);
  const unsaved = useLogbook((s) => s.unsaved);
  const showRewards = useLogbook((s) => s.showRewards);
  const { show, close, undoRemove } = useLogbook.getState();
  const waiting = useUpdate((s) => s.waiting);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="dialog log-dialog" onClose={close} onClick={(e) => e.target === ref.current && close()} aria-labelledby="log-title">
      {open && (
        <div className="dialog__body">
          <header className="dialog__head">
            <h2 id="log-title">Cuaderno</h2>
            <button type="button" className="icon-btn" aria-label="Cerrar" onClick={close}>
              ✕
            </button>
          </header>
          <div className="tabs log-tabs" role="group" aria-label="Sección del cuaderno">
            {TABS.filter(([id]) => id !== 'retos' || showRewards).map(([id, label]) => (
              <button key={id} type="button" className={open === id ? 'is-on' : ''} aria-pressed={open === id} onClick={() => show(id)}>
                {label}
              </button>
            ))}
          </div>
          {unsaved && (
            <p className="log-warning" role="alert">
              El navegador no deja guardar en este dispositivo. Exporta el cuaderno desde Historial antes de cerrar.
            </p>
          )}
          {open === 'apuntar' ? <LogPanel /> : open === 'historial' ? <HistoryPanel /> : open === 'progreso' ? <ProgressPanel /> : <RewardsPanel />}
          {removed && (
            <p className="log-undo" role="status">
              Serie borrada ({setText(removed)}).{' '}
              <button type="button" className="link-btn" onClick={undoRemove}>
                Deshacer
              </button>
            </p>
          )}
          {waiting && (
            <p className="fine">
              Hay una versión nueva de MyGym.{' '}
              <button type="button" className="link-btn" onClick={applyUpdate}>
                Actualizar
              </button>
            </p>
          )}
        </div>
      )}
    </dialog>
  );
}

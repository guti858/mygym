import { create } from 'zustand';
import { buy } from '../gym/shop';
import { dayKey, emptyLogbook, exportLogbook, mergeLogbooks, readLogbook, type CustomExercise, type Logbook, type SetEntry } from './model';

export const LOGBOOK_KEY = 'mygym:cuaderno';
const REWARDS_KEY = 'mygym:recompensas';
const REST_KEY = 'mygym:descanso';
export const REST_DEFAULT_SEC = 90;

export type LogTab = 'apuntar' | 'historial' | 'progreso' | 'retos';

export interface LogbookState {
  book: Logbook;
  /** El navegador no ha podido guardar (sin espacio, modo privado…): lo último solo está en memoria. */
  unsaved: boolean;
  /** Diálogo abierto y en qué pestaña. */
  open: LogTab | null;
  /** Ejercicio elegido en el formulario. */
  exerciseId: string;
  variantId?: string;
  /** Serie que se está corrigiendo. */
  editing: string | null;
  /** Última serie borrada (para deshacer). */
  removed: SetEntry | null;
  /** Descanso en curso: cuándo acaba (ms) y duración elegida (s). */
  restEndsAt: number | null;
  restSec: number;
  /** Retos y recompensas a la vista (se pueden ocultar; se siguen calculando igual). */
  showRewards: boolean;

  show(tab: LogTab, exercise?: { exerciseId: string; variantId?: string }): void;
  close(): void;
  pick(exerciseId: string, variantId?: string): void;
  addSet(set: Omit<SetEntry, 'id' | 'at'>, at?: number): void;
  editSet(id: string, patch: Pick<SetEntry, 'kg' | 'reps'>): void;
  removeSet(id: string): void;
  undoRemove(): void;
  saveExercise(data: Omit<CustomExercise, 'id'>, id?: string): string;
  removeExercise(id: string): void;
  importText(raw: string): { added: number; dropped: number } | null;
  addReview(stationId: string): void;
  /** Compra un acabado y lo pone; false si no se puede. */
  buyFinish(id: string): boolean;
  /** Pone un acabado comprado (null: el de serie). */
  wearFinish(slot: string, id: string | null): void;
  setRewards(show: boolean): void;
  setRest(sec: number): void;
  stopRest(): void;
}

const newId = (): string => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Lee el cuaderno guardado. Si algo no se entiende (dañado o de una versión posterior), el original se
 * aparta con otra clave antes de seguir: nunca se pisa un historial que no se ha podido leer.
 */
export function loadLogbook(store: Pick<Storage, 'getItem' | 'setItem'> | null): Logbook {
  const raw = store?.getItem(LOGBOOK_KEY);
  if (!store || !raw) return emptyLogbook();
  const read = readLogbook(raw);
  if (!read || read.dropped > 0) {
    try {
      // Misma clave para el mismo contenido: recargar la página no acumula copias.
      let hash = 0;
      for (let i = 0; i < raw.length; i++) hash = (hash * 31 + raw.charCodeAt(i)) | 0;
      store.setItem(`${LOGBOOK_KEY}:ilegible-${hash >>> 0}`, raw);
    } catch {
      /* sin espacio para la copia */
    }
  }
  return read?.book ?? emptyLogbook();
}

function loadRest(): Pick<LogbookState, 'restEndsAt' | 'restSec'> {
  try {
    const o = JSON.parse(storage()?.getItem(REST_KEY) ?? '{}') as { endsAt?: unknown; sec?: unknown };
    return {
      restEndsAt: typeof o.endsAt === 'number' && o.endsAt > Date.now() ? o.endsAt : null,
      restSec: typeof o.sec === 'number' && o.sec >= 15 && o.sec <= 600 ? o.sec : REST_DEFAULT_SEC,
    };
  } catch {
    return { restEndsAt: null, restSec: REST_DEFAULT_SEC };
  }
}

function loadShowRewards(): boolean {
  try {
    return storage()?.getItem(REWARDS_KEY) !== 'ocultas';
  } catch {
    return true;
  }
}

export const useLogbook = create<LogbookState>((set, get) => {
  /** Cambia el cuaderno y lo guarda en el momento (sin esperar a cerrar nada). */
  const write = (change: (book: Logbook) => Logbook, extra: Partial<LogbookState> = {}) => {
    const store = storage();
    // Otra pestaña puede haber apuntado algo: se parte siempre de lo guardado.
    const saved = get().unsaved ? null : store?.getItem(LOGBOOK_KEY);
    const book = change((saved && readLogbook(saved)?.book) || get().book);
    let unsaved = false;
    try {
      if (!store) throw new Error('sin almacenamiento');
      store.setItem(LOGBOOK_KEY, JSON.stringify(book));
    } catch {
      unsaved = true;
    }
    set({ book, unsaved, ...extra });
  };
  const saveRest = (endsAt: number | null, sec: number) => {
    set({ restEndsAt: endsAt, restSec: sec });
    try {
      storage()?.setItem(REST_KEY, JSON.stringify({ endsAt, sec }));
    } catch {
      /* el descanso sigue en memoria */
    }
  };
  return {
    book: loadLogbook(storage()),
    unsaved: false,
    open: null,
    exerciseId: 'press_banca',
    variantId: undefined,
    editing: null,
    removed: null,
    ...loadRest(),
    showRewards: loadShowRewards(),

    show(tab, exercise) {
      set({ open: tab, editing: null, removed: null, ...(exercise ? { exerciseId: exercise.exerciseId, variantId: exercise.variantId } : {}) });
    },
    close: () => set({ open: null, editing: null, removed: null }),
    pick: (exerciseId, variantId) => set({ exerciseId, variantId, editing: null }),
    addSet(data, at = Date.now()) {
      if (get().book.sets.length === 0) void globalThis.navigator?.storage?.persist?.().catch(() => undefined);
      write((b) => ({ ...b, sets: [...b.sets, { ...data, id: newId(), at }] }), { removed: null });
      saveRest(Date.now() + get().restSec * 1000, get().restSec);
    },
    editSet(id, patch) {
      write((b) => ({ ...b, sets: b.sets.map((s) => (s.id === id ? { ...s, ...patch } : s)) }), { editing: null });
    },
    removeSet(id) {
      const removed = get().book.sets.find((s) => s.id === id) ?? null;
      write((b) => ({ ...b, sets: b.sets.filter((s) => s.id !== id) }), { editing: null, removed });
    },
    undoRemove() {
      const s = get().removed;
      if (s) write((b) => ({ ...b, sets: [...b.sets.filter((x) => x.id !== s.id), s] }), { removed: null });
    },
    saveExercise(data, id = `propio:${newId()}`) {
      write((b) => ({ ...b, exercises: [...b.exercises.filter((e) => e.id !== id), { ...data, id }] }));
      return id;
    },
    removeExercise(id) {
      // Con series apuntadas no se borra: el historial se quedaría sin nombre.
      write((b) => (b.sets.some((s) => s.exerciseId === id) ? b : { ...b, exercises: b.exercises.filter((e) => e.id !== id) }));
    },
    importText(raw) {
      const read = readLogbook(raw);
      if (!read) return null;
      let added = 0;
      write((b) => {
        const m = mergeLogbooks(b, read.book);
        added = m.added;
        return m.book;
      });
      return { added, dropped: read.dropped };
    },
    addReview(stationId) {
      const at = Date.now();
      const id = `${dayKey(at)}|${stationId}`;
      if (get().book.reviews.some((r) => r.id === id)) return;
      write((b) => ({ ...b, reviews: [...b.reviews.filter((r) => r.id !== id), { id, at, stationId }] }));
    },
    buyFinish(id) {
      let done = false;
      write((b) => {
        const next = buy(b, id, Date.now());
        done = next !== null;
        return next ?? b;
      });
      return done;
    },
    wearFinish(slot, id) {
      write((b) => ({ ...b, finishes: Object.fromEntries([...Object.entries(b.finishes).filter(([s]) => s !== slot), ...(id === null ? [] : [[slot, id]])]) }));
    },
    setRewards(show) {
      set({ showRewards: show, ...(!show && get().open === 'retos' ? { open: 'historial' as const } : {}) });
      try {
        storage()?.setItem(REWARDS_KEY, show ? 'visibles' : 'ocultas');
      } catch {
        /* la preferencia vale hasta cerrar */
      }
    },
    setRest: (sec) => {
      const next = Math.min(600, Math.max(15, sec));
      const { restEndsAt, restSec } = get();
      // Con el descanso en marcha, el cambio se nota en lo que queda.
      saveRest(restEndsAt === null ? null : restEndsAt + (next - restSec) * 1000, next);
    },
    stopRest: () => saveRest(null, get().restSec),
  };
});

export const exportText = (): string => exportLogbook(useLogbook.getState().book);

if (typeof window !== 'undefined') {
  // Series apuntadas en otra pestaña.
  window.addEventListener('storage', (e) => {
    if (e.key !== LOGBOOK_KEY || !e.newValue) return;
    const read = readLogbook(e.newValue);
    if (read) useLogbook.setState({ book: read.book });
  });
}

import { MUSCLES, type MuscleId } from '../content/muscles';
import type { LoadSpec } from '../engine/load';

/**
 * Cuaderno de entrenamiento: las series que apunta el usuario. Sin React ni almacenamiento (los
 * inyecta `store.ts`). Es independiente de los ajustes de la animación: ni la carga ni las
 * repeticiones de la demostración son datos del usuario.
 */

export const LOGBOOK_VERSION = 1;

/**
 * Qué cuenta `kg`, guardado con cada serie para que el número nunca sea ambiguo:
 * - total: todo lo que se levanta (barra incluida, o el peso de un ejercicio propio);
 * - discos: solo los discos (el carro o la palanca pesan distinto en cada máquina);
 * - pila: lo que marca la pila; mancuerna: cada mancuerna;
 * - corporal: lastre (+) o asistencia (−) sobre el peso corporal.
 */
export type LoadUnit = 'total' | 'discos' | 'pila' | 'mancuerna' | 'corporal';
const UNITS: readonly LoadUnit[] = ['total', 'discos', 'pila', 'mancuerna', 'corporal'];

export interface SetEntry {
  id: string;
  /** Momento de la serie (ms desde epoch). */
  at: number;
  /** Id de la estación del catálogo o de un ejercicio propio (`propio:…`). */
  exerciseId: string;
  /** Modalidad de la estación. */
  variantId?: string;
  kg: number;
  unit: LoadUnit;
  reps: number;
  /** Peso corporal al hacerla (solo `corporal`): el historial no cambia si luego cambia el perfil. */
  bodyKg?: number;
}

export interface CustomExercise {
  id: string;
  name: string;
  muscle: MuscleId | null;
}

/** Repaso de la técnica de una estación (como mucho uno por estación y día). */
export interface Review {
  id: string;
  at: number;
  stationId: string;
}

/** Acabado comprado para el gimnasio (id de src/gym/finishes.ts) y lo que costó. */
export interface Purchase {
  id: string;
  at: number;
  price: number;
}

export interface Logbook {
  version: typeof LOGBOOK_VERSION;
  sets: SetEntry[];
  exercises: CustomExercise[];
  reviews: Review[];
  purchases: Purchase[];
  /** Acabado puesto en cada pieza del gimnasio. */
  finishes: Readonly<Record<string, string>>;
}

export const emptyLogbook = (): Logbook => ({ version: LOGBOOK_VERSION, sets: [], exercises: [], reviews: [], purchases: [], finishes: {} });

/* ───────────── Carga ───────────── */

export function unitFor(spec: LoadSpec | undefined): LoadUnit {
  if (!spec) return 'total';
  if (spec.kind === 'discos') return spec.base === 'barra' ? 'total' : 'discos';
  if (spec.kind === 'mancuernas') return 'mancuerna';
  return spec.kind;
}

/** Peso de la barra incluido en el total (0 si no hay barra). */
export const barKg = (spec: LoadSpec | undefined): number => (spec?.kind === 'discos' && spec.base === 'barra' ? spec.baseKg : 0);

export function stepFor(spec: LoadSpec | undefined): number {
  return !spec || spec.kind === 'discos' ? 2.5 : spec.stepKg;
}

export const MAX_KG = 1000;
export const MAX_REPS = 100;

/** Peso válido: cuartos de kilo; negativo solo con asistencia. No se limita a la máquina de la app. */
export function cleanKg(kg: number, unit: LoadUnit): number {
  const min = unit === 'corporal' ? -200 : 0;
  return Math.min(MAX_KG, Math.max(min, Math.round(kg * 4) / 4)) + 0;
}
export const cleanReps = (reps: number): number => Math.min(MAX_REPS, Math.max(1, Math.round(reps)));

/** Número escrito por el usuario, con coma o punto decimal. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(/[−–]/g, '-').replace(',', '.');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  return Number(t);
}

export const formatKg = (kg: number): string => String(kg).replace('-', '−').replace('.', ',');

/** «80 kg», «100 kg en discos», «22,5 kg por mancuerna», «+10 kg», «−20 kg», «Peso corporal». */
export function loadText(kg: number, unit: LoadUnit): string {
  if (unit === 'corporal') return kg === 0 ? 'Peso corporal' : kg > 0 ? `+${formatKg(kg)} kg` : `${formatKg(kg)} kg de asistencia`;
  return `${formatKg(kg)} kg${unit === 'discos' ? ' en discos' : unit === 'mancuerna' ? ' por mancuerna' : ''}`;
}
/** «80 × 8». */
export const setText = (s: Pick<SetEntry, 'kg' | 'reps' | 'unit'>): string =>
  `${s.unit === 'corporal' ? (s.kg === 0 ? 'Corporal' : s.kg > 0 ? `+${formatKg(s.kg)}` : formatKg(s.kg)) : formatKg(s.kg)} × ${s.reps}`;

/* ───────────── Consultas ───────────── */

/** Día natural (hora local) de un instante: AAAA-MM-DD. */
export function dayKey(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Días naturales entre dos instantes (sin que la hora ni el cambio de horario influyan). */
export function daysBetween(from: number, to: number): number {
  const utc = (at: number) => {
    const d = new Date(at);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

export function agoText(at: number, now: number): string {
  const d = daysBetween(at, now);
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`;
}

const matches = (s: SetEntry, exerciseId: string, variantId?: string) => s.exerciseId === exerciseId && s.variantId === variantId;
const byTime = (a: SetEntry, b: SetEntry) => a.at - b.at;

/** Series de hoy de un ejercicio y modalidad, en orden. */
export function setsToday(book: Logbook, exerciseId: string, variantId: string | undefined, now: number): SetEntry[] {
  const today = dayKey(now);
  return book.sets.filter((s) => matches(s, exerciseId, variantId) && dayKey(s.at) === today).sort(byTime);
}

/** Series del último día anterior a hoy en que se hizo ese ejercicio y modalidad. */
export function lastSession(book: Logbook, exerciseId: string, variantId: string | undefined, now: number): SetEntry[] {
  const today = dayKey(now);
  const past = book.sets.filter((s) => matches(s, exerciseId, variantId) && dayKey(s.at) < today).sort(byTime);
  const last = past[past.length - 1];
  return last ? past.filter((s) => dayKey(s.at) === dayKey(last.at)) : [];
}

/** Valores con los que se abre el formulario: la última serie de hoy o la primera de la última vez. */
export function suggestSet(book: Logbook, exerciseId: string, variantId: string | undefined, now: number): SetEntry | undefined {
  return setsToday(book, exerciseId, variantId, now).at(-1) ?? lastSession(book, exerciseId, variantId, now)[0];
}

export interface DayGroup {
  day: string;
  at: number;
  exercises: { exerciseId: string; variantId?: string; sets: SetEntry[] }[];
}

/** Historial por días (el más reciente primero); dentro del día, los ejercicios en el orden en que se hicieron. */
export function byDay(book: Logbook): DayGroup[] {
  const days = new Map<string, DayGroup>();
  for (const s of [...book.sets].sort(byTime)) {
    const day = dayKey(s.at);
    let g = days.get(day);
    if (!g) days.set(day, (g = { day, at: s.at, exercises: [] }));
    let e = g.exercises.find((x) => matches(s, x.exerciseId, x.variantId));
    if (!e) g.exercises.push((e = { exerciseId: s.exerciseId, variantId: s.variantId, sets: [] }));
    e.sets.push(s);
  }
  return [...days.values()].sort((a, b) => (a.day < b.day ? 1 : -1));
}

/* ───────────── Lectura, validación y copia de seguridad ───────────── */

const isObj = (o: unknown): o is Record<string, unknown> => typeof o === 'object' && o !== null && !Array.isArray(o);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function readSet(o: unknown): SetEntry | null {
  if (!isObj(o) || !isText(o.id) || !isText(o.exerciseId) || !isNum(o.at) || !isNum(o.kg) || !isNum(o.reps)) return null;
  // Fuera del rango de Date (±8,64e15 ms) no hay día al que asignarla.
  if (o.at <= 0 || o.at > 8.64e15 || o.reps < 1 || !UNITS.includes(o.unit as LoadUnit)) return null;
  const unit = o.unit as LoadUnit;
  const set: SetEntry = { id: o.id, at: o.at, exerciseId: o.exerciseId, kg: cleanKg(o.kg, unit), unit, reps: cleanReps(o.reps) };
  if (isText(o.variantId)) set.variantId = o.variantId;
  if (isNum(o.bodyKg) && o.bodyKg > 0) set.bodyKg = o.bodyKg;
  return set;
}

function readExercise(o: unknown): CustomExercise | null {
  if (!isObj(o) || !isText(o.id) || !isText(o.name)) return null;
  return { id: o.id, name: o.name.slice(0, 60), muscle: isText(o.muscle) && Object.hasOwn(MUSCLES, o.muscle) ? (o.muscle as MuscleId) : null };
}

function readReview(o: unknown): Review | null {
  if (!isObj(o) || !isText(o.id) || !isText(o.stationId) || !isNum(o.at) || o.at <= 0 || o.at > 8.64e15) return null;
  return { id: o.id, at: o.at, stationId: o.stationId };
}

function readPurchase(o: unknown): Purchase | null {
  if (!isObj(o) || !isText(o.id) || !isNum(o.at) || !isNum(o.price) || o.price < 0) return null;
  return { id: o.id, at: o.at, price: o.price };
}

/** Quita ids repetidos (gana el primero). */
function unique<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((i) => !seen.has(i.id) && seen.add(i.id));
}

export interface ReadResult {
  book: Logbook;
  /** Entradas ilegibles que se han dejado fuera. */
  dropped: number;
}

/** Lee un cuaderno guardado o exportado. `null`: no es un cuaderno que esta versión sepa leer. */
export function readLogbook(raw: string): ReadResult | null {
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(o) || o.version !== LOGBOOK_VERSION || !Array.isArray(o.sets) || !Array.isArray(o.exercises)) return null;
  const sets = o.sets.map(readSet).filter((s) => s !== null);
  const exercises = o.exercises.map(readExercise).filter((e) => e !== null);
  // Los cuadernos anteriores a los retos no los tienen.
  const rawReviews = Array.isArray(o.reviews) ? o.reviews : [];
  const reviews = rawReviews.map(readReview).filter((r) => r !== null);
  const rawPurchases = Array.isArray(o.purchases) ? o.purchases : [];
  const purchases = rawPurchases.map(readPurchase).filter((p) => p !== null);
  const finishes = Object.fromEntries(Object.entries(isObj(o.finishes) ? o.finishes : {}).filter((e): e is [string, string] => isText(e[1])));
  return {
    book: { version: LOGBOOK_VERSION, sets: unique(sets), exercises: unique(exercises), reviews: unique(reviews), purchases: unique(purchases), finishes },
    dropped: o.sets.length - sets.length + (o.exercises.length - exercises.length) + (rawReviews.length - reviews.length) + (rawPurchases.length - purchases.length),
  };
}

/** Añade al cuaderno lo que falte de otro (una copia importada): no borra ni cambia nada. */
export function mergeLogbooks(current: Logbook, other: Logbook): { book: Logbook; added: number } {
  const sets = unique([...current.sets, ...other.sets]);
  return {
    book: { version: LOGBOOK_VERSION, sets, exercises: unique([...current.exercises, ...other.exercises]), reviews: unique([...current.reviews, ...other.reviews]), purchases: unique([...current.purchases, ...other.purchases]), finishes: { ...other.finishes, ...current.finishes } },
    added: sets.length - current.sets.length,
  };
}

export const exportLogbook = (book: Logbook): string => JSON.stringify(book, null, 2);

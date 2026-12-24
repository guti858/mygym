import { MUSCLES, type MuscleId } from '../content/muscles';
import { catalogEntry } from '../stations/catalog';
import { getModule } from '../stations/modules';
import { dayKey, type Logbook, type SetEntry } from './model';

/** Progreso calculado a partir de las series apuntadas. No guarda nada: siempre cuadra con el cuaderno. */

export type MuscleGroup = (typeof MUSCLES)[MuscleId]['group'];
export const MUSCLE_GROUPS: readonly MuscleGroup[] = ['pecho', 'espalda', 'hombro', 'brazo', 'core', 'pierna'];

/** true si `a` supera a `b`: más peso o, con el mismo peso, más repeticiones. */
export const beats = (a: Pick<SetEntry, 'kg' | 'reps'>, b: Pick<SetEntry, 'kg' | 'reps'>): boolean => a.kg > b.kg || (a.kg === b.kg && a.reps > b.reps);

/** Mejor serie (la primera que se hizo, si hay empate). */
export function bestSet(sets: readonly SetEntry[]): SetEntry | undefined {
  let best: SetEntry | undefined;
  for (const s of [...sets].sort((a, b) => a.at - b.at)) if (!best || beats(s, best)) best = s;
  return best;
}

export const setsOf = (book: Logbook, exerciseId: string, variantId?: string): SetEntry[] =>
  book.sets.filter((s) => s.exerciseId === exerciseId && s.variantId === variantId);

export interface Session {
  day: string;
  at: number;
  best: SetEntry;
  sets: number;
  reps: number;
}

/** Un punto por día entrenado, del más antiguo al más reciente. */
export function sessions(sets: readonly SetEntry[]): Session[] {
  const days = new Map<string, SetEntry[]>();
  for (const s of [...sets].sort((a, b) => a.at - b.at)) {
    const day = dayKey(s.at);
    const list = days.get(day);
    if (list) list.push(s);
    else days.set(day, [s]);
  }
  return [...days].map(([day, list]) => ({ day, at: list[0]!.at, best: bestSet(list)!, sets: list.length, reps: list.reduce((n, s) => n + s.reps, 0) }));
}

/** Ejercicios y modalidades con series, el más reciente primero. */
export function loggedExercises(book: Logbook): { exerciseId: string; variantId?: string }[] {
  const seen = new Map<string, { exerciseId: string; variantId?: string }>();
  for (const s of [...book.sets].sort((a, b) => b.at - a.at)) {
    const key = `${s.exerciseId}|${s.variantId ?? ''}`;
    if (!seen.has(key)) seen.set(key, { exerciseId: s.exerciseId, variantId: s.variantId });
  }
  return [...seen.values()];
}

/** Lunes a las 0:00 (hora local) de la semana de `at`, desplazado `offset` semanas. */
export function weekStart(at: number, offset = 0): number {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + offset * 7).getTime();
}

/** Músculos que trabaja una serie: motores principales y de apoyo (sinergistas). */
export function musclesOf(book: Logbook, s: Pick<SetEntry, 'exerciseId' | 'variantId'>): { main: readonly MuscleId[]; support: readonly MuscleId[] } {
  const muscles = getModule(s.exerciseId)?.content.variants.find((v) => v.id === s.variantId)?.muscles;
  if (muscles) {
    const role = (r: string) => muscles.filter((m) => m.role === r).map((m) => m.muscle);
    return { main: role('principal'), support: role('sinergista') };
  }
  const entry = catalogEntry(s.exerciseId);
  if (entry) return { main: entry.principal, support: entry.secundarios };
  const own = book.exercises.find((e) => e.id === s.exerciseId)?.muscle;
  return { main: own ? [own] : [], support: [] };
}

export interface Count {
  /** Series en las que es motor principal. */
  main: number;
  /** Series en las que solo ayuda. */
  support: number;
}

export interface WeekSummary {
  start: number;
  sets: number;
  days: number;
  /** Series de ejercicios propios sin músculo indicado (no suman en ningún grupo). */
  unassigned: number;
  muscles: Partial<Record<MuscleId, Count>>;
  /** Por grupo: cada serie cuenta una sola vez, aunque trabaje varios músculos del grupo. */
  groups: Record<MuscleGroup, Count>;
}

export function weekSummary(book: Logbook, at: number, offset = 0): WeekSummary {
  const start = weekStart(at, offset);
  const end = weekStart(at, offset + 1);
  const sets = book.sets.filter((s) => s.at >= start && s.at < end);
  const muscles: Partial<Record<MuscleId, Count>> = {};
  const groups = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, { main: 0, support: 0 }])) as Record<MuscleGroup, Count>;
  let unassigned = 0;
  for (const s of sets) {
    const { main, support } = musclesOf(book, s);
    if (main.length === 0) unassigned += 1;
    for (const m of main) (muscles[m] ??= { main: 0, support: 0 }).main += 1;
    for (const m of support) (muscles[m] ??= { main: 0, support: 0 }).support += 1;
    const mainGroups = new Set(main.map((m) => MUSCLES[m].group));
    for (const g of mainGroups) groups[g].main += 1;
    for (const g of new Set(support.map((m) => MUSCLES[m].group))) if (!mainGroups.has(g)) groups[g].support += 1;
  }
  return { start, sets: sets.length, days: new Set(sets.map((s) => dayKey(s.at))).size, unassigned, muscles, groups };
}

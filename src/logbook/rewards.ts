import { MUSCLES, MUSCLE_GROUP_LABEL } from '../content/muscles';
import { catalogEntry } from '../stations/catalog';
import { dayKey, type Logbook, type SetEntry } from './model';
import { musclesOf, weekStart, type MuscleGroup } from './progress';

/**
 * Experiencia, monedas y retos, calculados siempre a partir del cuaderno (no se guarda ningún saldo:
 * corregir una serie, importar una copia o cambiar de móvil no los descuadra).
 *
 * Reglas del producto (docs/AUDITORIA_2026-12.md, 5.3): se premia entrenar, apuntar y repasar la
 * técnica; **nunca el peso ni las repeticiones**. La experiencia tiene tope diario, los retos no piden
 * entrenar más de 3 días por semana y la racha es semanal.
 *
 * Los retos de cada semana y mes salen de su fecha. Cambiar las tablas de abajo cambia también los de
 * semanas pasadas (y las monedas ya ganadas): lo nuevo debe añadirse con una fecha de inicio.
 */

/* ───────────── Experiencia ───────────── */

export const XP = { day: 50, set: 10, maxSets: 10, review: 10, maxReviews: 3 } as const;
/** Lo máximo que se puede ganar en un día. */
export const XP_DAY_MAX = XP.day + XP.set * XP.maxSets + XP.review * XP.maxReviews;

export const dayXp = (sets: number, reviews: number): number =>
  (sets > 0 ? XP.day + XP.set * Math.min(sets, XP.maxSets) : 0) + XP.review * Math.min(reviews, XP.maxReviews);

/** Experiencia para pasar del nivel `n` al siguiente. */
export const levelCost = (n: number): number => 300 + 100 * (n - 1);

export function levelOf(xp: number): { level: number; into: number; cost: number } {
  let level = 1;
  let into = xp;
  while (into >= levelCost(level)) {
    into -= levelCost(level);
    level += 1;
  }
  return { level, into, cost: levelCost(level) };
}

/* ───────────── Retos ───────────── */

/** Grupos con motor principal en alguna estación (el core solo trabaja de apoyo). */
export const CHALLENGE_GROUPS: readonly MuscleGroup[] = ['espalda', 'pierna', 'pecho', 'hombro', 'brazo'];

interface Period {
  /** Lo apuntado en la semana o el mes. */
  sets: SetEntry[];
  reviews: Logbook['reviews'];
  book: Logbook;
  start: number;
}

interface ChallengeDef {
  title: string;
  hint?: string;
  goal: number;
  coins: number;
  count(p: Period): number;
}

export interface Challenge {
  id: string;
  title: string;
  hint?: string;
  goal: number;
  coins: number;
  /** Progreso, sin pasar del objetivo. */
  done: number;
  complete: boolean;
}

export interface EarnedChallenge extends Challenge {
  start: number;
  kind: 'semana' | 'mes';
}

const trainedDays = (sets: readonly SetEntry[]): number => new Set(sets.map((s) => dayKey(s.at))).size;

/** Días en los que cada grupo ha sido motor principal. */
function groupDays(p: Period): Map<MuscleGroup, number> {
  const days = new Map<MuscleGroup, Set<string>>();
  for (const s of p.sets) {
    for (const m of musclesOf(p.book, s).main) {
      const g = MUSCLES[m].group;
      if (!days.has(g)) days.set(g, new Set());
      days.get(g)!.add(dayKey(s.at));
    }
  }
  return new Map([...days].map(([g, d]) => [g, d.size]));
}

const reviewed = (p: Period): number => new Set(p.reviews.map((r) => r.stationId)).size;
const REVIEW_HINT = 'Abre una máquina y mira el movimiento 20 segundos.';

const WEEK_DAYS: ChallengeDef = { title: 'Entrena 3 días', goal: 3, coins: 40, count: (p) => trainedDays(p.sets) };
const weekGroup = (g: MuscleGroup): ChallengeDef => ({
  title: `Trabaja ${MUSCLE_GROUP_LABEL[g].toLowerCase()} 2 días`,
  goal: 2,
  coins: 25,
  count: (p) => groupDays(p).get(g) ?? 0,
});
const WEEK_ROTATION: readonly ChallengeDef[] = [
  { title: 'Repasa la técnica de 2 máquinas', hint: REVIEW_HINT, goal: 2, coins: 25, count: reviewed },
  { title: 'Trabaja 4 grupos musculares', goal: 4, coins: 25, count: (p) => groupDays(p).size },
  {
    title: 'Prueba una modalidad nueva',
    hint: 'Una máquina o un agarre que nunca hayas apuntado.',
    goal: 1,
    coins: 25,
    count: (p) => {
      const key = (s: SetEntry) => `${s.exerciseId}|${s.variantId}`;
      const before = new Set(p.book.sets.filter((s) => s.at < p.start).map(key));
      // La primera semana todo es nuevo: cuenta a partir de la segunda modalidad.
      const fresh = new Set(p.sets.filter((s) => catalogEntry(s.exerciseId)).map(key).filter((k) => !before.has(k))).size;
      return before.size > 0 ? fresh : fresh - 1;
    },
  },
];

const MONTH_DAYS: ChallengeDef = { title: 'Entrena 10 días', goal: 10, coins: 100, count: (p) => trainedDays(p.sets) };
const MONTH_ROTATION: readonly ChallengeDef[] = [
  {
    title: 'Trabaja los 5 grupos, 2 días cada uno',
    hint: 'Pecho, espalda, hombro, brazo y pierna.',
    goal: CHALLENGE_GROUPS.length,
    coins: 80,
    count: (p) => {
      const days = groupDays(p);
      return CHALLENGE_GROUPS.filter((g) => (days.get(g) ?? 0) >= 2).length;
    },
  },
  { title: 'Repasa la técnica de 6 máquinas', hint: REVIEW_HINT, goal: 6, coins: 80, count: reviewed },
];

/** Número de semana desde un lunes fijo (5 de enero de 1970), sin que influya el cambio de hora. */
export function weekIndex(at: number): number {
  const d = new Date(weekStart(at));
  return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1970, 0, 5)) / (7 * 86_400_000));
}
export const monthStart = (at: number, offset = 0): number => new Date(new Date(at).getFullYear(), new Date(at).getMonth() + offset, 1).getTime();
const monthIndex = (at: number): number => new Date(at).getFullYear() * 12 + new Date(at).getMonth();

const pick = <T,>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length]!;

function evaluate(defs: ChallengeDef[], prefix: string, p: Period): Challenge[] {
  return defs.map((d, i) => {
    const done = Math.min(d.goal, Math.max(0, d.count(p)));
    return { id: `${prefix}:${i}`, title: d.title, hint: d.hint, goal: d.goal, coins: d.coins, done, complete: done >= d.goal };
  });
}

function period(book: Logbook, start: number, end: number): Period {
  const inside = (e: { at: number }) => e.at >= start && e.at < end;
  return { sets: book.sets.filter(inside), reviews: book.reviews.filter(inside), book, start };
}

export function weekChallenges(book: Logbook, at: number): Challenge[] {
  const i = weekIndex(at);
  return evaluate([WEEK_DAYS, weekGroup(pick(CHALLENGE_GROUPS, i)), pick(WEEK_ROTATION, i)], `s${i}`, period(book, weekStart(at), weekStart(at, 1)));
}

export function monthChallenges(book: Logbook, at: number): Challenge[] {
  const i = monthIndex(at);
  return evaluate([MONTH_DAYS, pick(MONTH_ROTATION, i)], `m${i}`, period(book, monthStart(at), monthStart(at, 1)));
}

/* ───────────── Resumen ───────────── */

/** Días por semana que mantienen la racha. */
export const STREAK_DAYS = 2;

export interface Rewards {
  xp: number;
  level: number;
  /** Experiencia dentro del nivel y la que pide el siguiente. */
  into: number;
  cost: number;
  coins: number;
  /** Semanas seguidas con al menos STREAK_DAYS días. La semana en curso suma, pero no rompe. */
  streak: number;
  week: Challenge[];
  month: Challenge[];
  /** Retos completados, el más reciente primero. */
  earned: EarnedChallenge[];
}

export function rewards(book: Logbook, now: number): Rewards {
  // Una fecha futura (reloj mal puesto) no adelanta recompensas.
  const past: Logbook = { ...book, sets: book.sets.filter((s) => s.at <= now), reviews: book.reviews.filter((r) => r.at <= now) };

  const days = new Map<string, { sets: number; reviews: number }>();
  const day = (at: number) => {
    const k = dayKey(at);
    if (!days.has(k)) days.set(k, { sets: 0, reviews: 0 });
    return days.get(k)!;
  };
  for (const s of past.sets) day(s.at).sets += 1;
  for (const r of past.reviews) day(r.at).reviews += 1;
  const xp = [...days.values()].reduce((n, d) => n + dayXp(d.sets, d.reviews), 0);

  // Solo las semanas y los meses con algo apuntado pueden tener retos completados.
  const events = [...past.sets, ...past.reviews].map((e) => e.at);
  const earned: EarnedChallenge[] = [];
  for (const start of new Set(events.map((at) => weekStart(at)))) {
    for (const c of weekChallenges(past, start)) if (c.complete) earned.push({ ...c, start, kind: 'semana' });
  }
  for (const start of new Set(events.map((at) => monthStart(at)))) {
    for (const c of monthChallenges(past, start)) if (c.complete) earned.push({ ...c, start, kind: 'mes' });
  }
  earned.sort((a, b) => b.start - a.start);

  const weekDays = new Map<number, Set<string>>();
  for (const s of past.sets) {
    const w = weekStart(s.at);
    if (!weekDays.has(w)) weekDays.set(w, new Set());
    weekDays.get(w)!.add(dayKey(s.at));
  }
  const kept = (start: number) => (weekDays.get(start)?.size ?? 0) >= STREAK_DAYS;
  let streak = kept(weekStart(now)) ? 1 : 0;
  for (let o = -1; kept(weekStart(now, o)); o--) streak += 1;

  const { level, into, cost } = levelOf(xp);
  return { xp, level, into, cost, coins: earned.reduce((n, c) => n + c.coins, 0), streak, week: weekChallenges(past, now), month: monthChallenges(past, now), earned };
}

/** Lo que se acaba de conseguir al pasar de un cuaderno a otro. */
export function gained(before: Rewards, after: Rewards): { challenges: Challenge[]; level: number | null } {
  const had = new Set(before.earned.map((c) => c.id));
  return { challenges: after.earned.filter((c) => !had.has(c.id)), level: after.level > before.level ? after.level : null };
}

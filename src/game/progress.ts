import type { MuscleId } from '../content/muscles';
import { CATALOG, type Zone } from '../stations/catalog';

/** Modos de juego (ver docs/JUEGO.md). */
export type GameMode = 'caza_error' | 'ajusta_maquina' | 'ejecuta' | 'sesion';

export interface Attempt {
  stationId: string;
  mode: GameMode;
  /** 0–100. */
  score: number;
  /** Instante del intento (ms desde epoch). */
  at: number;
  /** Error que se pedía reconocer (caza_error) y si se acertó. */
  errorId?: string;
  correct?: boolean;
}

export interface Profile {
  version: 1;
  createdAt: number;
  attempts: Attempt[];
}

export const PROFILE_VERSION = 1;
export const STORAGE_KEY = 'mygym.profile';
export const MAX_ATTEMPTS = 2000;

/** Orden en que se abren las zonas (el de la sesión tipo del recorrido docente). */
export const ZONE_ORDER: readonly Zone[] = ['empuje', 'traccion', 'brazos', 'pierna', 'libre'];
/** Estrellas sumadas en una zona para abrir la siguiente. */
export const STARS_TO_UNLOCK = 3;

const DAY = 86_400_000;

export function newProfile(now: number): Profile {
  return { version: PROFILE_VERSION, createdAt: now, attempts: [] };
}

export const starsFor = (score: number): 0 | 1 | 2 | 3 => (score >= 90 ? 3 : score >= 70 ? 2 : score >= 40 ? 1 : 0);

/** Día local (índice) de un instante; la racha se cuenta en días naturales del usuario. */
function dayIndex(at: number, tzOffsetMin: number): number {
  return Math.floor((at - tzOffsetMin * 60_000) / DAY);
}

export function addAttempt(p: Profile, a: Attempt): Profile {
  const score = Math.max(0, Math.min(100, Math.round(a.score)));
  const attempts = [...p.attempts, { ...a, score }].slice(-MAX_ATTEMPTS);
  return { ...p, attempts };
}

/** XP de un intento: según estrellas y con rendimientos decrecientes por repetir el mismo reto el mismo día. */
export function attemptXp(stars: number, repeatsToday: number): number {
  const base = [2, 10, 20, 30][stars] ?? 0;
  return Math.round(base * Math.pow(0.5, Math.min(repeatsToday, 4)));
}

export interface Derived {
  xp: number;
  level: number;
  /** XP dentro del nivel actual y XP que cuesta el siguiente. */
  levelXp: number;
  levelCost: number;
  streak: number;
  stationStars: Record<string, number>;
  stationAttempts: Record<string, number>;
  /** Fallos por error (caza_error) para sugerir repaso. */
  errorMisses: Record<string, number>;
  /** Dominio por músculo en [0, 1]. */
  muscleMastery: Partial<Record<MuscleId, number>>;
  unlockedZones: readonly Zone[];
  weekly: readonly { weekStart: number; attempts: number; stars: number }[];
}

/** XP necesaria para pasar del nivel `n` al `n+1`. */
export const levelCost = (n: number): number => 60 + 20 * (n - 1);

export function derive(p: Profile, now: number, tzOffsetMin = 0): Derived {
  const stationStars: Record<string, number> = {};
  const stationAttempts: Record<string, number> = {};
  const errorMisses: Record<string, number> = {};
  const seenToday = new Map<string, number>();
  const days = new Set<number>();
  const weeks = new Map<number, { attempts: number; stars: number }>();
  let xp = 0;

  for (const a of p.attempts) {
    const stars = starsFor(a.score);
    stationAttempts[a.stationId] = (stationAttempts[a.stationId] ?? 0) + 1;
    stationStars[a.stationId] = Math.max(stationStars[a.stationId] ?? 0, stars);
    if (a.errorId && a.correct === false) errorMisses[a.errorId] = (errorMisses[a.errorId] ?? 0) + 1;

    const d = dayIndex(a.at, tzOffsetMin);
    days.add(d);
    const key = `${d}|${a.stationId}|${a.mode}|${a.errorId ?? ''}`;
    const repeats = seenToday.get(key) ?? 0;
    seenToday.set(key, repeats + 1);
    xp += attemptXp(stars, repeats);

    const weekStart = d - ((d + 3) % 7); // semanas que empiezan en lunes (el día 0 del epoch fue jueves)
    const w = weeks.get(weekStart) ?? { attempts: 0, stars: 0 };
    w.attempts += 1;
    w.stars += stars;
    weeks.set(weekStart, w);
  }

  let level = 1;
  let rest = xp;
  while (rest >= levelCost(level)) {
    rest -= levelCost(level);
    level += 1;
  }

  // Racha: días consecutivos con práctica hasta hoy (o hasta ayer: no se pierde hasta que acaba el día).
  const today = dayIndex(now, tzOffsetMin);
  let cursor = days.has(today) ? today : today - 1;
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }

  const muscleMastery: Partial<Record<MuscleId, number>> = {};
  for (const c of CATALOG) {
    const best = (stationStars[c.id] ?? 0) / 3;
    if (best === 0) continue;
    for (const m of c.principal) muscleMastery[m] = Math.min(1, (muscleMastery[m] ?? 0) + best);
    for (const m of c.secundarios) muscleMastery[m] = Math.min(1, (muscleMastery[m] ?? 0) + best * 0.5);
  }

  const unlockedZones: Zone[] = [ZONE_ORDER[0]!];
  for (let i = 0; i < ZONE_ORDER.length - 1; i++) {
    const zone = ZONE_ORDER[i]!;
    const sum = CATALOG.filter((c) => c.zone === zone).reduce((s, c) => s + (stationStars[c.id] ?? 0), 0);
    if (sum < STARS_TO_UNLOCK) break;
    unlockedZones.push(ZONE_ORDER[i + 1]!);
  }

  const weekly = [...weeks.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([d, w]) => ({ weekStart: d * DAY + tzOffsetMin * 60_000, ...w }));

  return {
    xp,
    level,
    levelXp: rest,
    levelCost: levelCost(level),
    streak,
    stationStars,
    stationAttempts,
    errorMisses,
    muscleMastery,
    unlockedZones,
    weekly,
  };
}

export type Suggestion =
  | { kind: 'repasar_error'; stationId: string; errorId: string }
  | { kind: 'practicar'; stationId: string }
  | { kind: 'nada' };

/** Siguiente paso: repasar el error más fallado; si no hay, la estación lista de peor dominio en las zonas abiertas. */
export function suggestNext(d: Derived, stationOfError: (errorId: string) => string | undefined): Suggestion {
  const worst = Object.entries(d.errorMisses).sort((a, b) => b[1] - a[1])[0];
  if (worst) {
    const stationId = stationOfError(worst[0]);
    if (stationId) return { kind: 'repasar_error', stationId, errorId: worst[0] };
  }
  const open = CATALOG.filter((c) => c.ready && d.unlockedZones.includes(c.zone));
  const next = open
    .map((c, i) => ({ c, i, stars: d.stationStars[c.id] ?? 0 }))
    .filter((e) => e.stars < 3)
    .sort((a, b) => a.stars - b.stars || a.i - b.i)[0];
  return next ? { kind: 'practicar', stationId: next.c.id } : { kind: 'nada' };
}

/* Persistencia: el almacenamiento se inyecta (localStorage en la app, un objeto en los tests). */

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const isAttempt = (a: unknown): a is Attempt => {
  if (typeof a !== 'object' || a === null) return false;
  const r = a as Record<string, unknown>;
  return (
    typeof r.stationId === 'string' &&
    typeof r.mode === 'string' &&
    typeof r.score === 'number' &&
    Number.isFinite(r.score) &&
    typeof r.at === 'number' &&
    Number.isFinite(r.at)
  );
};

/** Lee y valida un perfil; un dato ilegible no rompe la app: se devuelve un perfil nuevo. */
export function parseProfile(raw: string | null, now: number): Profile {
  if (!raw) return newProfile(now);
  try {
    const o = JSON.parse(raw) as Partial<Profile>;
    if (o.version !== PROFILE_VERSION || !Array.isArray(o.attempts)) return newProfile(now);
    return {
      version: PROFILE_VERSION,
      createdAt: typeof o.createdAt === 'number' ? o.createdAt : now,
      attempts: o.attempts.filter(isAttempt).slice(-MAX_ATTEMPTS),
    };
  } catch {
    return newProfile(now);
  }
}

export const loadProfile = (store: KeyValueStore, now: number): Profile => parseProfile(store.getItem(STORAGE_KEY), now);
export const saveProfile = (store: KeyValueStore, p: Profile): void => store.setItem(STORAGE_KEY, JSON.stringify(p));
export const exportProfile = (p: Profile): string => JSON.stringify(p, null, 2);
export const clearProfile = (store: KeyValueStore): void => store.removeItem(STORAGE_KEY);

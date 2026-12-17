import { CATALOG } from '../stations/catalog';
import { describe, expect, it } from 'vitest';
import {
  STARS_TO_UNLOCK,
  STORAGE_KEY,
  addAttempt,
  attemptXp,
  derive,
  exportProfile,
  loadProfile,
  newProfile,
  parseProfile,
  saveProfile,
  starsFor,
  suggestNext,
  type Attempt,
  type KeyValueStore,
} from './progress';

const DAY = 86_400_000;
// Lunes 2026-01-05 12:00 UTC
const T0 = Date.UTC(2026, 0, 5, 12);
const att = (o: Partial<Attempt> = {}): Attempt => ({ stationId: 'press_banca', mode: 'caza_error', score: 100, at: T0, ...o });
const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

describe('estrellas y XP', () => {
  it('umbrales de estrellas', () => {
    expect([0, 39, 40, 69, 70, 89, 90, 100].map(starsFor)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
  it('repetir el mismo reto el mismo día rinde cada vez menos', () => {
    expect([0, 1, 2, 9].map((r) => attemptXp(3, r))).toEqual([30, 15, 8, 2]);
  });
  it('la puntuación se acota a 0–100', () => {
    const p = addAttempt(addAttempt(newProfile(T0), att({ score: 250 })), att({ score: -5 }));
    expect(p.attempts.map((a) => a.score)).toEqual([100, 0]);
  });
});

describe('derive', () => {
  it('perfil vacío: nivel 1, solo la primera zona abierta', () => {
    const d = derive(newProfile(T0), T0);
    expect(d).toMatchObject({ xp: 0, level: 1, streak: 0, unlockedZones: ['empuje'] });
  });

  it('sube de nivel acumulando XP', () => {
    let p = newProfile(T0);
    for (let i = 0; i < 6; i++) p = addAttempt(p, att({ at: T0 + i * DAY, stationId: 'press_banca' }));
    const d = derive(p, T0 + 5 * DAY);
    expect(d.xp).toBe(180);
    expect(d.level).toBe(3);
    expect(d.levelXp + d.levelCost).toBeGreaterThan(d.levelXp);
  });

  it('racha: días consecutivos; no se pierde hasta que acaba el día; se rompe con un hueco', () => {
    let p = newProfile(T0);
    for (const k of [0, 1, 2]) p = addAttempt(p, att({ at: T0 + k * DAY }));
    expect(derive(p, T0 + 2 * DAY).streak).toBe(3);
    expect(derive(p, T0 + 3 * DAY).streak).toBe(3); // hoy aún no ha practicado
    expect(derive(p, T0 + 4 * DAY).streak).toBe(0); // un día entero sin practicar
  });

  it('desbloquea la zona siguiente al sumar estrellas suficientes', () => {
    let p = addAttempt(newProfile(T0), att({ stationId: 'press_banca', score: 95 })); // 3★
    expect(derive(p, T0).unlockedZones).toContain('traccion');
    p = addAttempt(newProfile(T0), att({ stationId: 'press_banca', score: 50 })); // 1★
    expect(derive(p, T0).unlockedZones).toEqual(['empuje']);
    expect(STARS_TO_UNLOCK).toBe(3);
  });

  it('dominio muscular: principal completo, secundario a la mitad, acotado a 1', () => {
    const p = addAttempt(newProfile(T0), att({ stationId: 'press_banca', score: 95 }));
    const m = derive(p, T0).muscleMastery;
    const c = CATALOG.find((x) => x.id === 'press_banca')!;
    expect(m[c.principal[0]!]).toBe(1);
    expect(m[c.secundarios[0]!]).toBeCloseTo(0.5);
    for (const v of Object.values(m)) expect(v).toBeLessThanOrEqual(1);
  });

  it('agrupa por semanas que empiezan en lunes', () => {
    let p = newProfile(T0);
    p = addAttempt(p, att({ at: T0 })); // lunes
    p = addAttempt(p, att({ at: T0 + 6 * DAY })); // domingo, misma semana
    p = addAttempt(p, att({ at: T0 + 7 * DAY })); // lunes siguiente
    const w = derive(p, T0 + 7 * DAY).weekly;
    expect(w.map((x) => x.attempts)).toEqual([2, 1]);
    expect(new Date(w[0]!.weekStart).getUTCDay()).toBe(1);
  });
});

describe('suggestNext', () => {
  it('sin datos propone la primera estación lista de la primera zona', () => {
    const s = suggestNext(derive(newProfile(T0), T0), () => undefined);
    expect(s.kind).toBe('practicar');
  });
  it('prioriza repasar el error más fallado', () => {
    const p = addAttempt(addAttempt(newProfile(T0), att({ errorId: 'balanceo', correct: false, stationId: 'jalon' })), att({ errorId: 'x', correct: false }));
    const s = suggestNext(derive(addAttempt(p, att({ errorId: 'balanceo', correct: false, stationId: 'jalon' })), T0), (e) => (e === 'balanceo' ? 'jalon' : 'press_banca'));
    expect(s).toEqual({ kind: 'repasar_error', stationId: 'jalon', errorId: 'balanceo' });
  });
});

describe('persistencia', () => {
  it('guarda y recupera', () => {
    const store = memory();
    const p = addAttempt(newProfile(T0), att());
    saveProfile(store, p);
    expect(loadProfile(store, T0 + 1)).toEqual(p);
    expect(JSON.parse(exportProfile(p))).toEqual(p);
  });
  it('un dato corrupto o de otra versión no rompe: perfil nuevo', () => {
    expect(parseProfile('{no es json', T0).attempts).toEqual([]);
    expect(parseProfile(JSON.stringify({ version: 99, attempts: [] }), T0).attempts).toEqual([]);
    const store = memory();
    store.setItem(STORAGE_KEY, 'null');
    expect(loadProfile(store, T0).attempts).toEqual([]);
  });
  it('descarta intentos mal formados y conserva los válidos', () => {
    const raw = JSON.stringify({ version: 1, createdAt: T0, attempts: [att(), { stationId: 3 }, null, att({ score: Number.NaN })] });
    expect(parseProfile(raw, T0).attempts).toHaveLength(1);
  });
});

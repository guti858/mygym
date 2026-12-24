import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoadSpec } from '../engine/load';
import { CATALOG } from '../stations/catalog';
import { getModule } from '../stations/modules';
import { agoText, barKg, byDay, cleanKg, daysBetween, emptyLogbook, exportLogbook, lastSession, loadText, mergeLogbooks, parseNumber, readLogbook, setText, setsToday, stepFor, suggestSet, unitFor, type Logbook, type SetEntry } from './model';
import { LOGBOOK_KEY, loadLogbook } from './store';

const at = (day: number, h = 18, min = 0) => new Date(2026, 11, day, h, min).getTime();
const mk = (id: string, t: number, kg: number, reps = 8, exerciseId = 'press_banca', variantId: string | undefined = 'medio'): SetEntry => ({ id, at: t, exerciseId, variantId, kg, unit: 'total', reps });
const book = (...sets: SetEntry[]): Logbook => ({ ...emptyLogbook(), sets });

describe('cuaderno: carga', () => {
  it('cada estación tiene una unidad y un paso coherentes; la barra va incluida en el total', () => {
    for (const c of CATALOG) {
      const spec = getModule(c.id)!.logic.load;
      expect(stepFor(spec)).toBeGreaterThan(0);
      if (spec.kind === 'discos') expect(unitFor(spec)).toBe(spec.base === 'barra' ? 'total' : 'discos');
    }
    const bench = getModule('press_banca')!.logic.load;
    expect([unitFor(bench), barKg(bench)]).toEqual(['total', 20]);
    expect([unitFor(undefined), barKg(undefined)]).toEqual(['total', 0]);
    expect(unitFor({ kind: 'corporal' } as LoadSpec)).toBe('corporal');
  });
  it('acepta coma decimal, redondea a cuartos y solo admite negativos como asistencia', () => {
    expect(parseNumber('62,5')).toBe(62.5);
    expect(parseNumber(' −20 ')).toBe(-20);
    for (const bad of ['', '-', '8o', '1,2,3', '1e5']) expect(parseNumber(bad)).toBeNull();
    expect(cleanKg(41.3, 'total')).toBe(41.25);
    expect(cleanKg(-5, 'total')).toBe(0);
    expect(cleanKg(-20, 'corporal')).toBe(-20);
  });
  it('textos sin ambigüedad', () => {
    expect(loadText(22.5, 'mancuerna')).toBe('22,5 kg por mancuerna');
    expect(loadText(100, 'discos')).toBe('100 kg en discos');
    expect(loadText(0, 'corporal')).toBe('Peso corporal');
    expect(loadText(-20, 'corporal')).toBe('−20 kg de asistencia');
    expect(setText({ kg: 10, reps: 6, unit: 'corporal' })).toBe('+10 × 6');
  });
});

describe('cuaderno: consultas', () => {
  const b = book(mk('a', at(10), 70), mk('c', at(15, 18, 5), 80, 7), mk('b', at(15), 80, 8), mk('otra', at(16), 60, 10, 'press_banca', 'cerrado'), mk('hoy', at(20, 9), 82.5, 6));
  it('la última vez es el último día anterior, de la misma modalidad', () => {
    expect(lastSession(b, 'press_banca', 'medio', at(20)).map((s) => s.id)).toEqual(['b', 'c']);
    expect(setsToday(b, 'press_banca', 'medio', at(20)).map((s) => s.id)).toEqual(['hoy']);
    expect(lastSession(b, 'jalon', undefined, at(20))).toEqual([]);
  });
  it('propone la última serie de hoy o la primera de la última vez', () => {
    expect(suggestSet(b, 'press_banca', 'medio', at(20))?.id).toBe('hoy');
    expect(suggestSet(b, 'press_banca', 'medio', at(21, 0, 5))?.id).toBe('hoy');
    expect(suggestSet(b, 'press_banca', 'medio', at(19))?.id).toBeDefined();
    expect(suggestSet(book(mk('b', at(15), 80), mk('c', at(15, 19), 75)), 'press_banca', 'medio', at(18))?.id).toBe('b');
  });
  it('cuenta días naturales, no periodos de 24 horas', () => {
    expect(daysBetween(at(15, 23, 50), at(16, 0, 10))).toBe(1);
    expect(agoText(at(15), at(15, 23))).toBe('hoy');
    expect(agoText(at(15, 23, 50), at(16, 0, 10))).toBe('ayer');
    expect(agoText(at(15), at(19))).toBe('hace 4 días');
  });
  it('agrupa por día y ejercicio, lo más reciente primero', () => {
    const days = byDay(b);
    expect(days.map((d) => d.day)).toEqual(['2026-12-20', '2026-12-16', '2026-12-15', '2026-12-10']);
    expect(days[2]!.exercises[0]!.sets.map((s) => s.id)).toEqual(['b', 'c']);
  });
});

describe('cuaderno: guardado y copia', () => {
  const b: Logbook = { ...book(mk('a', at(10), 70), mk('b', at(15), 80)), exercises: [{ id: 'propio:1', name: 'Sentadilla', muscle: 'cuadriceps' }] };
  it('exportar e importar conserva todo', () => {
    expect(readLogbook(exportLogbook(b))).toEqual({ book: b, dropped: 0 });
  });
  it('importar suma lo que falta sin duplicar ni pisar', () => {
    const other = book(mk('b', at(15), 999), mk('z', at(1), 50));
    const { book: m, added } = mergeLogbooks(b, other);
    expect(added).toBe(1);
    expect(m.sets.find((s) => s.id === 'b')!.kg).toBe(80);
    expect(mergeLogbooks(m, other).added).toBe(0);
  });
  it('rechaza lo que no es un cuaderno y deja fuera las entradas ilegibles', () => {
    for (const bad of ['', 'hola', '[]', 'null', '{"version":2,"sets":[],"exercises":[]}', '{"version":1}']) expect(readLogbook(bad)).toBeNull();
    const raw = JSON.stringify({ version: 1, sets: [mk('ok', at(1), 50), { id: 'x' }, { ...mk('y', at(1), 5), at: 1e300 }, null], exercises: [{ id: 'p', name: 'X', muscle: 'constructor' }] });
    const r = readLogbook(raw)!;
    expect([r.book.sets.map((s) => s.id), r.dropped, r.book.exercises[0]!.muscle]).toEqual([['ok'], 3, null]);
  });
  it('un cuaderno ilegible se aparta, no se pierde', () => {
    const data = new Map([[LOGBOOK_KEY, '{"version":9,"sets":["futuro"]}']]);
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(loadLogbook(store)).toEqual(emptyLogbook());
    expect([...data].some(([k, v]) => k.startsWith(`${LOGBOOK_KEY}:ilegible-`) && v.includes('futuro'))).toBe(true);
  });
});

describe('cuaderno: estado', () => {
  let data: Map<string, string>;
  let full: boolean;
  const load = async () => {
    vi.resetModules();
    return (await import('./store')).useLogbook;
  };
  beforeEach(() => {
    data = new Map();
    full = false;
    const localStorage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new Error('QuotaExceededError');
        data.set(k, v);
      },
    };
    vi.stubGlobal('window', { localStorage, addEventListener: () => undefined });
  });
  const set = { exerciseId: 'press_banca', variantId: 'medio', kg: 80, unit: 'total' as const, reps: 8 };

  it('apunta, corrige, borra y deshace, guardando en cada paso', async () => {
    const log = await load();
    log.getState().addSet(set);
    const id = log.getState().book.sets[0]!.id;
    expect(readLogbook(data.get(LOGBOOK_KEY)!)!.book.sets).toHaveLength(1);
    expect(log.getState().restEndsAt).toBeGreaterThan(Date.now());
    log.getState().editSet(id, { kg: 82.5, reps: 7 });
    expect((await load()).getState().book.sets[0]).toMatchObject({ id, kg: 82.5, reps: 7 });
    log.getState().removeSet(id);
    expect(readLogbook(data.get(LOGBOOK_KEY)!)!.book.sets).toHaveLength(0);
    log.getState().undoRemove();
    expect(log.getState().book.sets[0]!.id).toBe(id);
  });
  it('dos pestañas no se pisan', async () => {
    const a = await load();
    const b = await load();
    a.getState().addSet(set);
    b.getState().addSet(set);
    expect(readLogbook(data.get(LOGBOOK_KEY)!)!.book.sets).toHaveLength(2);
  });
  it('si no se puede guardar, avisa y no pierde lo apuntado en memoria', async () => {
    const log = await load();
    full = true;
    log.getState().addSet(set);
    log.getState().addSet(set);
    expect(log.getState().unsaved).toBe(true);
    expect(log.getState().book.sets).toHaveLength(2);
    full = false;
    log.getState().addSet(set);
    expect(log.getState().unsaved).toBe(false);
    expect(readLogbook(data.get(LOGBOOK_KEY)!)!.book.sets).toHaveLength(3);
  });
  it('un ejercicio propio con series no se borra', async () => {
    const log = await load();
    const id = log.getState().saveExercise({ name: 'Sentadilla', muscle: 'cuadriceps' });
    log.getState().addSet({ ...set, exerciseId: id, variantId: undefined });
    log.getState().removeExercise(id);
    expect(log.getState().book.exercises).toHaveLength(1);
    log.getState().removeSet(log.getState().book.sets[0]!.id);
    log.getState().removeExercise(id);
    expect(log.getState().book.exercises).toHaveLength(0);
  });
});

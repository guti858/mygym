import { describe, expect, it } from 'vitest';
import { CATALOG } from '../stations/catalog';
import { getModule } from '../stations/modules';
import { emptyLogbook, type SetEntry } from './model';
import { bestSet, loggedExercises, musclesOf, sessions, weekStart, weekSummary } from './progress';

const at = (month: number, day: number, h = 18) => new Date(2026, month - 1, day, h).getTime();
let n = 0;
const mk = (t: number, kg: number, reps: number, exerciseId = 'press_banca', variantId: string | undefined = 'medio'): SetEntry => ({ id: `s${n++}`, at: t, exerciseId, variantId, kg, unit: 'total', reps });
const own = { id: 'propio:1', name: 'Sentadilla', muscle: 'cuadriceps' as const };
const plain = { id: 'propio:2', name: 'Farmer', muscle: null };

describe('progreso por ejercicio', () => {
  it('la mejor serie es la de más peso y, a igual peso, más repeticiones', () => {
    const a = mk(at(12, 1), 80, 8);
    const b = mk(at(12, 5), 80, 9);
    const c = mk(at(12, 8), 80, 9);
    expect(bestSet([c, a, b])).toBe(b);
    expect(bestSet([a, b, mk(at(12, 9), 85, 1)])!.kg).toBe(85);
    expect(bestSet([mk(at(12, 1), -20, 10), mk(at(12, 2), -10, 4)])!.kg).toBe(-10);
    expect(bestSet([])).toBeUndefined();
  });
  it('una sesión por día, con todas sus series y repeticiones', () => {
    const sets = [mk(at(12, 8), 82.5, 6), mk(at(12, 1, 18), 80, 8), mk(at(12, 1, 19), 80, 7)];
    const out = sessions(sets);
    expect(out.map((s) => [s.day, s.best.kg, s.best.reps, s.sets, s.reps])).toEqual([
      ['2026-12-01', 80, 8, 2, 15],
      ['2026-12-08', 82.5, 6, 1, 6],
    ]);
    expect(out.reduce((t, s) => t + s.sets, 0)).toBe(sets.length);
  });
  it('lista los ejercicios apuntados, lo último primero', () => {
    const book = { ...emptyLogbook(), sets: [mk(at(12, 1), 80, 8), mk(at(12, 3), 40, 8, 'jalon', 'supino'), mk(at(12, 2), 60, 8, 'press_banca', 'cerrado')] };
    expect(loggedExercises(book).map((e) => e.variantId)).toEqual(['supino', 'cerrado', 'medio']);
  });
});

describe('semana', () => {
  it('va de lunes a domingo, también con cambio de hora y de año', () => {
    expect(weekStart(at(12, 21, 0))).toBe(at(12, 21, 0));
    expect(weekStart(at(12, 27, 23))).toBe(at(12, 21, 0));
    expect(weekStart(at(1, 2))).toBe(new Date(2025, 11, 29).getTime());
    // Fin de octubre: esa semana puede durar 169 horas.
    expect(weekStart(at(10, 26), -1)).toBe(at(10, 19, 0));
  });
  it('cada serie suma una vez por grupo y las cuentas cuadran', () => {
    const book = {
      ...emptyLogbook(),
      exercises: [own, plain],
      sets: [mk(at(12, 21), 80, 8), mk(at(12, 21), 80, 8), mk(at(12, 27, 23), 100, 5, own.id, undefined), mk(at(12, 24), 30, 5, plain.id, undefined), mk(at(12, 20, 23), 80, 8), mk(at(12, 28, 0), 80, 8)],
    };
    const w = weekSummary(book, at(12, 23));
    expect([w.sets, w.days, w.unassigned]).toEqual([4, 3, 1]);
    expect(w.groups.pecho).toEqual({ main: 2, support: 0 });
    // Deltoides anterior y tríceps ayudan en el press.
    expect(w.groups.hombro).toEqual({ main: 0, support: 2 });
    expect(w.groups.brazo).toEqual({ main: 0, support: 2 });
    expect(w.groups.pierna).toEqual({ main: 1, support: 0 });
    expect(w.muscles.pectoral_esternal).toEqual({ main: 2, support: 0 });
    expect(weekSummary(book, at(12, 23), -1).sets).toBe(1);
  });
  it('todas las modalidades tienen al menos un músculo principal', () => {
    for (const c of CATALOG) for (const v of getModule(c.id)!.content.variants) expect(musclesOf(emptyLogbook(), { exerciseId: c.id, variantId: v.id }).main.length, `${c.id}/${v.id}`).toBeGreaterThan(0);
    // Modalidad retirada en el futuro: se usan los músculos de la estación.
    expect(musclesOf(emptyLogbook(), { exerciseId: 'jalon', variantId: 'ya-no-existe' }).main).toEqual(['dorsal_ancho']);
  });
});

import { describe, expect, it } from 'vitest';
import { emptyLogbook, type Logbook, type SetEntry } from './model';
import { weekStart } from './progress';
import { CHALLENGE_GROUPS, XP_DAY_MAX, dayXp, gained, levelOf, monthChallenges, rewards, weekChallenges, weekIndex } from './rewards';

const at = (month: number, day: number, h = 18) => new Date(2026, month - 1, day, h).getTime();
let n = 0;
const mk = (t: number, exerciseId = 'press_banca', variantId: string | undefined = 'medio', kg = 60, reps = 8): SetEntry => ({ id: `s${n++}`, at: t, exerciseId, variantId, kg, unit: 'total', reps });
const book = (sets: SetEntry[], reviews: Logbook['reviews'] = []): Logbook => ({ ...emptyLogbook(), sets, reviews });
const review = (t: number, stationId: string) => ({ id: `${t}|${stationId}`, at: t, stationId });
const NOW = at(12, 23, 20);

describe('reglas del producto', () => {
  it('ni el peso ni las repeticiones cambian ninguna recompensa', () => {
    const days = [1, 3, 5, 8, 10, 12, 15, 17, 21, 23];
    const light = rewards(book(days.map((d) => mk(at(12, d), 'press_banca', 'medio', 20, 5))), NOW);
    const heavy = rewards(book(days.map((d) => mk(at(12, d), 'press_banca', 'medio', 300, 50))), NOW);
    expect(heavy).toEqual(light);
    expect(light.coins).toBeGreaterThan(0);
  });
  it('la experiencia de un día tiene tope', () => {
    expect(dayXp(10, 3)).toBe(XP_DAY_MAX);
    expect(dayXp(500, 12)).toBe(XP_DAY_MAX);
    expect(dayXp(0, 0)).toBe(0);
  });
  it('ningún reto pide entrenar más de 3 días por semana ni 10 al mes', () => {
    // Un día sí y uno no, tres por semana, cinco grupos: basta para completar todos los de entrenar.
    const week = weekStart(NOW);
    const all: [string, string][] = [['press_banca', 'medio'], ['jalon', 'prono-ancho'], ['prensa', 'medios'], ['press_militar', 'prono'], ['poleas', 'curl-barra']];
    for (let w = 0; w < 30; w++) {
      const d = new Date(week);
      const days = [0, 2, 4].map((k) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + w * 7 + k, 18).getTime());
      const b = book(days.flatMap((t) => all.map(([e, v]) => mk(t, e, v))), days.map((t, i) => review(t, all[i]![0])));
      for (const c of weekChallenges(b, days[0]!)) expect(c.complete, c.title).toBe(true);
    }
  });
});

describe('experiencia y nivel', () => {
  it('suma por día y sube de nivel con costes crecientes', () => {
    expect(rewards(book([mk(at(12, 22)), mk(at(12, 22)), mk(at(12, 23))], [review(at(12, 21), 'jalon')]), NOW).xp).toBe(70 + 60 + 10);
    expect(levelOf(0)).toEqual({ level: 1, into: 0, cost: 300 });
    expect(levelOf(300)).toEqual({ level: 2, into: 0, cost: 400 });
    expect(levelOf(699)).toEqual({ level: 2, into: 399, cost: 400 });
  });
});

describe('retos', () => {
  it('son los mismos toda la semana y rotan de una a otra', () => {
    const titles = (t: number) => weekChallenges(book([]), t).map((c) => c.title);
    expect(titles(at(12, 21, 0))).toEqual(titles(at(12, 27, 23)));
    expect(weekIndex(at(12, 28, 0))).toBe(weekIndex(at(12, 27, 23)) + 1);
    // También en la semana del cambio de hora.
    expect(weekIndex(at(10, 26, 0))).toBe(weekIndex(at(10, 25, 23)) + 1);
    const seen = new Set(Array.from({ length: 15 }, (_, i) => titles(at(1, 5 + i * 7))).flat());
    expect(seen.size).toBe(1 + CHALLENGE_GROUPS.length + 3);
    expect(monthChallenges(book([]), at(11, 5))[1]!.title).not.toBe(monthChallenges(book([]), at(12, 5))[1]!.title);
  });
  it('pagan una vez, al cumplirse, y el saldo es la suma de lo ganado', () => {
    const two = book([mk(at(12, 21)), mk(at(12, 22))]);
    const three = { ...two, sets: [...two.sets, mk(at(12, 23))] };
    const [a, b] = [rewards(two, NOW), rewards(three, NOW)];
    expect(a.week[0]).toMatchObject({ title: 'Entrena 3 días', done: 2, complete: false });
    expect(gained(a, b).challenges.map((c) => c.title)).toEqual(['Entrena 3 días']);
    expect(b.coins - a.coins).toBe(40);
    const four = rewards({ ...three, sets: [...three.sets, mk(at(12, 23, 19))] }, NOW);
    expect(four.coins).toBe(b.coins);
    expect(four.coins).toBe(four.earned.reduce((t, c) => t + c.coins, 0));
  });
  it('la modalidad nueva se compara con todo lo anterior', () => {
    let t = NOW;
    while (!weekChallenges(book([]), t).some((c) => c.title.includes('nueva'))) t += 7 * 864e5;
    const start = weekStart(t);
    const done = (...sets: SetEntry[]) => weekChallenges(book(sets), t)[2]!.done;
    const old = mk(start - 5 * 864e5);
    expect(done(old, mk(start + 36e5))).toBe(0);
    expect(done(old, mk(start + 36e5, 'press_banca', 'cerrado'))).toBe(1);
    expect(done(mk(start + 36e5))).toBe(0);
  });
  it('un reloj adelantado no regala nada', () => {
    expect(rewards(book([mk(at(12, 28)), mk(at(12, 29)), mk(at(12, 30))]), NOW)).toMatchObject({ xp: 0, coins: 0, streak: 0 });
  });
});

describe('racha semanal', () => {
  const week = (monday: number, days = 2) => Array.from({ length: days }, (_, i) => mk(at(12, monday + i * 2)));
  it('cuenta semanas seguidas de 2 días; la semana en curso no la rompe', () => {
    expect(rewards(book([...week(7), ...week(14)]), NOW).streak).toBe(2);
    expect(rewards(book([...week(7), ...week(14), ...week(21)]), NOW).streak).toBe(3);
    expect(rewards(book([...week(7), ...week(14, 1)]), NOW).streak).toBe(0);
    expect(rewards(book([]), NOW).streak).toBe(0);
  });
});

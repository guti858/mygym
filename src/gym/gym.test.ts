import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { emptyLogbook, exportLogbook, mergeLogbooks, readLogbook, type Logbook, type SetEntry } from '../logbook/model';
import { rewards } from '../logbook/rewards';
import { PALETTES, type ThemeId } from '../scene/palette';
import { FINISHES, FINISH_SLOTS, scenePalette } from './finishes';
import { balance, buy, equipped } from './shop';

const THEMES: ThemeId[] = ['oscuro', 'claro', 'terminal'];

/** Distancia perceptual (OKLab × 100). */
function distance(a: string, b: string): number {
  const lab = (hex: string) => {
    const { r, g, b: bl } = new Color(hex);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const [x, y] = [lab(a), lab(b)];
  return 100 * Math.hypot(...x.map((v, i) => v - y[i]!));
}

describe('acabados', () => {
  it('no cambian las señales de técnica ni los colores de zona', () => {
    for (const theme of THEMES) {
      for (const f of FINISHES) {
        const p = scenePalette(theme, { [f.slot]: f.id });
        const base = PALETTES[theme];
        for (const k of ['status', 'muscle', 'zone', 'zoneAccent', 'anatomy', 'bg', 'label'] as const) expect(p[k]).toBe(base[k]);
        expect(p, `${theme} ${f.id}`).not.toEqual(base);
      }
    }
  });
  it('los discos se distinguen entre sí en cualquier acabado y tema', () => {
    for (const theme of THEMES) {
      for (const f of [undefined, ...FINISHES.filter((x) => x.slot === 'discos')]) {
        const colors = Object.values(scenePalette(theme, f ? { discos: f.id } : {}).plates);
        for (let i = 0; i < colors.length; i++) for (let j = 0; j < i; j++) expect(distance(colors[i]!, colors[j]!), `${f?.id} ${colors[i]} ${colors[j]}`).toBeGreaterThan(9);
      }
    }
  });
  it('estructura y tapizado destacan sobre la base de la máquina en los tres temas', () => {
    for (const theme of THEMES) {
      for (const f of [undefined, ...FINISHES]) {
        const p = scenePalette(theme, f ? { [f.slot]: f.id } : {});
        expect(distance(p.frame, p.base), `${theme} ${f?.id}`).toBeGreaterThan(20);
        expect(distance(p.frame, p.pad), `${theme} ${f?.id}`).toBeGreaterThan(9);
      }
    }
  });
  it('la misma elección devuelve la misma paleta, y lo desconocido se ignora', () => {
    expect(scenePalette('claro', { pared: 'pared-arena' })).toBe(scenePalette('claro', { pared: 'pared-arena' }));
    expect(scenePalette('claro', { pared: 'no-existe' })).toBe(PALETTES.claro);
  });
  it('identificadores únicos y al menos tres opciones por pieza', () => {
    expect(new Set(FINISHES.map((f) => f.id)).size).toBe(FINISHES.length);
    for (const s of FINISH_SLOTS) expect(FINISHES.filter((f) => f.slot === s).length).toBeGreaterThanOrEqual(3);
  });
});

describe('tienda', () => {
  const now = new Date(2026, 11, 23, 20).getTime();
  const day = (d: number): SetEntry => ({ id: `s${d}`, at: new Date(2026, 11, d, 18).getTime(), exerciseId: 'press_banca', variantId: 'medio', kg: 60, unit: 'total', reps: 8 });
  const rich: Logbook = { ...emptyLogbook(), sets: [1, 2, 3, 7, 8, 9, 14, 15, 16, 21, 22, 23].map(day) };

  it('compra, descuenta y pone el acabado; no se puede comprar dos veces', () => {
    const coins = rewards(rich, now).coins;
    expect(balance(rich, now)).toBe(coins);
    const b = buy(rich, 'pared-arena', now)!;
    expect(balance(b, now)).toBe(coins - 80);
    expect(equipped(b)).toEqual({ pared: 'pared-arena' });
    expect(buy(b, 'pared-arena', now)).toBeNull();
    expect(buy(b, 'no-existe', now)).toBeNull();
  });
  it('sin monedas suficientes no se compra', () => {
    expect(buy(emptyLogbook(), 'pared-arena', now)).toBeNull();
  });
  it('borrar series no deja el saldo negativo ni quita lo comprado', () => {
    const b = { ...buy(rich, 'estructura-blanca', now)!, sets: [] };
    expect(balance(b, now)).toBe(0);
    expect(equipped(b)).toEqual({ estructura: 'estructura-blanca' });
  });
  it('solo se pone lo comprado y en su pieza', () => {
    expect(equipped({ ...rich, finishes: { pared: 'pared-arena' } })).toEqual({});
    expect(equipped({ ...buy(rich, 'pared-arena', now)!, finishes: { suelo: 'pared-arena' } })).toEqual({});
  });
  it('viaja en la copia de seguridad sin duplicar compras', () => {
    const b = buy(rich, 'pared-arena', now)!;
    const read = readLogbook(exportLogbook(b))!;
    expect(read).toEqual({ book: b, dropped: 0 });
    const merged = mergeLogbooks(b, read.book).book;
    expect(merged.purchases).toEqual(b.purchases);
    expect(mergeLogbooks(emptyLogbook(), b).book.finishes).toEqual({ pared: 'pared-arena' });
  });
  it('un cuaderno anterior a la tienda se lee sin pérdidas', () => {
    expect(readLogbook(JSON.stringify({ version: 1, sets: [], exercises: [] }))).toEqual({ book: emptyLogbook(), dropped: 0 });
  });
});

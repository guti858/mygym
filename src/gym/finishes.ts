import { PLATES } from '../engine/load';
import { deriveOnce, mixHex, PALETTES, type ScenePalette, type ThemeId } from '../scene/palette';

/**
 * Acabados del gimnasio (la tienda). Solo cambian colores: la luz horneada, la geometría y las
 * señales de técnica (estados, músculos y zonas) son siempre las mismas.
 */

export type FinishSlot = 'pared' | 'suelo' | 'estructura' | 'tapizado' | 'discos';
export const FINISH_SLOTS: readonly FinishSlot[] = ['pared', 'suelo', 'estructura', 'tapizado', 'discos'];
export const SLOT_LABEL: Record<FinishSlot, string> = { pared: 'Paredes', suelo: 'Suelo', estructura: 'Estructura', tapizado: 'Tapizados', discos: 'Discos' };

type Tone = readonly [oscuro: string, claro: string];

export interface Finish {
  id: string;
  slot: FinishSlot;
  name: string;
  /** Monedas. */
  price: number;
  /** Color principal (y secundario: zócalo de la pared) en los temas oscuro y claro. */
  tone: Tone;
  low?: Tone;
  /** Discos: color de cada peso. */
  plate?: (kg: number, base: string) => string;
}

const NEON: Readonly<Record<number, string>> = { 25: '#ff2d55', 20: '#1f8bff', 15: '#ffe600', 10: '#19e68c', 5: '#ffffff', 2.5: '#2b2f36', 1.25: '#a9b4c2' };

export const FINISHES: readonly Finish[] = [
  { id: 'pared-arena', slot: 'pared', name: 'Arena', price: 80, tone: ['#4d4231', '#e6d6b8'], low: ['#372f23', '#cbb792'] },
  { id: 'pared-bosque', slot: 'pared', name: 'Verde bosque', price: 120, tone: ['#21402f', '#a9c4b0'], low: ['#172c21', '#86a591'] },
  { id: 'pared-noche', slot: 'pared', name: 'Azul noche', price: 120, tone: ['#1d3054', '#a9bad6'], low: ['#15223c', '#8498ba'] },
  { id: 'pared-ladrillo', slot: 'pared', name: 'Ladrillo', price: 200, tone: ['#54302a', '#cf9a86'], low: ['#3a211d', '#b07a66'] },
  { id: 'suelo-pizarra', slot: 'suelo', name: 'Pizarra azul', price: 80, tone: ['#1d2c40', '#93a8c0'] },
  { id: 'suelo-terracota', slot: 'suelo', name: 'Terracota', price: 120, tone: ['#4a2c22', '#c79683'] },
  { id: 'suelo-roble', slot: 'suelo', name: 'Roble', price: 200, tone: ['#54402c', '#cdab82'] },
  { id: 'estructura-blanca', slot: 'estructura', name: 'Blanca', price: 100, tone: ['#d9dee5', '#f4f5f7'] },
  { id: 'estructura-roja', slot: 'estructura', name: 'Roja', price: 140, tone: ['#cb4540', '#c63a35'] },
  { id: 'estructura-azul', slot: 'estructura', name: 'Azul', price: 140, tone: ['#4680d6', '#2f6cc4'] },
  { id: 'estructura-dorada', slot: 'estructura', name: 'Dorada', price: 300, tone: ['#cfa64e', '#bd9238'] },
  { id: 'tapizado-azul', slot: 'tapizado', name: 'Azul', price: 80, tone: ['#24508f', '#285aa3'] },
  { id: 'tapizado-verde', slot: 'tapizado', name: 'Verde', price: 80, tone: ['#24633f', '#2b7349'] },
  { id: 'tapizado-rojo', slot: 'tapizado', name: 'Rojo', price: 100, tone: ['#8f2b2b', '#a13030'] },
  { id: 'tapizado-cuero', slot: 'tapizado', name: 'Cuero', price: 180, tone: ['#83502d', '#935a33'] },
  { id: 'discos-mate', slot: 'discos', name: 'Mate', price: 80, tone: ['#9c2536', '#9c2536'], plate: (_, base) => mixHex(base, '#22252a', 0.3) },
  { id: 'discos-pastel', slot: 'discos', name: 'Pastel', price: 120, tone: ['#e47685', '#e47685'], plate: (_, base) => mixHex(base, '#ffffff', 0.32) },
  { id: 'discos-neon', slot: 'discos', name: 'Neón', price: 180, tone: ['#ff2d55', '#ff2d55'], plate: (kg, base) => NEON[kg] ?? base },
];

/** Acabado elegido por pieza; sin entrada, el de serie. */
export type Finishes = Partial<Record<FinishSlot, string>>;

export const finishById = (id: string | undefined): Finish | undefined => FINISHES.find((f) => f.id === id);

/** El tema terminal es de fósforo verde: el acabado solo lo tiñe. */
const TERMINAL_TINT = 0.4;

/** Color con el que se ve un acabado en un tema. `of`: color de serie de esa pieza. */
function toned(theme: ThemeId, tone: Tone, of: string): string {
  return theme === 'oscuro' ? tone[0] : theme === 'claro' ? tone[1] : mixHex(of, tone[0], TERMINAL_TINT);
}

/** Muestra de una pieza (fondo CSS): el color del acabado o, sin él, el de serie; en los discos, los cuatro mayores. */
export function swatch(theme: ThemeId, slot: FinishSlot, finish?: Finish): string {
  const p = scenePalette(theme, finish ? { [slot]: finish.id } : {});
  if (slot === 'discos') {
    const stops = [25, 20, 15, 10].map((kg, i) => `${p.plates[kg]} ${i * 25}% ${(i + 1) * 25}%`);
    return `linear-gradient(90deg, ${stops.join(', ')})`;
  }
  return { pared: p.room.wall, suelo: p.room.floorA, estructura: p.frame, tapizado: p.pad }[slot];
}

/** Paleta del tema con los acabados puestos. Los identificadores desconocidos se ignoran. */
export function scenePalette(theme: ThemeId, finishes: Finishes = {}): ScenePalette {
  const base = PALETTES[theme];
  const chosen = FINISH_SLOTS.map((s) => finishById(finishes[s])).filter((f) => f !== undefined && finishes[f.slot] === f.id) as Finish[];
  if (chosen.length === 0) return base;
  return deriveOnce(base, `acabados:${chosen.map((f) => f.id).join()}`, () => {
    const p: ScenePalette = { ...base, room: { ...base.room } };
    for (const f of chosen) {
      if (f.slot === 'pared') {
        p.room.wall = toned(theme, f.tone, base.room.wall);
        p.room.wallLow = toned(theme, f.low ?? f.tone, base.room.wallLow);
      } else if (f.slot === 'suelo') {
        p.room.floorA = toned(theme, f.tone, base.room.floorA);
        p.room.floorB = mixHex(p.room.floorA, '#ffffff', 0.05);
      } else if (f.slot === 'estructura') p.frame = toned(theme, f.tone, base.frame);
      else if (f.slot === 'tapizado') p.pad = toned(theme, f.tone, base.pad);
      else p.plates = Object.fromEntries(PLATES.map((s) => [s.kg, f.plate!(s.kg, s.color)]));
    }
    return p;
  });
}

export const finishesKey = (f: Finishes = {}): string => FINISH_SLOTS.map((s) => f[s] ?? '').join();

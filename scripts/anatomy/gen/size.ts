import { Quaternion, Vector3 } from 'three';
import type { AnatomyModel } from '../../../src/anatomy/model';
import { computeSegments, DEFAULT_ANTHRO, type Sex } from '../../../src/engine/anthropometry';
import { MODEL_BODY } from './skeleton';

/**
 * Mide la piel del modelo en reposo como se mediría a una persona: contorno con cinta (envolvente
 * convexa del corte: la cinta no entra en los huecos), anchura, fondo y masa por volumen.
 */

export interface Size {
  /** Contorno con cinta, anchura y fondo (cm); `front` y `back`, la z de la piel (cm). */
  girth: number;
  width: number;
  depth: number;
  front: number;
  back: number;
  /** x máxima (cm). */
  right: number;
}
export type SizeName = 'cuello' | 'hombros' | 'pecho' | 'cintura' | 'cadera' | 'muslo' | 'rodilla' | 'gemelo' | 'tobillo' | 'brazo' | 'antebrazo';

/**
 * Rangos creíbles para la talla y el peso del modelo (hombre 175 cm y 75 kg; mujer 163 cm y 60 kg,
 * complexión de alguien que entrena): [mín, máx] en cm. Orientativos: parten de medias de ANSUR II,
 * bajadas al peso del modelo (la media de esa encuesta pesa unos 10 kg más).
 */
export const RANGES: Record<Sex, Partial<Record<SizeName, { girth?: readonly [number, number]; width?: readonly [number, number]; depth?: readonly [number, number] }>>> = {
  M: {
    cuello: { girth: [36, 40] },
    hombros: { width: [46, 51] },
    pecho: { girth: [96, 104], width: [30, 36], depth: [22.5, 26] },
    cintura: { girth: [78, 86], width: [27, 31], depth: [19.5, 23] },
    cadera: { girth: [94, 101], width: [32.5, 36], depth: [22, 25.5] },
    muslo: { girth: [54, 60] },
    rodilla: { girth: [35, 40] },
    gemelo: { girth: [35.5, 39.5] },
    tobillo: { girth: [21, 25] },
    brazo: { girth: [29, 34] },
    antebrazo: { girth: [26, 29.5] },
  },
  F: {
    cuello: { girth: [30, 34] },
    hombros: { width: [40, 45] },
    pecho: { girth: [85, 93], width: [26, 31], depth: [22, 25.5] },
    cintura: { girth: [67, 75], width: [23, 27], depth: [17.5, 21] },
    cadera: { girth: [93, 100], width: [33, 36.5], depth: [21, 24.5] },
    muslo: { girth: [53, 59] },
    rodilla: { girth: [33.5, 38] },
    gemelo: { girth: [33.5, 37.5] },
    tobillo: { girth: [20, 24] },
    brazo: { girth: [25, 29] },
    antebrazo: { girth: [22.5, 25.5] },
  },
};

type P2 = readonly [number, number];

function hull(pts: readonly P2[]): P2[] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (it: readonly P2[]) => {
    const h: P2[] = [];
    for (const p of it) {
      while (h.length > 1) {
        const [a, b] = [h[h.length - 2]!, h[h.length - 1]!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        h.pop();
      }
      h.push(p);
    }
    return h.slice(0, -1);
  };
  return [...half(s), ...half([...s].reverse())];
}

/** Contornos cerrados del corte de la malla con y = h. */
function loops(P: Float32Array, I: ArrayLike<number>, h: number): P2[][] {
  const segs: Array<[P2, P2]> = [];
  for (let t = 0; t < I.length; t += 3) {
    const pts: P2[] = [];
    for (let k = 0; k < 3; k++) {
      const a = I[t + k]! * 3;
      const b = I[t + ((k + 1) % 3)]! * 3;
      const da = P[a + 1]! - h;
      const db = P[b + 1]! - h;
      if (da * db < 0) {
        const s = da / (da - db);
        pts.push([P[a]! + (P[b]! - P[a]!) * s, P[a + 2]! + (P[b + 2]! - P[a + 2]!) * s]);
      }
    }
    if (pts.length === 2) segs.push([pts[0]!, pts[1]!]);
  }
  const key = (p: P2) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`;
  const adj = new Map<string, number[]>();
  segs.forEach((s, i) => s.forEach((p) => adj.set(key(p), [...(adj.get(key(p)) ?? []), i])));
  const used = new Set<number>();
  const out: P2[][] = [];
  segs.forEach((s, i0) => {
    if (used.has(i0)) return;
    used.add(i0);
    const loop: P2[] = [s[0], s[1]];
    for (let end = key(s[1]); ; ) {
      const j = (adj.get(end) ?? []).find((n) => !used.has(n));
      if (j === undefined) break;
      used.add(j);
      const far = key(segs[j]![0]) === end ? segs[j]![1] : segs[j]![0];
      loop.push(far);
      end = key(far);
    }
    if (loop.length > 8) out.push(loop);
  });
  return out;
}

const inside = (poly: readonly P2[], x: number, z: number) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};

export function bodySize(model: AnatomyModel, sex: Sex) {
  const P0 = model.skin.getAttribute('position').array as Float32Array;
  const I = model.skin.getIndex()!.array;
  const L = model.manifest.landmarks;
  const H = computeSegments({ ...DEFAULT_ANTHRO, ...MODEL_BODY[sex], sex }).H;

  const at = (P: Float32Array, h: number, x: number, z: number): Size => {
    const poly = hull(loops(P, I, h).find((l) => inside(l, x, z)) ?? []);
    const xs = poly.map((p) => p[0]);
    const zs = poly.map((p) => p[1]);
    const per = poly.reduce((s, p, i) => s + Math.hypot(p[0] - poly[(i + 1) % poly.length]![0], p[1] - poly[(i + 1) % poly.length]![1]), 0);
    const r = (v: number) => Math.round(v * 1000) / 10;
    return { girth: r(per), width: r(Math.max(...xs) - Math.min(...xs)), depth: r(Math.max(...zs) - Math.min(...zs)), front: r(Math.max(...zs)), back: r(Math.min(...zs)), right: r(Math.max(...xs)) };
  };
  const trunk = (y: number) => at(P0, y, 0, 0);
  /** Corte perpendicular a un segmento, a la fracción t entre dos puntos. */
  const limbCut = (a: readonly number[], b: readonly number[], t: number): { size: Size; x: number } => {
    const A = new Vector3(a[0], a[1], a[2]);
    const B = new Vector3(b[0], b[1], b[2]);
    const q = new Quaternion().setFromUnitVectors(A.clone().sub(B).normalize(), new Vector3(0, 1, 0));
    const P = new Float32Array(P0.length);
    const v = new Vector3();
    for (let i = 0; i < P.length; i += 3) v.set(P0[i]!, P0[i + 1]!, P0[i + 2]!).applyQuaternion(q).toArray(P, i);
    const c = A.lerp(B, t).applyQuaternion(q);
    return { size: at(P, c.y, c.x, c.z), x: c.x * 100 };
  };
  const limb = (a: readonly number[], b: readonly number[], t: number) => limbCut(a, b, t).size;
  const c7 = L.c7![1]!;
  const hip = L.hjc![1]!;
  const pick = (ys: readonly number[], best: (a: Size, b: Size) => boolean) => ys.map(trunk).reduce((a, b) => (best(b, a) ? b : a));
  const range = (a: number, b: number) => Array.from({ length: 9 }, (_, i) => a + ((b - a) * i) / 8);

  // Hombros (bideltoideo, con los brazos caídos): centro del hombro más el grosor lateral del deltoides.
  const delt = limbCut(L.gh!, L.elbow!, 0.18);
  const shoulders = 2 * (L.gh![0]! * 100 + delt.size.right - delt.x);

  // Volumen encerrado por la piel, con manos y pies (fuera de la malla) como fracción de la masa.
  let vol = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t]! * 3, I[t + 1]! * 3, I[t + 2]! * 3];
    vol += (P0[a]! * (P0[b + 1]! * P0[c + 2]! - P0[b + 2]! * P0[c + 1]!) - P0[a + 1]! * (P0[b]! * P0[c + 2]! - P0[b + 2]! * P0[c]!) + P0[a + 2]! * (P0[b]! * P0[c + 1]! - P0[b + 1]! * P0[c]!)) / 6;
  }
  return {
    sizes: {
      cuello: trunk(c7 + 0.035 * H),
      hombros: { girth: 0, right: 0, width: Math.round(shoulders * 10) / 10, depth: 0, front: 0, back: 0 },
      // Pecho por debajo de la axila, a la altura del pezón; cintura, la más estrecha; cadera, la de más contorno.
      pecho: trunk(c7 - 0.105 * H),
      cintura: pick(range(hip + 0.09 * H, hip + 0.15 * H), (a, b) => a.girth < b.girth),
      cadera: pick(range(hip - 0.035 * H, hip + 0.03 * H), (a, b) => a.girth > b.girth),
      muslo: limb(L.hjc!, L.knee!, 0.36),
      rodilla: limb(L.hjc!, L.knee!, 1),
      gemelo: limb(L.knee!, L.ankle!, 0.3),
      tobillo: limb(L.knee!, L.ankle!, 0.88),
      brazo: limb(L.gh!, L.elbow!, 0.6),
      antebrazo: limb(L.elbow!, L.wrist!, 0.25),
    } satisfies Record<SizeName, Size>,
    /** Perfil del vientre: lo más adelantado del tronco entre la cadera y las costillas (z, cm). */
    belly: Math.max(...range(hip + 0.03 * H, hip + 0.14 * H).map((y) => trunk(y).front)),
    massKg: Math.round(((vol * 1010) / 0.96) * 10) / 10,
    trunk,
  };
}

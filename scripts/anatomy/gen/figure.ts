import type { Limb, Skeleton } from './skeleton';
import { add, clamp, dot, ellipsoid, norm, roundCone, scale, smin, smoothstep, sub, type Field, type Shape, type V3 } from './sdf';

/**
 * Figura exterior: el cuerpo tal como se ve (piel lisa) y la ropa. No sale de los músculos: se
 * esculpe con secciones medidas (anchos y fondos en cm a cada altura), así las proporciones se
 * controlan directamente. Los músculos se ajustan después por dentro de esta superficie (`fitInside`).
 *
 * Las cotas valen para el cuerpo de referencia de cada sexo (MODEL_BODY); el rig las escala al usuario.
 * Todo es simétrico: solo se describe el lado izquierdo (+X).
 */

/** Sección del tronco (cm): altura, semiancho, frente (z), espalda (z). */
type TrunkRow = readonly [y: number, half: number, front: number, back: number];
/** Sección de un miembro: fracción del segmento y radios lateral, medial, anterior y posterior (cm). */
type LimbRow = readonly [t: number, lat: number, med: number, ant: number, post: number];

interface Shape2D {
  trunk: readonly TrunkRow[];
  arm: readonly LimbRow[];
  forearm: readonly LimbRow[];
  thigh: readonly LimbRow[];
  shank: readonly LimbRow[];
  /** Relieves del tronco: centro y semiejes (cm). */
  bumps: ReadonlyArray<readonly [V3, V3]>;
  neck: readonly [number, number];
  /** Altura de la entrepierna (cm). */
  crotch: number;
}

const MALE: Shape2D = {
  trunk: [
    [81, 9, 3.5, -6.5],
    [86, 15.2, 7.8, -10],
    [90, 16.5, 9.2, -11.4],
    [95, 16.4, 10, -11.8],
    [100, 15.7, 10.3, -11],
    [105, 14.9, 10.4, -9.9],
    [111, 14.5, 10.6, -9.6],
    [117, 15.2, 11.2, -10.1],
    [122, 16.4, 11.9, -10.9],
    [127, 17.4, 12.6, -11.5],
    [131.5, 17.5, 12.5, -11.8],
    [135, 16.6, 11.2, -11.7],
    [139, 13.4, 8, -10.9],
    [142.5, 8.6, 4.2, -9.7],
    [146, 5, 1.8, -8],
  ],
  arm: [
    [-0.13, 3.8, 3.6, 3.8, 3.8],
    [0, 5.7, 4.6, 5.3, 5.3],
    [0.18, 6, 4.8, 5.5, 5.6],
    [0.4, 5.1, 4.7, 5.1, 5.2],
    [0.6, 4.7, 4.8, 5.2, 5.2],
    [0.8, 4.3, 4.4, 4.5, 4.6],
    [1, 4.3, 4.3, 3.9, 4.1],
  ],
  forearm: [
    [0, 4.3, 4.3, 3.9, 4.1],
    [0.22, 4.7, 4.5, 4.3, 4.3],
    [0.45, 4.1, 3.9, 3.8, 3.8],
    [0.75, 3.1, 3, 2.7, 2.7],
    [1, 2.9, 2.8, 2.2, 2.2],
  ],
  thigh: [
    [-0.16, 5.6, 5, 5.4, 6],
    [0, 8.2, 6.8, 8.4, 9],
    [0.15, 8.9, 8.1, 9.1, 9.6],
    [0.3, 9.1, 8.3, 9.3, 9.3],
    [0.5, 8.4, 7.7, 8.8, 8.2],
    [0.7, 7.1, 7, 7.6, 6.9],
    [0.85, 6.1, 6.3, 6.6, 6.1],
    [1, 5.8, 5.9, 6.1, 5.7],
  ],
  shank: [
    [0, 5.8, 5.9, 6.1, 5.7],
    [0.12, 5.6, 5.7, 5.3, 6.3],
    [0.3, 5.7, 6, 4.7, 7.4],
    [0.5, 4.9, 5, 4.3, 6.4],
    [0.7, 3.9, 3.9, 3.9, 4.8],
    [0.88, 3.4, 3.5, 3.6, 3.9],
    [1, 3.6, 3.7, 4, 4.3],
  ],
  bumps: [
    [[7.8, 129.5, 5.6], [8.2, 7, 6.9]], // pectoral
    [[7.4, 90.5, -6.6], [8, 9.4, 6.8]], // glúteo
  ],
  neck: [5.9, 5.6],
  crotch: 82.5,
};

const FEMALE: Shape2D = {
  trunk: [
    [75, 8.5, 3, -6],
    [80, 15.8, 7, -9.6],
    [84, 17.4, 8.4, -11],
    [88, 17.4, 9, -11.3],
    [93, 15.9, 9.3, -10.3],
    [98, 13.7, 9.2, -9.1],
    [103, 12.4, 9, -8.7],
    [108, 12.6, 9.2, -9.1],
    [113, 13.5, 9.6, -9.8],
    [118, 14.3, 10, -10.4],
    [122.5, 14.3, 10.5, -10.9],
    [126, 13.6, 9, -10.8],
    [129.5, 11.2, 6.8, -10.1],
    [132.5, 7.8, 3.6, -9],
    [136, 4.2, 1.4, -7.4],
  ],
  arm: [
    [-0.13, 3.3, 3.2, 3.3, 3.3],
    [0, 4.8, 4.1, 4.6, 4.6],
    [0.18, 5, 4.3, 4.7, 4.8],
    [0.4, 4.4, 4.2, 4.4, 4.5],
    [0.6, 4.1, 4.2, 4.4, 4.5],
    [0.8, 3.8, 3.9, 3.9, 4],
    [1, 3.8, 3.8, 3.4, 3.6],
  ],
  forearm: [
    [0, 3.8, 3.8, 3.4, 3.6],
    [0.22, 4, 3.9, 3.7, 3.7],
    [0.45, 3.5, 3.4, 3.3, 3.3],
    [0.75, 2.7, 2.6, 2.4, 2.4],
    [1, 2.5, 2.5, 1.9, 1.9],
  ],
  thigh: [
    [-0.16, 5.8, 5, 5.2, 5.8],
    [0, 8.6, 6.8, 8.2, 8.8],
    [0.15, 9.2, 8, 8.9, 9.4],
    [0.3, 9.2, 8.1, 9, 9.1],
    [0.5, 8.1, 7.5, 8.4, 8],
    [0.7, 6.7, 6.7, 7.1, 6.6],
    [0.85, 5.8, 6, 6.2, 5.8],
    [1, 5.5, 5.6, 5.7, 5.4],
  ],
  shank: [
    [0, 5.5, 5.6, 5.7, 5.4],
    [0.12, 5.3, 5.4, 5, 6],
    [0.3, 5.4, 5.7, 4.5, 7],
    [0.5, 4.6, 4.7, 4.1, 6],
    [0.7, 3.6, 3.7, 3.7, 4.5],
    [0.88, 3.2, 3.3, 3.4, 3.7],
    [1, 3.4, 3.5, 3.8, 4.1],
  ],
  bumps: [
    [[6.9, 118.2, 7], [6, 5.8, 5.9]], // pecho
    [[7.4, 84.5, -6.2], [8, 9, 6.7]], // glúteo
  ],
  neck: [4.8, 4.5],
  crotch: 76.5,
};

/** Interpolación cúbica (Catmull-Rom no uniforme) de una tabla ordenada por su primera columna. */
function table(rows: ReadonlyArray<readonly number[]>): (t: number, out: number[]) => void {
  const n = rows.length;
  const slope = rows.map((r, i) => {
    const a = rows[Math.max(0, i - 1)]!;
    const b = rows[Math.min(n - 1, i + 1)]!;
    return r.map((_, k) => (b[k]! - a[k]!) / (b[0]! - a[0]!));
  });
  return (t0, out) => {
    const t = clamp(t0, rows[0]![0]!, rows[n - 1]![0]!);
    let i = 0;
    while (i < n - 2 && t > rows[i + 1]![0]!) i++;
    const a = rows[i]!;
    const b = rows[i + 1]!;
    const h = b[0]! - a[0]!;
    const u = (t - a[0]!) / h;
    const u2 = u * u;
    const u3 = u2 * u;
    for (let k = 1; k < a.length; k++) {
      out[k - 1] = (2 * u3 - 3 * u2 + 1) * a[k]! + (u3 - 2 * u2 + u) * h * slope[i]![k]! + (3 * u2 - 2 * u3) * b[k]! + (u3 - u2) * h * slope[i + 1]![k]!;
    }
  };
}

/** Distancia radial (cm) a una superelipse centrada de semiejes a, b. */
function superDist(u: number, v: number, a: number, b: number, n: number): number {
  const r = (Math.abs(u / a) ** n + Math.abs(v / b) ** n) ** (1 / n);
  if (r < 1e-3) return -Math.min(a, b);
  const p = Math.hypot(u, v);
  // Hacia dentro no pasa del semieje menor (la distancia radial exagera en el centro).
  return Math.max(p * (1 - 1 / r), -Math.min(a, b));
}

function limbField(l: Limb, rows: readonly LimbRow[]): (p: V3) => number {
  const at = table(rows);
  const L = Math.hypot(...sub(l.b, l.a)) * 100;
  const s = [0, 0, 0, 0];
  const t0 = rows[0]![0];
  const t1 = rows[rows.length - 1]![0];
  return (p) => {
    const q = sub(p, l.a);
    const t = (dot(q, l.axis) * 100) / L;
    at(t, s);
    const u = dot(q, l.lat) * 100;
    const v = dot(q, l.ant) * 100;
    const d = superDist(u, v, u > 0 ? s[0]! : s[1]!, v > 0 ? s[2]! : s[3]!, 2.15);
    const over = Math.max(t0 - t, t - t1, 0) * L;
    return over > 0 ? Math.hypot(Math.max(d + 1, 0), over) - 1 : d;
  };
}

export interface Garment {
  /** Región de color; `field` es la tela entera, sin bordes: la malla se corta por `edge` = 0. */
  group: 'camiseta' | 'pantalon' | 'calcetin';
  name: string;
  field: Field;
  /** Negativo donde la prenda cubre la piel, en distancia (m) al borde más cercano (bajo, puño, escote...). */
  edge: Field;
}

export interface Figure {
  /** Piel completa (para la vista de músculos y las medidas). */
  body: Field;
  garments: Garment[];
}

export function buildFigure(sk: Skeleton): Figure {
  const { L, p, limbs } = sk;
  const F = sk.sex === 'F';
  const S = F ? FEMALE : MALE;
  const row = table(S.trunk);
  const sec = [0, 0, 0];
  const yLo = S.trunk[0]![0];
  const yHi = S.trunk[S.trunk.length - 1]![0];
  const upper = limbField(limbs.humerus, S.arm);
  const fore = limbField(limbs.forearm, S.forearm);
  const thigh = limbField(limbs.thigh, S.thigh);
  const shank = limbField(limbs.shank, S.shank);
  const m = (v: V3): V3 => scale(v, 0.01);
  const cm = (s: Shape) => (q: V3) => s.f(q[0], q[1], q[2]) * 100;

  const headC = p.headC!;
  const c7 = L.c7!;
  const neck = cm(roundCone([0, c7[1] - 0.02, c7[2] + 0.05], [0, headC[1] - 0.055, headC[2] + 0.002], S.neck[0] / 100, S.neck[1] / 100));
  // Trapecio: de la nuca al acromion.
  const trap = cm(roundCone([0.018, c7[1] + 0.012, c7[2] + 0.03], add(p.acromion!, [-0.004, F ? -0.022 : -0.028, -0.004]), F ? 0.032 : 0.042, F ? 0.027 : 0.034));
  const bumps = S.bumps.map(([c, r]) => cm(ellipsoid(m(c), m(r))));
  const head = headField(sk);

  /** Tronco sin relieves; bajo la ropa no se marca el surco de la columna (`spine` = 0). */
  const trunkAt = (q: V3, spine = 1): number => {
    const y = q[1] * 100;
    row(y, sec);
    const [w, f, b] = sec as [number, number, number];
    const mid = (f + b) / 2;
    // El punto más ancho va algo por delante del centro; surco de la columna en la espalda.
    const x = q[0] * 100;
    const v = q[2] * 100 - mid;
    const groove = spine && v < 0 ? 0.9 * Math.exp(-((x / 1.7) ** 2)) * smoothstep(yLo + 12, yLo + 22, y) * (1 - smoothstep(yHi - 14, yHi - 6, y)) : 0;
    const d = superDist(x, v, w, (f - b) / 2, 2.45) + groove;
    const over = Math.max(yLo - y, y - yHi, 0);
    return over > 0 ? Math.hypot(Math.max(d + 2, 0), over) - 2 : d;
  };
  const torso = (q: V3, k = 1): number => {
    let d = trunkAt(q, k > 1 ? 0 : 1);
    for (const b of bumps) d = smin(d, b(q), 3.2 * k);
    d = smin(d, trap(q), 4 * k);
    return d;
  };
  const at = (x: number, y: number, z: number): V3 => [Math.abs(x), y, z];
  const armD = (q: V3) => smin(upper(q), fore(q), 0.5);
  const legD = (q: V3) => smin(thigh(q), shank(q), 0.5);

  const bodyCm = (q: V3): number => {
    let d = torso(q);
    d = smin(d, neck(q), 3);
    d = smin(d, armD(q), 2.6);
    d = smin(d, legD(q), 3);
    return smin(d, head(q), 1.6);
  };
  const body: Field = (x, y, z) => bodyCm(at(x, y, z)) / 100;

  // --- Ropa. Cada prenda es el cuerpo suavizado más la holgura; los bordes se cortan sobre la malla.
  const hem = (S.crotch + (F ? 11 : 9)) / 100; // bajo de la camiseta
  const waistband = hem + 0.035;
  const tOf = (l: Limb, q: V3) => dot(sub(q, l.a), l.axis) / Math.hypot(...sub(l.b, l.a));
  const armLen = Math.hypot(...sub(limbs.humerus.b, limbs.humerus.a)) * 100;
  const thighLen = Math.hypot(...sub(limbs.thigh.b, limbs.thigh.a)) * 100;
  const shankLen = Math.hypot(...sub(limbs.shank.b, limbs.shank.a)) * 100;
  const sleeve = F ? 0.4 : 0.55;
  // Escote redondo: plano inclinado (más bajo delante) que solo corta cerca del cuello.
  const nk = norm([0, 1, F ? 0.6 : 0.48]);
  const nkO: V3 = [0, c7[1] + (F ? -0.012 : -0.008), c7[2] + 0.02];
  const neckCut = (q: V3) => dot(sub(q, nkO), nk) * 100 - 2.2 * Math.max(0, Math.hypot(q[0], (q[2] - c7[2] - 0.05) * 0.85) * 100 - (F ? 7.4 : 7.2));
  const shirtCm = (q: V3): number => {
    const t = tOf(limbs.humerus, q);
    // Holgura: ceñida en pecho y hombros, suelta hacia el bajo y la bocamanga.
    const h = (q[1] - hem) * 100;
    const ease = (F ? 0.5 : 0.8) + (F ? 0.8 : 1.9) * smoothstep(-2, 12, h) * (1 - smoothstep(18, 36, h)) + (F ? 0.4 : 0.5) * (1 - smoothstep(0, 10, h));
    const slv = (F ? 0.5 : 0.8) + (F ? 0.4 : 1) * smoothstep(0.1, sleeve, t);
    let d = torso(q, 1.8) - ease;
    d = smin(d, neck(q) - 0.45, 3.2);
    d = smin(d, upper(q) - slv, 3.6);
    d = smin(d, thigh(q) - (F ? 0.8 : 1.5), 3);
    return d;
  };
  /** Bordes de la camiseta; el puño solo corta el brazo (fuera del tronco). */
  const shirtEdge = (q: V3) => Math.max((hem - q[1]) * 100, neckCut(q), armD(q) < trunkAt(q) ? (tOf(limbs.humerus, q) - sleeve) * armLen : -99);

  const inseam = (q: V3, ease: number) => {
    // Dos perneras: por debajo de la entrepierna no se funden en la línea media.
    const y = q[1] * 100;
    const gap = 0.25 * smoothstep(S.crotch + 1, S.crotch - 2, y);
    return Math.max(legD(q) - ease, y < S.crotch ? gap - q[0] * 100 : -9);
  };
  const shortHem = 0.66;
  const pantsCm = (q: V3): number => {
    const t = tOf(limbs.thigh, q);
    if (F) {
      // Mallas: ceñidas, hasta media pantorrilla baja.
      return smin(torso(q, 1.3) - 0.35, inseam(q, 0.3), 3);
    }
    const ease = 0.9 + 1.5 * smoothstep(0.1, shortHem, t);
    return smin(torso(q, 1.8) - 0.6, inseam(q, ease), 3.5);
  };
  const pantsEdge = (q: V3) => {
    // La mano cae a la altura del muslo: el brazo no cuenta.
    if (armD(q) < Math.min(legD(q), trunkAt(q))) return 99;
    return Math.max((q[1] - waistband) * 100, F ? (tOf(limbs.shank, q) - 0.74) * shankLen : (tOf(limbs.thigh, q) - shortHem) * thighLen);
  };
  const sockTop = F ? 0.86 : 0.76;
  const sockEdge = (q: V3) => (sockTop - tOf(limbs.shank, q)) * shankLen;
  const sockCm = (q: V3) => shank(q) - 0.3;

  const wrap = (f: (q: V3) => number): Field => (x, y, z) => f(at(x, y, z)) / 100;
  const garments: Garment[] = [
    { group: 'camiseta', name: 'Camiseta', field: wrap(shirtCm), edge: wrap(shirtEdge) },
    { group: 'pantalon', name: F ? 'Mallas' : 'Pantalón corto', field: wrap(pantsCm), edge: wrap(pantsEdge) },
    { group: 'calcetin', name: 'Calcetines', field: wrap(sockCm), edge: wrap(sockEdge) },
  ];
  return { body, garments };
}

/** Cabeza: cráneo, cara, mandíbula, nariz, labios, cejas óseas y orejas (cm, lado izquierdo). */
function headField(sk: Skeleton): (q: V3) => number {
  const F = sk.sex === 'F';
  const c = sk.p.headC!;
  const k = F ? 0.93 : 1;
  const P = (x: number, y: number, z: number): V3 => add(c, scale([x, y, z], 0.01 * k));
  const R = (x: number, y: number, z: number): V3 => scale([x, y, z], 0.01 * k);
  const cm = (s: Shape) => (q: V3) => s.f(q[0], q[1], q[2]) * 100;
  const skull = cm(ellipsoid(P(0, 2.4, -0.8), R(7.5, 8.5, 9.5)));
  const face = cm(ellipsoid(P(0, -3.4, 3.2), R(F ? 5.6 : 6.1, 8.4, 6.2)));
  const jaw = cm(ellipsoid(P(0, -7.6, 3.6), R(F ? 4.4 : 5.4, 4, 5.4)));
  const chin = cm(ellipsoid(P(0, -10.4, 7.4), R(F ? 1.7 : 2.3, 1.6, 1.7)));
  const cheek = cm(ellipsoid(P(F ? 3.7 : 4, -3, 6), R(2.2, 1.8, 2.2)));
  const brow = cm(ellipsoid(P(2.8, 2, 7.3), R(2.8, 0.9, F ? 0.7 : 1.15)));
  const bridge = cm(roundCone(P(0, 0.9, 8.7), P(0, -3.2, 10.6), (F ? 0.0055 : 0.0065) * k, (F ? 0.0068 : 0.0085) * k));
  const wing = cm(ellipsoid(P(0.95, -3.5, 9.6), R(F ? 0.6 : 0.8, 0.6, 0.9)));
  const lipU = cm(ellipsoid(P(0, -6.3, 8.9), R(2.2, 0.5, 0.9)));
  const lipL = cm(ellipsoid(P(0, -7.4, 8.7), R(1.9, 0.6, 0.95)));
  const ear = cm(ellipsoid(P(7.4, -1, -0.8), R(0.8, 3.1, 1.8), [norm([1, 0, 0.35]), norm([0, 1, -0.2]), norm([-0.35, 0.2, 1])]));
  const socket = cm(ellipsoid(P(3.1, 0.2, 10.2), R(2.1, 1.25, 1.9)));
  return (q) => {
    let d = smin(skull(q), face(q), 3);
    d = smin(d, jaw(q), 2);
    d = smin(d, chin(q), 2);
    d = smin(d, cheek(q), 2);
    d = smin(d, brow(q), 1.4);
    // Cuenca del ojo: resta suave.
    d = -smin(-d, socket(q), 1);
    d = smin(d, bridge(q), 1);
    d = smin(d, wing(q), 0.6);
    d = smin(d, lipU(q), 0.5);
    d = smin(d, lipL(q), 0.6);
    return smin(d, ear(q), 0.5);
  };
}

/**
 * Mete los vértices de una pieza interior (músculos, capa profunda) por dentro de la piel: lo que
 * asoma se comprime hacia dentro de forma suave y monótona, sin aplastar las capas entre sí.
 */
export function fitInside(P: Float32Array, body: Field, margin: number, soft = 0.016): void {
  const e = 0.002;
  for (let i = 0; i < P.length; i += 3) {
    let q: V3 = [P[i]!, P[i + 1]!, P[i + 2]!];
    const d0 = body(...q) + margin;
    if (d0 <= -soft) continue;
    // d ∈ (−soft, ∞) → (−soft, 0): exponencial con pendiente 1 en −soft.
    const target = -soft * Math.exp(-(d0 + soft) / soft);
    for (let it = 0; it < 8; it++) {
      const s = clamp(body(...q) + margin - target, -0.01, 0.01);
      if (Math.abs(s) < 1e-4) break;
      const [x, y, z] = q;
      q = sub(q, scale(norm([body(x + e, y, z) - body(x - e, y, z), body(x, y + e, z) - body(x, y - e, z), body(x, y, z + e) - body(x, y, z - e)]), s));
    }
    P.set(q, i);
  }
}

/** Pelo: capa sobre el cráneo con la línea del nacimiento dibujada alrededor de la cabeza. */
export function hairField(sk: Skeleton): Field {
  const F = sk.sex === 'F';
  const c = sk.p.headC!;
  const k = F ? 0.93 : 1;
  const P = (x: number, y: number, z: number): V3 => add(c, scale([x, y, z], 0.01 * k));
  const R = (x: number, y: number, z: number): V3 => scale([x, y, z], 0.01 * k);
  const cm = (s: Shape) => (q: V3) => s.f(q[0], q[1], q[2]) * 100;
  const skull = cm(F ? ellipsoid(P(0, 2.5, -1), R(8.1, 9.2, 10.1)) : ellipsoid(P(0, 2.9, -0.8), R(7.95, 9.3, 9.95)));
  // Volumen de delante, peinado hacia un lado.
  const quiff = cm(ellipsoid(P(0, 8.4, 4), R(5.6, 2.8, 4.6)));
  const bun = cm(ellipsoid(P(0, 5.4, -11), R(3.9, 3.7, 3.5)));
  /** Altura del nacimiento (cm sobre el centro de la cabeza) según el ángulo: 0 frente, 180 nuca. */
  const line = table(
    F
      ? [[0, 6.6], [25, 6.3], [45, 4.6], [62, 1.6], [80, 1.8], [100, 0], [125, -4.4], [180, -5.6]]
      : [[0, 6.4], [28, 6.6], [44, 5.4], [58, 2.2], [68, -1.6], [82, -1], [98, 1.4], [116, -3.2], [180, -5.6]],
  );
  const out = [0];
  return (x, y, z) => {
    const q: V3 = [Math.abs(x), y, z];
    const dx = q[0] - c[0];
    const dy = ((y - c[1]) * 100) / k;
    const dz = z - c[2] + 0.008;
    line((Math.atan2(dx, dz) * 180) / Math.PI, out);
    let d = skull(q);
    if (!F) d = smin(d, quiff(q), 2.5);
    // El borde se afina: junto al nacimiento el pelo queda pegado a la piel.
    const e = dy - out[0]!;
    d += 0.55 * Math.exp(-Math.max(e, 0) / 1.1);
    d = -smin(-d, e, 0.35);
    return (F ? smin(d, bun(q), 0.8) : d) / 100;
  };
}

/** Ojos y cejas (lado izquierdo) y labios (enteros). */
export function eyeShapes(sk: Skeleton): { sclera: Shape; iris: Shape; brow: Shape[]; lips: Shape[] } {
  const F = sk.sex === 'F';
  const k = F ? 0.93 : 1;
  const P = (x: number, y: number, z: number): V3 => add(sk.p.headC!, scale([x, y, z], 0.01 * k));
  const R = (x: number, y: number, z: number): V3 => scale([x, y, z], 0.01 * k);
  const th = (F ? 0.0022 : 0.0031) * k;
  return {
    sclera: ellipsoid(P(3.1, 0.3, 8), R(1.5, F ? 0.78 : 0.62, 0.75)),
    iris: ellipsoid(P(3, 0.3, 8.58), R(0.64, F ? 0.7 : 0.58, 0.26)),
    brow: [roundCone(P(1.6, 2.35, 9), P(3.4, 2.6, 8.7), th, th), roundCone(P(3.4, 2.6, 8.7), P(5, 1.9, 7.5), th, th * 0.6)],
    lips: [ellipsoid(P(0, -6.45, F ? 9.2 : 9.1), R(F ? 2.2 : 2.3, F ? 0.42 : 0.3, 0.85)), ellipsoid(P(0, -7.15, F ? 9.1 : 9), R(F ? 1.8 : 1.9, F ? 0.52 : 0.38, 0.85))],
  };
}

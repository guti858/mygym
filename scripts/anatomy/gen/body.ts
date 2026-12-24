import type { Skeleton } from './skeleton';
import { add, capsule, ellipsoid, mirrorX, norm, roundBox, roundCone, scale, sphere, sub, tube, Union, cross, type Field, type Shape, type V3 } from './sdf';

/**
 * Volúmenes que no son músculos superficiales (la forma exterior del cuerpo está en figure.ts):
 *  - núcleo: hueso + musculatura profunda (sobre él se apoyan los músculos y es lo que se ve entre ellos);
 *  - guantes, calzado y huesos a la vista (piezas de acabado).
 * Todo en metros, a partir del esqueleto en reposo (solo hace falta el lado izquierdo: se refleja).
 */

/** Ambos lados de una forma descrita para el lado izquierdo. */
function both(make: (m: (v: V3) => V3) => Shape | Shape[]): Shape[] {
  const id = (v: V3) => v;
  return [make(id), make(mirrorX)].flat();
}

/** Une formas con su propio acuerdo y las expone como una sola. */
export function group(shapes: readonly Shape[], k: number): Shape {
  const u = new Union(shapes, k);
  return { f: u.f, ...u.bounds };
}

/** Núcleo profundo completo (ambos lados). */
export function coreParts(sk: Skeleton): Shape[] {
  const { H, L, p } = sk;
  const F = sk.sex === 'F';
  const c7y = L.c7![1];
  const yHip = L.hjc![1];
  const w = F ? 0.88 : 1; // anchura del tórax
  const pw = F ? 1.14 : 1; // anchura de la pelvis

  // --- Tronco: tórax superior, caja costal, abdomen y pelvis con un acuerdo amplio.
  const trunk = group(
    [
      ellipsoid([0, c7y - 0.06 * H, 0.009 * H], [0.062 * H * w, 0.055 * H, 0.05 * H]),
      ellipsoid([0, c7y - 0.13 * H, 0.011 * H], [0.074 * H * w, 0.08 * H, 0.053 * H * (F ? 0.95 : 1)]),
      ellipsoid([0, yHip + 0.105 * H, 0.004 * H], [0.064 * H * (F ? 0.84 : 1), 0.07 * H, 0.044 * H * (F ? 0.94 : 1)]),
      ellipsoid([0, yHip + 0.025 * H, -0.006 * H], [0.073 * H * pw, 0.06 * H, 0.055 * H]),
    ],
    0.05 * H,
  );
  // Arcos posteriores de las costillas a ambos lados de la columna (la espalda alta es más profunda
  // junto a la columna que en el centro de la caja: sección «arriñonada») y la columna en el surco
  // entre los erectores. Acuerdo corto: no deben hinchar la línea media.
  const back = group(
    [
      trunk,
      ...both((m) => ellipsoid(m([0.045 * H * w, c7y - 0.11 * H, -0.025 * H]), [0.035 * H * w, 0.085 * H, 0.024 * H])),
      roundCone([0, yHip + 0.02 * H, -0.047 * H], [0, c7y - 0.01 * H, -0.043 * H], 0.009 * H, 0.006 * H),
    ],
    0.012 * H,
  );

  const parts: Shape[] = [back];
  // Cuello y cabeza (el cráneo, la cara y la mandíbula se afinan en la piel).
  const headC = p.headC!;
  parts.push(
    roundCone([0, c7y - 0.012 * H, L.c7![2] + 0.03 * H], [0, headC[1] - 0.045 * H, headC[2] - 0.004 * H], 0.025 * H * (F ? 0.9 : 1), 0.023 * H * (F ? 0.9 : 1)),
    ellipsoid(add(headC, [0, 0.01 * H, -0.004 * H]), [0.041 * H, 0.052 * H, 0.052 * H]),
    ellipsoid(add(headC, [0, -0.036 * H, 0.02 * H]), [0.031 * H, 0.03 * H, 0.036 * H]),
  );

  const limbs = sk.limbs;
  parts.push(
    ...both((m) => {
      const out: Shape[] = [];
      // Hombro: cabeza humeral y manguito; escápula sobre la parrilla costal; clavícula.
      out.push(sphere(m(L.gh!), 0.019 * H));
      const n = norm(m([0.42, 0.05, -0.9]));
      const up: V3 = [0, 1, 0];
      const ax = norm(cross(up, n));
      // Placa algo más gruesa que una celda de mallado, hundida lo que crece hacia dentro.
      const sc = add(add(scale(add(p.scapSpineRoot!, p.scapInfAngle!), 0.5), [0.012 * H, 0.004 * H, 0]), scale(n, -0.003 * H));
      out.push(ellipsoid(m(sc), [0.034 * H, 0.055 * H, 0.007 * H], [ax, up, n]));
      out.push(capsule(m(L.sc!), m(p.acromion!), 0.006 * H));
      // Brazo, codo, antebrazo y muñeca.
      out.push(roundCone(m(L.gh!), m(L.elbow!), 0.011 * H * (F ? 0.88 : 1), 0.0105 * H * (F ? 0.88 : 1)));
      out.push(ellipsoid(m(L.elbow!), [0.018 * H, 0.012 * H, 0.012 * H], [m(limbs.humerus.lat), m(limbs.humerus.axis), m(limbs.humerus.ant)]));
      out.push(roundCone(m(L.elbow!), m(L.wrist!), 0.0105 * H * (F ? 0.86 : 1), 0.0072 * H * (F ? 0.9 : 1)));
      out.push(ellipsoid(m(L.wrist!), [0.014 * H, 0.008 * H, 0.008 * H], [m(sk.hand.radial), m(sk.hand.axis), m(sk.hand.palm)]));
      // Cadera, muslo, rodilla, pierna y tobillo.
      out.push(sphere(m(p.trochanter!), 0.016 * H));
      out.push(roundCone(m(L.hjc!), m(L.knee!), 0.031 * H * (F ? 1.04 : 1), 0.02 * H));
      out.push(ellipsoid(m(L.knee!), [0.028 * H, 0.024 * H, 0.025 * H]));
      out.push(roundCone(m(L.knee!), m(L.ankle!), 0.02 * H, 0.0115 * H));
      out.push(ellipsoid(m(add(L.ankle!, [0, 0.004 * H, 0.002 * H])), [0.018 * H, 0.015 * H, 0.018 * H]));
      return out;
    }),
  );

  return parts;
}

/** Distancia del núcleo y de la piel a partir de las piezas (los músculos se añaden aparte). */
export function unionField(shapes: readonly Shape[], k: number): Field {
  return new Union(shapes, k).f;
}

/** Mano enguantada (lado izquierdo): palma, dedos, pulgar con su eminencia y puño del guante. */
export function handShapes(sk: Skeleton): Shape[] {
  const { L, H, hand } = sk;
  const F = sk.sex === 'F';
  const hs = H * (F ? 0.97 : 1);
  const out: Shape[] = [];
  const m0 = L.m0!;
  const wrist = L.wrist!;
  const center = add(scale(add(wrist, m0), 0.5), scale(hand.palm, 0.001 * hs));
  const half = 0.5 * Math.hypot(...sub(m0, wrist));
  const breadth = 0.05 * hs * (F ? 0.94 : 1);
  out.push(roundBox(center, [breadth * 0.5, half * 1.02, 0.0125 * hs * (F ? 0.94 : 1)], 0.0085 * hs, [hand.radial, hand.axis, hand.palm]));
  // Nudillos.
  for (const f of ['i', 'm', 'r', 'p'] as const) {
    const fg = sk.fingers[f];
    out.push(...tube(fg.pts, fg.r));
    // Unión dedo-palma.
    out.push(roundCone(add(fg.pts[0]!, scale(hand.axis, -0.02 * hs)), fg.pts[0]!, fg.r[0]! * 1.05, fg.r[0]! * 1.08));
  }
  const t = sk.fingers.t;
  out.push(...tube(t.pts, t.r));
  // Eminencia tenar e hipotenar.
  out.push(ellipsoid(add(add(wrist, scale(hand.axis, 0.03 * hs)), add(scale(hand.radial, 0.014 * hs), scale(hand.palm, 0.008 * hs))), [0.013 * hs, 0.022 * hs, 0.011 * hs], [hand.radial, hand.axis, hand.palm]));
  out.push(ellipsoid(add(add(wrist, scale(hand.axis, 0.03 * hs)), add(scale(hand.radial, -0.017 * hs), scale(hand.palm, 0.006 * hs))), [0.011 * hs, 0.024 * hs, 0.009 * hs], [hand.radial, hand.axis, hand.palm]));
  // Puño del guante: un poco más ancho que la muñeca, sube por el antebrazo.
  const fore = norm(sub(L.wrist!, L.elbow!));
  out.push(roundCone(sub(wrist, scale(fore, 0.03 * hs)), add(wrist, scale(hand.axis, 0.012 * hs)), 0.023 * hs * (F ? 0.92 : 1), 0.021 * hs * (F ? 0.92 : 1)));
  return out;
}

/**
 * Zapatilla (lado izquierdo): el pie (cadena de conos redondeados por su línea media, aplanada en
 * altura, más el tobillo) engrosado unos milímetros, y cortado a la altura de la caña. Así la horma
 * envuelve el pie sin huecos; la suela se saca de su huella (build.ts).
 */
export function shoeShapes(sk: Skeleton): { shapes: Shape[]; clip: Field } {
  const { L, H } = sk;
  const F = sk.sex === 'F';
  const k = (H / 1.75) * (F ? 0.95 : 1);
  const heel = L.heel!;
  const toe = L.toe!;
  const ankle = L.ankle!;
  const dir = norm(sub(toe, heel));
  const fl = Math.hypot(...sub(toe, heel));
  const at = (t: number, y: number): V3 => add(add(heel, scale(dir, t * fl)), [0, y * k, 0]);
  const sy = 1.45;
  const y0 = 0.03 * k;
  const flat = (s: Shape): Shape => ({ f: (x, y, z) => s.f(x, (y - y0) * sy + y0, z) / sy, lo: [s.lo[0], y0 + (s.lo[1] - y0) / sy, s.lo[2]], hi: [s.hi[0], y0 + (s.hi[1] - y0) / sy, s.hi[2]] });
  const foot = [
    ...tube([at(0.1, 0.034), at(0.42, 0.046), at(0.72, 0.028), at(0.93, 0.022)], [0.036 * k, 0.04 * k, 0.047 * k, 0.032 * k]).map(flat),
    roundCone(add(ankle, [0, -0.02 * k, -0.004 * k]), add(ankle, [0, 0.05 * k, -0.01 * k]), 0.032 * k, 0.03 * k),
  ];
  const upper = group(foot, 0.03 * k);
  const shell: Shape = { f: (x, y, z) => upper.f(x, y, z) - 0.007 * k, lo: add(upper.lo, [-0.012, -0.012, -0.012]), hi: add(upper.hi, [0.012, 0.012, 0.012]) };
  const top = ankle[1] + 0.022 * k;
  return { shapes: [shell], clip: (_x, y) => Math.max(-y - 0.0005, y - top) };
}

/** Huesos visibles a través de la piel: clavículas y rótulas (lado izquierdo). */
export function boneShapes(sk: Skeleton): Array<{ name: string; shape: Shape }> {
  const { L, H, p } = sk;
  const mid = add(scale(add(L.sc!, p.acromion!), 0.5), [0, 0.006 * H, 0.012 * H]);
  return [
    { name: 'Clavícula', shape: group(tube([add(L.sc!, [0, -0.006 * H, -0.002 * H]), add(mid, [0, -0.008 * H, -0.006 * H]), add(p.acromion!, [0, -0.008 * H, -0.002 * H])], [0.0038 * H, 0.0036 * H, 0.0045 * H]), 0.004) },
    { name: 'Rótula', shape: ellipsoid(add(p.patella!, [0, 0, -0.014 * H]), [0.011 * H, 0.013 * H, 0.005 * H]) },
  ];
}

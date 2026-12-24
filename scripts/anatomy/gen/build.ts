/**
 * Genera el modelo anatómico propio de MyGym (hombre y mujer) sin recursos externos:
 *
 *   1. Esqueleto paramétrico en posición anatómica con las proporciones del motor (skeleton.ts).
 *   2. Núcleo profundo (hueso + musculatura profunda) como unión suave de primitivas SDF (body.ts).
 *   3. Músculos superficiales como láminas de fibras con sección elíptica, apilados por capas sobre
 *      el núcleo (muscles.ts + loft.ts).
 *   4. Piel: superficie a distancia «grasa» de la unión de núcleo y músculos, más cara y mamas;
 *      guantes, calzado, pelo y ojos (body.ts). Mallado con surface nets y simplificación QEM.
 *   5. Pesos de skinning respecto al rig del motor (weights.ts) y empaquetado (pack.ts).
 *
 * Uso: npx tsx scripts/anatomy/gen/build.ts [M|F ...]   (o npm run anatomy:build)
 */
import { fileURLToPath } from 'node:url';
import type { Sex } from '../../../src/engine/anthropometry';
import { boneShapes, coreParts, group, handShapes, shoeShapes } from './body';
import { buildFigure, eyeShapes, fitInside, hairField } from './figure';
import { loftMuscle, type LoftMesh } from './loft';
import { area, clip, compact, rim, simplify, surfaceNets, taubin, type Mesh } from './mesher';
import { muscleDefs } from './muscles';
import { writeModule, type Item } from './pack';
import { smoothstep, Union, type Field, type Shape, type V3 } from './sdf';
import { buildSkeleton } from './skeleton';
import { anchors, computeWeights, finalize, transferWeights, type WeightOpts } from './weights';

const t0 = Date.now();
const log = (...a: unknown[]) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)} s]`, ...a);

function meshOf(f: Field, lo: V3, hi: V3, h: number): Mesh {
  return surfaceNets(f, lo, hi, h);
}

/** Campo costoso: por bloques de 5 cm, lejos de la superficie basta el valor del centro. */
function blocky(f: Field): Field {
  const B = 0.05;
  const far = new Map<string, number>();
  return (x, y, z) => {
    const [i, j, k] = [Math.floor(x / B), Math.floor(y / B), Math.floor(z / B)];
    const key = `${i},${j},${k}`;
    let v = far.get(key);
    if (v === undefined) {
      const d = f((i + 0.5) * B, (j + 0.5) * B, (k + 0.5) * B);
      // Semidiagonal 4,3 cm; la distancia radial puede exagerar: margen amplio.
      v = d > 0.11 ? d : 0;
      far.set(key, v);
    }
    return v || f(x, y, z);
  };
}

/** Quita los triángulos con sus tres vértices dentro de la zona dada. */
function dropTriangles(m: Mesh, hidden: (x: number, y: number, z: number) => boolean): Mesh {
  const h = Array.from({ length: m.P.length / 3 }, (_, i) => hidden(m.P[i * 3]!, m.P[i * 3 + 1]!, m.P[i * 3 + 2]!));
  const T: number[] = [];
  for (let t = 0; t < m.T.length; t += 3) if (!(h[m.T[t]!] && h[m.T[t + 1]!] && h[m.T[t + 2]!])) T.push(m.T[t]!, m.T[t + 1]!, m.T[t + 2]!);
  return compact({ P: m.P, T: Uint32Array.from(T) });
}

async function buildSex(sex: Sex) {
  const sk = buildSkeleton(sex);
  const { H, L, p } = sk;
  const c7y = L.c7![1];
  const coreUnion = new Union(coreParts(sk), 0.018 * H);
  const core = coreUnion.f;
  const coreShape: Shape = { f: core, ...coreUnion.bounds };
  log(sex, 'esqueleto y núcleo');

  // --- Músculos por capas.
  const defs = muscleDefs(sk, core).sort((a, b) => a.layer - b.layer);
  const muscles: LoftMesh[] = [];
  const spheresL: Shape[] = [];
  const skinL: Shape[] = [];
  let underlay: Field = core;
  let layer = -1;
  for (const def of defs) {
    if (def.layer !== layer) {
      layer = def.layer;
      underlay = spheresL.length ? new Union([coreShape, ...spheresL], 0.012).f : core;
    }
    const r = loftMuscle(def, underlay);
    muscles.push(...r.pieces);
    spheresL.push(...r.spheres);
    skinL.push(...r.skinSpheres);
  }
  log(sex, `músculos: ${defs.length} definiciones, ${muscles.length} piezas`);

  // --- Figura exterior: piel esculpida por secciones. Todo lo interior se ajusta por dentro.
  const figure = buildFigure(sk);
  const skinField = figure.body;
  const lo: V3 = [-0.42 * H, Math.max(0.02, L.ankle![1] - 0.02), -0.13 * H];
  const hi: V3 = [0.42 * H, L.top![1] + 0.03, 0.13 * H];
  const cell = 0.006 * (H / 1.75);
  const skinRaw = taubin(meshOf(blocky(skinField), lo, hi, cell), 4);
  const skin = await simplify(skinRaw, 10000, 0.0006);
  for (const m of muscles) fitInside(m.P, skinField, m.kind === 'tendon' ? 0.0022 : 0.0018);
  log(sex, `piel: ${skinRaw.T.length / 3} → ${skin.T.length / 3} triángulos, ${area(skin).toFixed(2)} m²`);

  // --- Vestido: ropa y la piel que queda a la vista (la tapada se quita: no puede asomar al doblarse).
  const clothes = await Promise.all(
    figure.garments.map(async (g) => {
      const cloth = clip(taubin(meshOf(blocky(g.field), lo, hi, cell), 4), g.edge);
      return { ...g, mesh: rim(await simplify(cloth, { camiseta: 3400, pantalon: 3000, calcetin: 700 }[g.group], 0.001), g.group === 'calcetin' ? 0.003 : sex === 'F' && g.group === 'pantalon' ? 0.004 : 0.02) };
    }),
  );
  const shown = await simplify(dropTriangles(skinRaw, (x, y, z) => figure.garments.some((g) => g.edge(x, y, z) < -0.015)), 7500, 0.0005);
  log(sex, `vestido: ${clothes.map((c) => `${c.group} ${c.mesh.T.length / 3}`).join(', ')}, piel vista ${shown.T.length / 3} triángulos`);

  // --- Núcleo visible (sin la cabeza, que tapa la piel opaca).
  const headCut = c7y + 0.05 * H;
  const coreVisible: Field = (x, y, z) => Math.max(core(x, y, z) + 0.001, y - headCut);
  const coreMesh = await simplify(taubin(meshOf(coreVisible, lo, hi, 0.009 * (H / 1.75)), 3), 4200, 0.002);
  fitInside(coreMesh.P, skinField, 0.004);
  log(sex, `núcleo: ${coreMesh.T.length / 3} triángulos`);

  // --- Manos, calzado, pelo, ojos y huesos visibles (lado izquierdo salvo el pelo).
  const handU = new Union(handShapes(sk), 0.004 * H);
  const hb = handU.bounds;
  const hand = await simplify(taubin(meshOf(handU.f, [hb.lo[0] - 0.01, hb.lo[1] - 0.01, hb.lo[2] - 0.01], [hb.hi[0] + 0.01, hb.hi[1] + 0.01, hb.hi[2] + 0.01], 0.0022), 3), 1800, 0.004);
  const shoe = shoeShapes(sk);
  const shoeU = new Union(shoe.shapes, 0);
  const sb = shoeU.bounds;
  // Suela: la huella del zapato, un poco más ancha, con canto; el empeine se corta sobre ella.
  const soleTop = 0.02 * (H / 1.75);
  const shoeF: Field = (x, y, z) => Math.max(shoeU.f(x, y, z), shoe.clip(x, y, z), soleTop - 0.004 - y);
  const soleF: Field = (x, y, z) => {
    const d = shoeU.f(x, 0.03 * (H / 1.75), z) - 0.002;
    const v = Math.abs(y - soleTop / 2) - soleTop / 2;
    const r = 0.004;
    return Math.min(Math.max(d + r, v + r), 0) + Math.hypot(Math.max(d + r, 0), Math.max(v + r, 0)) - r;
  };
  const shoeMesh = await simplify(taubin(meshOf(shoeF, [sb.lo[0] - 0.03, -0.004, sb.lo[2] - 0.03], [sb.hi[0] + 0.03, sb.hi[1] + 0.015, sb.hi[2] + 0.03], 0.0032), 3), 1400, 0.0015);
  const soleMesh = await simplify(taubin(meshOf(soleF, [sb.lo[0] - 0.03, -0.004, sb.lo[2] - 0.03], [sb.hi[0] + 0.03, soleTop + 0.01, sb.hi[2] + 0.03], 0.0032), 3), 500, 0.0015);
  const headC = p.headC!;
  const hairF = hairField(sk);
  const hairMesh = await simplify(
    taubin(meshOf(hairF, [-0.11 * H, headC[1] - 0.09 * H, headC[2] - 0.13 * H], [0.11 * H, headC[1] + 0.09 * H, headC[2] + 0.09 * H], 0.0032), 3),
    2200,
    0.002,
  );
  const eyes = eyeShapes(sk);
  const eyeMesh = (s: Shape) => meshOf(s.f, [s.lo[0] - 0.003, s.lo[1] - 0.003, s.lo[2] - 0.003], [s.hi[0] + 0.003, s.hi[1] + 0.003, s.hi[2] + 0.003], 0.0016);
  const sclera = await simplify(eyeMesh(eyes.sclera), 160, 0.01);
  const iris = await simplify(eyeMesh(eyes.iris), 60, 0.01);
  const brow = await simplify(eyeMesh(group(eyes.brow, 0.002)), 200, 0.004);
  const lips = await simplify(eyeMesh(group(eyes.lips, 0.001)), 260, 0.01);
  const bones = await Promise.all(
    boneShapes(sk).map(async ({ name, shape }) => ({ name, mesh: await simplify(taubin(meshOf(shape.f, [shape.lo[0] - 0.006, shape.lo[1] - 0.006, shape.lo[2] - 0.006], [shape.hi[0] + 0.006, shape.hi[1] + 0.006, shape.hi[2] + 0.006], 0.0022), 2), 220, 0.004) })),
  );
  for (const b of bones) fitInside(b.mesh.P, skinField, 0.0015);
  log(sex, `acabados: mano ${hand.T.length / 3}, calzado ${shoeMesh.T.length / 3}, pelo ${hairMesh.T.length / 3} triángulos`);

  // --- Pesos y empaquetado.
  const anc = anchors(sk);
  const items: Item[] = [];
  const add = (name: string, group_: string, kind: Item['kind'], mirror: boolean, m: Mesh, aux: Float32Array, w: WeightOpts | Float32Array) => {
    const W = w instanceof Float32Array ? w : computeWeights(sk, anc, m.P, m.T, w);
    const { idx, w: wq } = finalize(W, m.P.length / 3);
    items.push({ name, group: group_, kind, mirror, P: m.P, T: m.T, skinIndex: idx, skinWeight: wq, aux });
  };
  const L_ = ['axial', 'girdle.L', 'humerus.L', 'forearm.L', 'hand.L', 'thigh.L', 'h_kn.L', 'shank.L', 'foot.L'];
  for (const m of muscles) add(m.name, m.group, m.kind, true, { P: m.P, T: m.T }, m.bulge, { sigma: 0.012, both: false, allowed: L_ });
  for (const b of bones) add(b.name, 'hueso', 'bone', true, b.mesh, new Float32Array(b.mesh.P.length / 3), { sigma: 0.01, both: false, rigid: b.name === 'Rótula' ? 'h_kn.L' : 'girdle.L' });
  add('Capa profunda', 'profundo', 'core', false, coreMesh, new Float32Array(coreMesh.P.length / 3), { sigma: 0.012, both: true });
  // Piel: opaca en cabeza y cuello alto; translúcida en el resto (canal auxiliar).
  const veil = new Float32Array(skin.P.length / 3);
  for (let i = 0; i < veil.length; i++) veil[i] = smoothstep(c7y + 0.028 * H, c7y + 0.05 * H, skin.P[i * 3 + 1]!);
  const skinW = computeWeights(sk, anc, skin.P, skin.T, { sigma: 0.011, both: true });
  add('Piel', 'piel', 'skin', false, skin, veil, skinW);
  // Respiración: la parte de la camiseta que se adelanta (pecho y, algo más, vientre).
  const breath = (P: Float32Array) =>
    Float32Array.from({ length: P.length / 3 }, (_, i) => {
      const [x, y, z] = [Math.abs(P[i * 3]!), P[i * 3 + 1]!, P[i * 3 + 2]!];
      const up = smoothstep(L.hjc![1] + 0.03 * H, L.hjc![1] + 0.1 * H, y) * (1 - 0.4 * smoothstep(c7y - 0.2 * H, c7y - 0.14 * H, y)) * (1 - smoothstep(c7y - 0.12 * H, c7y - 0.04 * H, y));
      return up * (1 - smoothstep(0.05 * H, 0.09 * H, x)) * smoothstep(-0.01 * H, 0.04 * H, z);
    });
  for (const o of [{ name: 'Piel a la vista', group: 'tez', mesh: shown }, ...clothes]) {
    add(o.name, o.group, 'outer', false, o.mesh, o.group === 'camiseta' ? breath(o.mesh.P) : new Float32Array(o.mesh.P.length / 3), transferWeights(skin, skinW, o.mesh.P, L.hjc![1]));
  }
  add('Guante', 'guante', 'detail', true, hand, new Float32Array(hand.P.length / 3), {
    sigma: 0.003,
    both: false,
    allowed: ['forearm.L', 'hand.L', ...['i', 'm', 'r', 'p'].flatMap((f) => [1, 2, 3].map((j) => `${f}${j}.L`)), 't1.L', 't2.L'],
  });
  add('Calzado', 'calzado', 'detail', true, shoeMesh, new Float32Array(shoeMesh.P.length / 3), { sigma: 0.005, both: false, allowed: ['shank.L', 'foot.L'] });
  add('Suela', 'suela', 'detail', true, soleMesh, new Float32Array(soleMesh.P.length / 3), { sigma: 0.005, both: false, allowed: ['foot.L'] });
  add('Pelo', 'pelo', 'detail', false, hairMesh, new Float32Array(hairMesh.P.length / 3), { sigma: 0.01, both: true, rigid: 'neck' });
  add('Ceja', 'pelo', 'detail', true, brow, new Float32Array(brow.P.length / 3), { sigma: 0.01, both: false, rigid: 'neck' });
  add('Labios', 'labio', 'detail', false, lips, new Float32Array(lips.P.length / 3), { sigma: 0.01, both: true, rigid: 'neck' });
  add('Ojo', 'ojo', 'detail', true, sclera, new Float32Array(sclera.P.length / 3), { sigma: 0.01, both: false, rigid: 'neck' });
  add('Iris', 'iris', 'detail', true, iris, new Float32Array(iris.P.length / 3), { sigma: 0.01, both: false, rigid: 'neck' });
  log(sex, 'pesos');

  const out = fileURLToPath(new URL(`../../../src/anatomy/data-${sex.toLowerCase()}.generated.ts`, import.meta.url));
  const landmarks = Object.fromEntries(['hjc', 'knee', 'ankle', 'heel', 'toe', 'gh', 'elbow', 'wrist', 'sc', ...['i', 'm', 'r', 'p'].flatMap((f) => [0, 1, 2, 3].map((j) => `${f}${j}`)), 't0', 't1', 't2', 's1', 'l1', 'c7', 'top'].map((k) => [k, L[k]!]));
  const r = writeModule(out, sex, items, landmarks);
  log(sex, `→ ${out}: ${items.length} piezas, ${r.vertices} vértices, ${r.triangles} triángulos, ${(r.bytes / 1024).toFixed(0)} KB`);
  const byGroup = new Map<string, number>();
  for (const it of items) byGroup.set(it.group, (byGroup.get(it.group) ?? 0) + it.T.length / 3);
  console.log([...byGroup].map(([g, t]) => `  ${g.padEnd(20)} ${t}`).join('\n'));
}

const sexes = (process.argv.slice(2).filter((a) => a === 'M' || a === 'F') as Sex[]).concat();
for (const sex of sexes.length ? sexes : (['M', 'F'] as Sex[])) await buildSex(sex);

/**
 * Versión ligera del avatar para el plano del gimnasio (12 cuerpos a la vez y pequeños).
 * Solo guarda índices: usa los mismos vértices, pesos y regiones que el modelo completo.
 *
 *   npm run anatomy:lod
 *
 * Hay que volver a generarla si cambian los data-*.generated.ts (lo comprueba model.test.ts).
 */
import { writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import type { BufferGeometry } from 'three';
import { ANATOMY_F_BIN, ANATOMY_F_MANIFEST } from '../../src/anatomy/data-f.generated';
import { ANATOMY_M_BIN, ANATOMY_M_MANIFEST } from '../../src/anatomy/data-m.generated';
import { buildModel, type AnatomyManifest } from '../../src/anatomy/model';

const TRIANGLES = { body: 7000, skin: 2200 };

await MeshoptSimplifier.ready;

/** Índices simplificados de 16 bits en base64. */
function simplify(geo: BufferGeometry, triangles: number): string {
  const index = Uint32Array.from(geo.getIndex()!.array);
  const pos = geo.getAttribute('position').array as Float32Array;
  const [out, error] = MeshoptSimplifier.simplify(index, pos, 3, triangles * 3, 0.05, []);
  console.log(`${index.length / 3} → ${out.length / 3} triángulos (error ${error.toFixed(4)})`);
  if (pos.length / 3 > 65535) throw new Error('El modelo tiene demasiados vértices para índices de 16 bits');
  return Buffer.from(Uint16Array.from(out).buffer).toString('base64');
}

for (const [sex, manifest, bin] of [
  ['M', ANATOMY_M_MANIFEST, ANATOMY_M_BIN],
  ['F', ANATOMY_F_MANIFEST, ANATOMY_F_BIN],
] as const) {
  const model = buildModel(manifest as unknown as AnatomyManifest, bin);
  const file = `src/anatomy/lod-${sex.toLowerCase()}.generated.ts`;
  writeFileSync(
    file,
    `// Generado por scripts/anatomy/lod.ts. No editar a mano.\nexport const LOD = {\n  body: '${simplify(model.body, TRIANGLES.body)}',\n  skin: '${simplify(model.skin, TRIANGLES.skin)}',\n};\n`,
  );
}

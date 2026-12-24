/**
 * Mide el modelo generado y lo compara con rangos creíbles para su talla y peso (size.ts), y con las
 * referencias de contacto que usa el motor (espalda y pecho).
 *
 * Uso: npx tsx scripts/anatomy/gen/measure.ts [M|F]   (sin argumento, los dos)
 */
import { buildModel, type AnatomyManifest } from '../../../src/anatomy/model';
import { computeSegments, DEFAULT_ANTHRO, type Sex } from '../../../src/engine/anthropometry';
import { bodySize, RANGES, type SizeName } from './size';
import { MODEL_BODY } from './skeleton';

const M = await import('../../../src/anatomy/data-m.generated');
const F = await import('../../../src/anatomy/data-f.generated');
for (const sex of (process.argv[2] ? [process.argv[2]] : ['M', 'F']) as Sex[]) {
  const model = sex === 'F' ? buildModel(F.ANATOMY_F_MANIFEST as unknown as AnatomyManifest, F.ANATOMY_F_BIN) : buildModel(M.ANATOMY_M_MANIFEST as unknown as AnatomyManifest, M.ANATOMY_M_BIN);
  const { sizes, belly, massKg, trunk } = bodySize(model, sex);
  const L = model.manifest.landmarks;
  const seg = computeSegments({ ...DEFAULT_ANTHRO, ...MODEL_BODY[sex], sex });
  console.log(`${sex} · ${(L.top![1]! * 100).toFixed(1)} cm · masa por volumen ${massKg} kg (nominal ${MODEL_BODY[sex].massKg})`);
  for (const [name, s] of Object.entries(sizes)) {
    const r = RANGES[sex][name as SizeName] ?? {};
    const col = (k: 'girth' | 'width' | 'depth') => {
      const g = r[k];
      const mark = !g ? ' ' : s[k] < g[0] ? '↓' : s[k] > g[1] ? '↑' : '✓';
      return `${String(s[k]).padStart(6)} ${mark} ${(g ? `${g[0]}–${g[1]}` : '').padEnd(9)}`;
    };
    console.log(`  ${name.padEnd(10)} contorno ${col('girth')} ancho ${col('width')} fondo ${col('depth')} z [${s.back}, ${s.front}]`);
  }
  console.log(`  vientre z ${belly}; pecho z ${sizes.pecho.front}; glúteo z ${sizes.cadera.back}`);
  const y = (t: number) => L.l1![1]! + t * seg.thoracic;
  console.log(`  contactos del motor: espalda ${trunk(y(0.62)).back} (supone ${((L.s1![2]! - 0.022 * seg.H) * 100).toFixed(1)}), esternón ${trunk(y(0.5)).front} (supone ${((L.s1![2]! + 0.118 * seg.H) * 100).toFixed(1)})`);
}

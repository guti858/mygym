import { BoxGeometry, CylinderGeometry, RingGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { ANATOMY_F_BIN, ANATOMY_F_MANIFEST } from '../anatomy/data-f.generated';
import { ANATOMY_M_BIN, ANATOMY_M_MANIFEST } from '../anatomy/data-m.generated';
import { LOD as LOD_F } from '../anatomy/lod-f.generated';
import { LOD as LOD_M } from '../anatomy/lod-m.generated';
import { buildLod, buildModel, type AnatomyManifest } from '../anatomy/model';
import { exteriorPixels } from './env/exterior';
import { unitShape } from './MachineBatch';

describe('avatar ligero del plano', () => {
  for (const [name, manifest, bin, lod] of [
    ['hombre', ANATOMY_M_MANIFEST, ANATOMY_M_BIN, LOD_M],
    ['mujer', ANATOMY_F_MANIFEST, ANATOMY_F_BIN, LOD_F],
  ] as const) {
    it(`${name}: 12 avatares caben en el presupuesto y conservan silueta y músculos`, () => {
      const model = buildModel(manifest as unknown as AnatomyManifest, bin);
      const light = buildLod(model, lod);
      expect((12 * (light.body.getIndex()!.count + light.skin.getIndex()!.count)) / 3).toBeLessThan(120_000);
      for (const part of ['body', 'skin'] as const) {
        const pos = model[part].getAttribute('position');
        const region = model[part].getAttribute('region');
        const box = (index: ArrayLike<number>) => {
          const lo = [Infinity, Infinity, Infinity];
          const hi = [-Infinity, -Infinity, -Infinity];
          const regions = new Set<number>();
          for (let i = 0; i < index.length; i++) {
            const v = index[i]!;
            if (region) regions.add(region.getX(v));
            [pos.getX(v), pos.getY(v), pos.getZ(v)].forEach((c, k) => {
              lo[k] = Math.min(lo[k]!, c);
              hi[k] = Math.max(hi[k]!, c);
            });
          }
          return { size: [...lo, ...hi], regions };
        };
        const full = box(model[part].getIndex()!.array);
        const lite = box(light[part].getIndex()!.array);
        // Índices generados para otro modelo caerían fuera (NaN) o cambiarían la silueta.
        lite.size.forEach((c, k) => expect(Math.abs(c - full.size[k]!)).toBeLessThan(0.02));
        expect(lite.regions).toEqual(full.regions);
      }
    });
  }
});

describe('piezas por instancias', () => {
  it('reconoce cajas y cilindros rectos, con su tamaño', () => {
    expect(unitShape(new BoxGeometry(1, 2, 3))).toEqual({ shape: 'box', scale: [1, 2, 3] });
    expect(unitShape(new CylinderGeometry(0.2, 0.2, 5, 10))).toEqual({ shape: 'tube', scale: [0.2, 5, 0.2] });
    expect(unitShape(new CylinderGeometry(0.2, 0.2, 5, 24))!.shape).toBe('disc');
  });
  it('lo demás se sigue pintando aparte', () => {
    expect(unitShape(new CylinderGeometry(0.1, 0.2, 5, 10))).toBeNull();
    expect(unitShape(new RingGeometry(1, 2))).toBeNull();
  });
});

it('el exterior de las ventanas encaja en horizontal sin costura', () => {
  const n = 64;
  const px = exteriorPixels(n);
  const jump = (y: number, a: number, b: number) => Math.abs(px[(y * n + a) * 4]! - px[(y * n + b) * 4]!);
  for (let y = 0; y < n; y++) {
    let inside = 0;
    for (let x = 1; x < n; x++) inside = Math.max(inside, jump(y, x - 1, x));
    expect(jump(y, n - 1, 0)).toBeLessThanOrEqual(inside + 2);
  }
});

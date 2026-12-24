import type { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ANTHRO, computeSegments } from '../engine/anthropometry';
import { evaluateFrame, startAtOf } from '../engine/evaluate';
import { CATALOG } from '../stations/catalog';
import { getModule } from '../stations/modules';
import { HUB_LOOP_SEC } from './props';
import { activationAt, breathAt, frameState, hubProgress, stationTimeline } from './timing';

const RATE = 120;
const seg = computeSegments(DEFAULT_ANTHRO);

/** Mayor salto de aceleración (m/s²) entre dos muestras seguidas, de cualquier punto del cuerpo. */
function accelerationJump(stationId: string, variantId: string): { jump: number; at: string } {
  const mod = getModule(stationId)!;
  const variant = mod.content.variants.find((v) => v.id === variantId)!;
  const tl = stationTimeline(variant.tempo, 1, startAtOf(mod.logic, variantId));
  const tracks: Record<string, Vector3[]> = {};
  for (let f = 0; f < Math.ceil(tl.total * RATE); f++) {
    const s = frameState(f, RATE, tl);
    const { body: b } = evaluateFrame(mod.logic, mod.content, { anthro: DEFAULT_ANTHRO, seg, variantId, errorId: null, loadKg: mod.logic.defaultLoadKg, p: s.p, phase: s.kind });
    const points: Record<string, Vector3> = { cabeza: b.head, pelvis: b.pelvis.origin, c7: b.c7 };
    for (const d of ['L', 'R'] as const) {
      points[`codo${d}`] = b.arms[d].elbow;
      points[`agarre${d}`] = b.arms[d].grip;
      points[`rodilla${d}`] = b.legs[d].knee;
      points[`talón${d}`] = b.legs[d].heel;
    }
    for (const [k, v] of Object.entries(points)) (tracks[k] ??= []).push(v.clone());
  }
  let jump = 0;
  let at = '';
  for (const [k, t] of Object.entries(tracks)) {
    const acc = t.slice(1, -1).map((q, i) => t[i]!.clone().add(t[i + 2]!).addScaledVector(q, -2).multiplyScalar(RATE * RATE));
    for (let i = 1; i < acc.length; i++) {
      const d = acc[i]!.distanceTo(acc[i - 1]!);
      if (d > jump) {
        jump = d;
        at = `${k} a ${(i / RATE).toFixed(2)} s`;
      }
    }
  }
  return { jump, at };
}

describe('continuidad del movimiento', () => {
  for (const entry of CATALOG) {
    it(`${entry.id}: sin tirones en ninguna modalidad`, () => {
      for (const v of getModule(entry.id)!.content.variants) {
        const { jump, at } = accelerationJump(entry.id, v.id);
        expect(jump, `${v.id}: ${at}`).toBeLessThan(10);
      }
    });
  }

  it('la activación muscular cambia de forma gradual entre fases', () => {
    const tl = stationTimeline({ excentrica: 3, pausaEstiramiento: 1, concentrica: 1, pausaContraccion: 1 }, 2, 'contraccion');
    let prev: number | null = null;
    const seen = new Set<number>();
    for (let f = 0; f < tl.total * 30; f++) {
      const a = activationAt(f, 30, tl, frameState(f, 30, tl));
      if (prev !== null) expect(Math.abs(a - prev)).toBeLessThan(0.2);
      prev = a;
      seen.add(Math.round(a * 100) / 100);
    }
    for (const level of [0.2, 0.45, 0.75, 0.9, 1]) expect(seen.has(level)).toBe(true);
  });

  it('la respiración es continua y suelta el aire en el esfuerzo', () => {
    for (const start of ['contraccion', 'estiramiento'] as const) {
      const tl = stationTimeline({ excentrica: 2, pausaEstiramiento: 1, concentrica: 1, pausaContraccion: 1 }, 2, start);
      const air = Array.from({ length: Math.floor(tl.total * 60) }, (_, f) => ({ kind: frameState(f, 60, tl).kind, v: breathAt(frameState(f, 60, tl)) }));
      air.slice(1).forEach((a, i) => {
        expect(Math.abs(a.v - air[i]!.v)).toBeLessThan(0.06);
        if (a.kind === 'concentrica' && air[i]!.kind === a.kind) expect(a.v).toBeLessThanOrEqual(air[i]!.v);
      });
      expect(Math.min(...air.map((a) => a.v))).toBeLessThan(0.05);
      expect(Math.max(...air.map((a) => a.v))).toBeGreaterThan(0.95);
    }
  });

  it('en el plano, los avatares no van a la vez y el bucle cierra sin salto', () => {
    const at = (t: number) => CATALOG.map((_, i) => hubProgress(i, t));
    at(HUB_LOOP_SEC).forEach((p, i) => expect(p).toBeCloseTo(at(0)[i]!, 6));
    expect(new Set(at(0).map((p) => p.toFixed(2))).size).toBeGreaterThan(8);
  });
});

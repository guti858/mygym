import { interpolate } from 'remotion';
import { buildTimeline, type PhaseKind, type Segment, type Tempo, type Timeline } from '../engine/timeline';
import { SETUP_SEC } from './props';

export function stationTimeline(tempo: Tempo, reps: number, startAt: Timeline['startAt']): Timeline {
  return buildTimeline({ tempo, reps, startAt, setupSec: SETUP_SEC });
}

/**
 * Instante (s) al que saltar para mostrar una fase: pasado el fundido de entrada de la pauta
 * (8 fotogramas), sin pasar de la mitad de la fase.
 */
export function phaseEntry(seg: { start: number; end: number }, fps: number): number {
  return seg.start + Math.min(8 / fps, (seg.end - seg.start) / 2);
}

export function durationInFrames(tl: Timeline, fps: number): number {
  return Math.max(1, Math.ceil(tl.total * fps));
}

export interface FrameState {
  index: number;
  segment: Segment;
  kind: PhaseKind;
  rep: number;
  /** Progreso 0 (estiramiento) → 1 (contracción), suavizado. */
  p: number;
  /** Progreso local del tramo (0–1). */
  u: number;
  startFrame: number;
  endFrame: number;
}

/**
 * Curva de mínima sacudida: velocidad y aceleración cero en los extremos y sin saltos de aceleración
 * en medio. Es la forma de los movimientos humanos punto a punto (punta de 1,9 veces la media).
 */
export const minimumJerk = (u: number) => u * u * u * (10 - 15 * u + 6 * u * u);

/** Estado de la serie en un fotograma: la animación la conduce el fotograma de Remotion. */
export function frameState(frame: number, fps: number, tl: Timeline): FrameState {
  const segs = tl.segments;
  let index = segs.length - 1;
  for (let i = 0; i < segs.length; i++) {
    if (frame < Math.round(segs[i]!.end * fps)) {
      index = i;
      break;
    }
  }
  const segment = segs[index]!;
  const startFrame = Math.round(segment.start * fps);
  const endFrame = Math.max(startFrame + 1, Math.round(segment.end * fps));
  const u = interpolate(frame, [startFrame, endFrame], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const p = interpolate(frame, [startFrame, endFrame], [segment.pFrom, segment.pTo], {
    easing: minimumJerk,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return { index, segment, kind: segment.kind, rep: segment.rep, p, u, startFrame, endFrame };
}

/** Intensidad de activación muscular por fase (para el brillo de las carcasas). */
function phaseActivation(kind: PhaseKind): number {
  switch (kind) {
    case 'concentrica':
      return 1;
    case 'pausa_contraccion':
      return 0.9;
    case 'excentrica':
      return 0.75;
    case 'pausa_estiramiento':
      return 0.45;
    case 'preparacion':
      return 0.2;
  }
}

/** Transición de la activación al cambiar de fase (s). */
const ACTIVATION_BLEND_SEC = 0.2;

/** Activación en un fotograma: la de la fase, alcanzada de forma gradual desde la de la fase anterior. */
export function activationAt(frame: number, fps: number, tl: Timeline, state: FrameState): number {
  const to = phaseActivation(state.kind);
  const prev = tl.segments[state.index - 1];
  if (!prev) return to;
  const frames = Math.min(ACTIVATION_BLEND_SEC * fps, state.endFrame - state.startFrame);
  const u = Math.min(1, Math.max(0, (frame - state.startFrame) / frames));
  const from = phaseActivation(prev.kind);
  return from + (to - from) * minimumJerk(u);
}

/**
 * Aire en los pulmones (0 vacíos, 1 llenos), acompasado con el esfuerzo: se coge en la fase excéntrica
 * y se suelta en la concéntrica. En la preparación, una respiración completa.
 */
export function breathAt(state: FrameState): number {
  const air = 1 - state.p;
  if (state.kind !== 'preparacion') return air;
  return air + (1 - 2 * air) * Math.sin(Math.PI * state.u) ** 2;
}

/** Periodos de una repetición en el plano (s): todos caben un número entero de veces en HUB_LOOP_SEC. */
const HUB_PERIODS = [4, 4.8, 6] as const;

/** Progreso del avatar n.º `index` del plano: cada uno a su ritmo y con su desfase (no van a la vez). */
export function hubProgress(index: number, t: number): number {
  const period = HUB_PERIODS[index % HUB_PERIODS.length]!;
  // Razón áurea: fases repartidas sin repetirse.
  const phase = (index * 0.618034) % 1;
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * (t / period + phase));
}

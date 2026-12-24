import { useEffect } from 'react';
import { APP_FPS } from '../remotion/props';
import { useApp, useFrame } from '../state/store';

/** Tramo de medida (ms) y espera inicial: al abrir se cargan modelo y sala, y eso no cuenta. */
const WINDOW_MS = 1500;
const SETTLE_MS = 3000;
/** Por debajo de esto no se ven 60 fps, sino saltos irregulares: mejor 30 regulares. */
const MIN_FPS = 48;

/**
 * Mide la fluidez mientras la serie se reproduce y, si el dispositivo no llega a 60 fps en dos tramos
 * seguidos, pasa a pintar uno de cada dos fotogramas (30 estables) hasta recargar la página.
 */
export function FpsMeter({ active }: { active: boolean }) {
  const playing = useFrame((s) => s.playing);
  const show = useApp((s) => s.showFps);
  const fps = useFrame((s) => s.fps);
  useEffect(() => {
    if (!active || !playing) return;
    let id = 0;
    let last = 0;
    let from = performance.now() + SETTLE_MS;
    let count = 0;
    let worst = 0;
    let slow = 0;
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      const dt = now - last;
      last = now;
      // Pestaña en segundo plano o recién abierta: se empieza a medir de nuevo.
      if (dt > 1000 || now < from) {
        if (now >= from) from = now;
        count = 0;
        worst = 0;
        return;
      }
      count++;
      worst = Math.max(worst, dt);
      if (now - from < WINDOW_MS) return;
      const rate = (count * 1000) / (now - from);
      const { frameStep } = useFrame.getState();
      slow = rate < MIN_FPS ? slow + 1 : 0;
      useFrame.setState({ fps: { mean: Math.round(Math.min(rate, APP_FPS / frameStep)), worst: Math.round(worst) }, ...(slow >= 2 ? { frameStep: 2 } : null) });
      from = now;
      count = 0;
      worst = 0;
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active, playing]);
  if (!show) return null;
  return (
    <output className="hud fps-meter" aria-label="Fluidez">
      {fps && playing ? `${fps.mean} fps · peor ${fps.worst} ms` : 'Midiendo…'}
    </output>
  );
}

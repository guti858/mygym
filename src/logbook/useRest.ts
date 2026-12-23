import { useEffect, useState } from 'react';
import { useLogbook } from './store';

/** Tiempo que se mantiene el aviso de fin de descanso. */
const DONE_MS = 60_000;

/** Segundos que quedan de descanso (0 = terminado hace poco); null si no hay descanso. */
export function useRestLeft(): number | null {
  const endsAt = useLogbook((s) => s.restEndsAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [endsAt]);
  if (endsAt === null || now > endsAt + DONE_MS) return null;
  // `now` puede ir un instante por detrás al empezar el descanso.
  return Math.max(0, Math.ceil((endsAt - Math.max(now, 0)) / 1000));
}

export const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

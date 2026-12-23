import { useEffect } from 'react';
import { useLogbook } from './store';

/** Tiempo mirando una estación para que cuente como repaso de la técnica. */
const REVIEW_SEC = 20;

/** Anota el repaso de una estación tras REVIEW_SEC a la vista (sin el cuaderno delante). */
export function useReview(stationId: string, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    let seen = 0;
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible' || useLogbook.getState().open) return;
      seen += 1;
      if (seen < REVIEW_SEC) return;
      clearInterval(t);
      useLogbook.getState().addReview(stationId);
    }, 1000);
    return () => clearInterval(t);
  }, [stationId, active]);
}

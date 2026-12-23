import { create } from 'zustand';

/** Versión nueva descargada y a la espera: se aplica cuando el usuario quiere (o al cerrar la app). */
export const useUpdate = create<{ waiting: ServiceWorker | null }>(() => ({ waiting: null }));

export function applyUpdate(): void {
  const w = useUpdate.getState().waiting;
  if (!w) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
  w.postMessage('activar');
}

/** Guarda la app en el dispositivo para usarla sin conexión (sw.js lo genera la compilación). */
export async function registerServiceWorker(): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    const ready = (w: ServiceWorker | null) => {
      // Sin controlador es la primera instalación, no una actualización.
      if (w?.state === 'installed' && navigator.serviceWorker.controller) useUpdate.setState({ waiting: w });
    };
    ready(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => ready(w));
    });
  } catch {
    /* visor sin service worker: la app funciona igual, con conexión */
  }
}

import type { Logbook } from '../logbook/model';
import { rewards } from '../logbook/rewards';
import { FINISH_SLOTS, finishById, type Finishes } from './finishes';

/** Compras del gimnasio. El saldo se calcula: monedas ganadas menos lo pagado. */

export const owns = (book: Logbook, id: string): boolean => book.purchases.some((p) => p.id === id);

/** Monedas disponibles. Nunca negativas (borrar series puede quitar monedas ya gastadas). */
export function balance(book: Logbook, now: number): number {
  return Math.max(0, rewards(book, now).coins - book.purchases.reduce((n, p) => n + p.price, 0));
}

/** Cuaderno con el acabado comprado y puesto; null si no se puede (no existe, ya es tuyo o no llega). */
export function buy(book: Logbook, id: string, now: number): Logbook | null {
  const f = finishById(id);
  if (!f || owns(book, id) || balance(book, now) < f.price) return null;
  return { ...book, purchases: [...book.purchases, { id, at: now, price: f.price }], finishes: { ...book.finishes, [f.slot]: id } };
}

/** Acabados puestos: solo los que se han comprado y encajan en su pieza. */
export function equipped(book: Logbook): Finishes {
  const out: Finishes = {};
  for (const slot of FINISH_SLOTS) {
    const f = finishById(book.finishes[slot]);
    if (f && f.slot === slot && owns(book, f.id)) out[slot] = f.id;
  }
  return out;
}

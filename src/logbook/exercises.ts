import { DEFAULT_ANTHRO } from '../engine/anthropometry';
import type { LoadSpec } from '../engine/load';
import { catalogEntry } from '../stations/catalog';
import { getModule } from '../stations/modules';
import { useApp } from '../state/store';
import { barKg, unitFor, type LoadUnit, type Logbook } from './model';

export interface ExerciseInfo {
  name: string;
  /** Modalidad, si la hay. */
  variant?: string;
  unit: LoadUnit;
  spec?: LoadSpec;
}

/** Nombre y tipo de carga de un ejercicio del cuaderno: estación del catálogo o ejercicio propio. */
export function exerciseInfo(book: Logbook, exerciseId: string, variantId?: string): ExerciseInfo {
  const mod = getModule(exerciseId);
  if (mod) {
    return {
      name: catalogEntry(exerciseId)?.name ?? mod.content.name,
      variant: mod.content.variants.find((v) => v.id === variantId)?.name,
      unit: unitFor(mod.logic.load),
      spec: mod.logic.load,
    };
  }
  return { name: book.exercises.find((e) => e.id === exerciseId)?.name ?? 'Ejercicio sin nombre', unit: 'total' };
}

/** Carga con la que se abre un ejercicio que nunca se ha apuntado. */
export function firstKg(exerciseId: string): number {
  const mod = getModule(exerciseId);
  return mod ? mod.logic.defaultLoadKg + barKg(mod.logic.load) : 20;
}

/** Modalidad con la que se elige un ejercicio: la última apuntada o, si no hay, la de la estación. */
export function preferredVariant(book: Logbook, exerciseId: string): string | undefined {
  const mod = getModule(exerciseId);
  if (!mod) return undefined;
  const last = book.sets.filter((s) => s.exerciseId === exerciseId).sort((a, b) => b.at - a.at)[0]?.variantId;
  if (last && mod.content.variants.some((v) => v.id === last)) return last;
  return useApp.getState().settings[exerciseId]?.variantId ?? mod.content.variants[0]!.id;
}

export const bodyMass = (): number => useApp.getState().anthro.massKg || DEFAULT_ANTHRO.massKg;

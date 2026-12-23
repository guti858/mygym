import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, type BufferGeometry, type Object3D } from 'three';

/**
 * Pinta juntas las piezas de todas las máquinas del plano. Cada máquina sigue siendo la misma
 * jerarquía de React (kit.tsx), pero sus cajas y cilindros no se dibujan uno a uno: se ocultan y se
 * copian como instancias de una caja o un cilindro unidad, agrupadas por acabado. De unas 800
 * llamadas de dibujo se pasa a unas pocas, y las piezas móviles se siguen moviendo.
 */

const UNIT: Record<string, BufferGeometry> = {
  box: new BoxGeometry(1, 1, 1),
  // Tubos y cables; discos y poleas.
  tube: new CylinderGeometry(1, 1, 1, 8),
  disc: new CylinderGeometry(1, 1, 1, 24),
};

/** Forma unidad y escala con las que una geometría se pinta por instancias; null si no se puede. */
export function unitShape(g: BufferGeometry): { shape: string; scale: readonly [number, number, number] } | null {
  const p = (g as BoxGeometry | CylinderGeometry).parameters as unknown as Record<string, number> | undefined;
  if (!p) return null;
  if (g.type === 'BoxGeometry') return { shape: 'box', scale: [p.width!, p.height!, p.depth!] };
  if (g.type === 'CylinderGeometry' && p.radiusTop === p.radiusBottom) {
    return { shape: p.radialSegments! > 12 ? 'disc' : 'tube', scale: [p.radiusTop!, p.height!, p.radiusTop!] };
  }
  return null;
}

/** Los acabados se redondean: a la escala del plano no se distinguen y así hay menos grupos. */
const metalOf = (m: MeshStandardMaterial) => (m.metalness >= 0.25 ? 0.3 : 0.15);
const roughOf = (m: MeshStandardMaterial) => (m.roughness >= 0.65 ? 0.8 : 0.5);

interface Bucket {
  mesh: InstancedMesh;
  used: number;
}

const local = new Matrix4();
const color = new Color();
const glow = new Color();

/** Nombre del grupo de cada máquina: solo se agrupan sus piezas, no las del avatar. */
export const MACHINE_GROUP = 'maquina';

class Batcher {
  readonly group = new Group();
  private buckets = new Map<string, Bucket>();

  private bucket(key: string, shape: string, src: MeshStandardMaterial, need: number): Bucket {
    const old = this.buckets.get(key);
    if (old && old.used + need <= old.mesh.instanceMatrix.count) return old;
    const capacity = Math.max(32, (old?.mesh.instanceMatrix.count ?? 0) * 2);
    const material =
      (old?.mesh.material as MeshStandardMaterial | undefined) ??
      new MeshStandardMaterial({
        metalness: metalOf(src),
        roughness: roughOf(src),
        flatShading: true,
        transparent: src.transparent,
        opacity: src.opacity,
      });
    const mesh = new InstancedMesh(UNIT[shape]!, material, capacity);
    mesh.castShadow = shape !== 'tube';
    mesh.receiveShadow = shape === 'box';
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    // Reserva el color por instancia desde el principio (cambiarlo después recompila el shader).
    mesh.setColorAt(0, color.set('#ffffff'));
    if (old) {
      for (let i = 0; i < old.used; i++) {
        old.mesh.getMatrixAt(i, local);
        mesh.setMatrixAt(i, local);
        old.mesh.getColorAt(i, color);
        mesh.setColorAt(i, color);
      }
      this.group.remove(old.mesh);
      old.mesh.dispose();
    }
    this.group.add(mesh);
    const b = { mesh, used: old?.used ?? 0 };
    this.buckets.set(key, b);
    return b;
  }

  /** Copia el estado actual de las piezas que cuelgan de `root`. */
  update(root: Group) {
    for (const b of this.buckets.values()) b.used = 0;
    root.updateWorldMatrix(true, true);
    const machines: Object3D[] = [];
    root.traverse((o) => {
      if (o.name === MACHINE_GROUP) machines.push(o);
    });
    const collect = (o: Object3D) => {
      const mesh = o as Mesh;
      const mat = mesh.material as MeshStandardMaterial | undefined;
      if (!mesh.isMesh || !mat?.isMeshStandardMaterial) return;
      const unit = unitShape(mesh.geometry);
      if (!unit) return;
      mesh.visible = false;
      const key = `${unit.shape}|${metalOf(mat)}|${roughOf(mat)}|${mat.transparent ? mat.opacity : 1}`;
      const b = this.bucket(key, unit.shape, mat, 1);
      const [x, y, z] = unit.scale;
      b.mesh.setMatrixAt(b.used, local.makeScale(x, y, z).premultiply(mesh.matrixWorld));
      // Las pocas piezas con brillo propio (pasadores, topes) se aclaran en lugar de emitir.
      b.mesh.setColorAt(b.used, color.copy(mat.color).add(glow.copy(mat.emissive).multiplyScalar(mat.emissiveIntensity)));
      b.used += 1;
    };
    for (const m of machines) m.traverse(collect);
    for (const b of this.buckets.values()) {
      b.mesh.count = b.used;
      b.mesh.visible = b.used > 0;
      b.mesh.instanceMatrix.needsUpdate = true;
      b.mesh.instanceColor!.needsUpdate = true;
    }
  }

  dispose() {
    for (const { mesh } of this.buckets.values()) {
      (mesh.material as MeshStandardMaterial).dispose();
      mesh.dispose();
    }
    this.buckets.clear();
    this.group.clear();
  }
}

/** `version`: cambia cuando se mueven o se repintan las máquinas (no con cada giro de cámara). */
export function MachineBatch({ version, children }: { version: string; children: ReactNode }) {
  const root = useRef<Group>(null);
  const batcher = useMemo(() => new Batcher(), []);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    batcher.update(root.current!);
    invalidate();
  }, [batcher, version, invalidate]);
  useLayoutEffect(() => () => batcher.dispose(), [batcher]);
  return (
    <>
      <group ref={root}>{children}</group>
      <primitive object={batcher.group} />
    </>
  );
}

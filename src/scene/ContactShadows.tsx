import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import { DataTexture, InstancedMesh, LinearFilter, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, RGBAFormat, Vector3 } from 'three';
import type { SolvedBody } from '../engine/body';

/** Mancha de contacto: elipse en el suelo (x, z), con sus radios (m), giro e intensidad 0–1. */
export interface Blob {
  x: number;
  z: number;
  rx: number;
  rz: number;
  yaw: number;
  strength: number;
}

/** Por encima de la placa base de las máquinas (2 cm). */
const Y = 0.026;

/** Sombra de contacto del cuerpo: una mancha bajo el tronco y otra bajo cada pie apoyado. */
export function bodyBlobs(body: SolvedBody): Blob[] {
  const out: Blob[] = [];
  const hip = body.s1;
  const chest = body.c7;
  const dx = chest.x - hip.x;
  const dz = chest.z - hip.z;
  const lying = Math.hypot(dx, dz);
  out.push({ x: hip.x + dx / 2, z: hip.z + dz / 2, rx: 0.36, rz: 0.36 + lying * 0.5, yaw: lying > 0.05 ? Math.atan2(dx, dz) : 0, strength: 0.75 });
  for (const side of ['L', 'R'] as const) {
    const { heel, toe } = body.legs[side];
    const h = Math.min(heel.y, toe.y);
    const strength = 0.9 * Math.max(0, 1 - h / 0.35);
    if (strength > 0.02) out.push({ x: (heel.x + toe.x) / 2, z: (heel.z + toe.z) / 2, rx: 0.13, rz: 0.22, yaw: Math.atan2(toe.x - heel.x, toe.z - heel.z), strength });
  }
  return out;
}

function blobTexture(): DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.min(1, Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2));
      data[(y * n + x) * 4 + 3] = Math.round(255 * (1 - r * r * (3 - 2 * r)));
    }
  }
  const t = new DataTexture(data, n, n, RGBAFormat);
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const UP = new Vector3(0, 1, 0);

/** Todas las manchas en una sola llamada de dibujo. */
export function ContactShadows({ blobs, opacity }: { blobs: readonly Blob[]; opacity: number }) {
  const invalidate = useThree((s) => s.invalidate);
  const mesh = useMemo(() => {
    const m = new InstancedMesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({ map: blobTexture(), color: '#000000', transparent: true, depthWrite: false }), 48);
    m.frustumCulled = false;
    m.raycast = () => {};
    return m;
  }, []);
  useLayoutEffect(() => {
    const mat = mesh.material as MeshBasicMaterial;
    mat.opacity = opacity;
    const q = new Quaternion();
    const at = new Vector3();
    const s = new Vector3();
    const m4 = new Matrix4();
    mesh.count = Math.min(48, blobs.length);
    blobs.slice(0, 48).forEach((b, i) => {
      // Sin alfa por instancia: una mancha más débil es una mancha más pequeña.
      const k = Math.sqrt(b.strength);
      m4.compose(at.set(b.x, Y, b.z), q.setFromAxisAngle(UP, b.yaw).multiply(FLAT), s.set(b.rx * k, b.rz * k, 1));
      mesh.setMatrixAt(i, m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
    invalidate();
  }, [mesh, blobs, opacity, invalidate]);
  useLayoutEffect(
    () => () => {
      const mat = mesh.material as MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
      mesh.geometry.dispose();
      mesh.dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}

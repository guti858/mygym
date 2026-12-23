/**
 * Paisaje tras los ventanales: cielo en degradado, dos líneas de colinas y arbolado bajo, todo
 * desenfocado. En escala de grises (el tono lo pone el tema) y sin costura en horizontal.
 * Sustituye en la app a la textura del GLB, cuyo perfil de edificios parecía una sierra.
 */
export function exteriorPixels(n: number): Uint8Array {
  const out = new Uint8Array(n * n * 4);
  const wave = (u: number, parts: readonly (readonly [number, number, number])[]) => parts.reduce((s, [k, a, ph]) => s + a * Math.sin(2 * Math.PI * (k * u + ph)), 0);
  const step = (edge: number, soft: number, h: number) => {
    const t = Math.min(1, Math.max(0, (edge + soft - h) / (2 * soft)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < n; y++) {
    // Fila 0 = suelo; la textura cubre 4 m de alto.
    const h = ((y + 0.5) / n) * 4;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      let v = 1 - 0.14 * Math.min(1, Math.max(0, (h - 1.4) / 2.6));
      const layer = (tone: number, k: number) => (v += (tone - v) * k);
      layer(0.84, step(1.75 + wave(u, [[1, 0.16, 0], [2, 0.07, 0.3]]), 0.12, h));
      layer(0.72, step(1.4 + wave(u, [[1, 0.1, 0.45], [3, 0.05, 0.1]]), 0.1, h));
      layer(0.56, step(1.05 + wave(u, [[5, 0.05, 0], [8, 0.035, 0.2]]), 0.09, h));
      const i = (y * n + x) * 4;
      out[i] = out[i + 1] = out[i + 2] = Math.round(255 * v);
      out[i + 3] = 255;
    }
  }
  return out;
}

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import type { Plugin } from 'vite';

/** Genera sw.js con la lista de todo lo que hay que guardar para funcionar sin conexión. */
function serviceWorker(): Plugin {
  return {
    name: 'mygym-sw',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const publicFiles = readdirSync('public');
      const hash = createHash('sha256').update(readFileSync('scripts/sw.js'));
      for (const f of publicFiles) hash.update(readFileSync(`public/${f}`));
      hash.update(readFileSync('index.html'));
      const built = Object.keys(bundle)
        .filter((f) => f !== 'index.html')
        .sort();
      hash.update(built.join());
      const files = ['./', ...publicFiles, ...built];
      const source = readFileSync('scripts/sw.js', 'utf8')
        .replace("'mygym-__VERSION__'", `'mygym-${hash.digest('hex').slice(0, 12)}'`)
        .replace('= __FILES__', `= ${JSON.stringify(files)}`);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// `base` relativo para que el build funcione en GitHub Pages bajo /<repo>/.
export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
  build: {
    chunkSizeWarningLimit: 1700,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/](three|@react-three)[\\/]/ },
            { name: 'remotion', test: /node_modules[\\/](remotion|@remotion)[\\/]/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});

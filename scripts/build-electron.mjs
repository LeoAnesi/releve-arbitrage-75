import { build } from 'esbuild';

const commun = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron'],
  loader: { '.xlsx': 'binary', '.jpg': 'dataurl' },
};
await build({ ...commun, entryPoints: ['electron/main.ts'], outfile: 'dist/main.cjs' });
await build({ ...commun, entryPoints: ['electron/preload.ts'], outfile: 'dist/preload.cjs' });

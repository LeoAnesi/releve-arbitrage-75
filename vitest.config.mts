import angular from '@analogjs/vite-plugin-angular';
import { defineConfig } from 'vitest/config';

process.env['TZ'] = 'Europe/Paris';

export default defineConfig({
  // `fastCompile` ne vérifie pas les types : `npm run types` et `ng build` s'en chargent.
  plugins: [angular({ tsconfig: 'tsconfig.spec.json', fastCompile: true })],
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'metier', environment: 'node', include: ['tests/*.test.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'interface',
          environment: 'jsdom',
          include: ['tests/interface/*.test.ts'],
          setupFiles: ['tests/interface/preparation.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['electron/**/*.ts', 'shared/**/*.ts', 'src/app/**/*.ts'],
      exclude: [
        '**/*.d.ts',
        // Assemblage d'Electron et pilotage d'une vraie fenêtre : couverts par `npm run test:e2e`.
        'electron/ihand.ts',
        'electron/interface.ts',
        'electron/main.ts',
        'electron/preload.ts',
      ],
      thresholds: { branches: 100, lines: 100 },
    },
  },
});

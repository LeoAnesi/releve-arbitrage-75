import { defineConfig } from 'vitest/config';

process.env['TZ'] = 'Europe/Paris';

/** Pour Stryker : seulement les tests sans interface, sans la compilation Angular qui les ralentirait. */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/*.test.ts'],
  },
});

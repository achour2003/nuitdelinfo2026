import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // LCOV is what SonarCloud reads (défi E).
      reporter: ['text', 'lcov'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.ts'],
      // Entry point only wires things together; covered by the app tests.
      exclude: ['src/server.ts'],
    },
  },
});

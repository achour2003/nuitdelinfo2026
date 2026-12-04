import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Contract (docs/devops.md §5): the browser calls the backend through the relative /api prefix.
// In prod Caddy strips /api; in dev this proxy does the same towards Fastify on :3000.
// Never Anthropic directly (défi A: no API key in the browser).
const BACKEND = process.env.BACKEND_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: BACKEND, changeOrigin: true, rewrite: (path) => path.replace(/^\/api/, '') },
    },
  },
  build: {
    chunkSizeWarningLimit: 6000,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/setupTests.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/main.tsx', 'src/setupTests.ts', 'src/vite-env.d.ts'],
    },
  },
});

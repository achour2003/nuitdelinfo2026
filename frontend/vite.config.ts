import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Backend (Fastify) runs on :3000 in dev. The browser only ever talks to our own
// backend routes — never to Anthropic directly (défi A: no API key in the browser).
const BACKEND = process.env.BACKEND_URL ?? 'http://localhost:3000';
const proxied = ['/ai', '/logs', '/progress', '/score'];

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: Object.fromEntries(proxied.map((p) => [p, { target: BACKEND, changeOrigin: true }])),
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

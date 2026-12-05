import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Node environment: the tested code is pure logic and server route handlers.
// 'server-only' is a Next.js marker import; outside Next it must resolve to an empty module.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'server-only': fileURLToPath(new URL('./test/stubs/server-only.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
  },
});

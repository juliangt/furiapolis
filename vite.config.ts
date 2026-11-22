import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Vite and Vitest share a single config (https://vitest.dev/config/).
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    // Pure logic (core/) runs without DOM; component tests will need happy-dom.
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});

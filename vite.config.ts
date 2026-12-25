import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths let the build run from any folder, including GitHub Pages.
  base: './',
  build: { target: 'es2022' },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/lib/types.ts', 'src/main.ts'],
      reporter: ['text-summary', 'text'],
      thresholds: { lines: 80, functions: 80, statements: 80, branches: 75 },
    },
  },
});

import { defineConfig } from 'vitest/config';

/** Talks to the real city services, so it is kept out of the normal test run. */
export default defineConfig({ test: { include: ['tests/live/**/*.test.ts'], testTimeout: 40_000 } });

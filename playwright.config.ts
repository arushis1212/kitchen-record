import { defineConfig, devices } from '@playwright/test';

const PORT = 4319;

/** Runs against a finished build: `npm run build` first. City answers are faked in the tests. */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  webServer: { command: 'npm run preview', url: `http://localhost:${PORT}`, reuseExistingServer: false },
});

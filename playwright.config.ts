import { defineConfig, devices } from '@playwright/test';

const PORT = 5173;
const HOST = '127.0.0.1';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  // Cold Vite dev-server compilation of the lazy laboratory chunks can take
  // several seconds when eight workers start at once. Assertions still fail
  // on any wrong state; they just wait longer for the first chunk to load.
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://${HOST}:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: `npm run dev -- --host ${HOST} --port ${PORT} --strictPort`,
    url: `http://${HOST}:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});

import { defineConfig } from '@playwright/test';

const baseURL = process.env.NEON_TEST_URL ?? 'http://127.0.0.1:3000';

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.browser.ts',
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    baseURL,
    launchOptions: {
      executablePath: process.env.NEON_CHROMIUM,
      args: ['--enable-unsafe-swiftshader', '--no-sandbox'],
    },
  },
  webServer: process.env.NEON_TEST_URL ? undefined : {
    command: 'npm run preview -- --port 3000 --strictPort',
    url: baseURL,
    reuseExistingServer: true,
  },
});

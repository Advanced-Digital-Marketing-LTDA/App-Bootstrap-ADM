import { defineConfig, devices } from '@playwright/test';

const url = 'http://127.0.0.1:4341';

// Needs a build.
export default defineConfig({
  testDir: 'tests/browser',
  timeout: 300_000,
  use: { baseURL: url },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  webServer: {
    command: 'node build/index.js',
    env: { HOST: '127.0.0.1', PORT: '4341', ORIGIN: url },
    url: `${url}/healthz`,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});

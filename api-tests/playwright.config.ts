import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3100';

export default defineConfig({
  testDir: './specs',
  workers: 1,
  retries: 0,
  outputDir: '../test-results/api',
  reporter: [
    ['list'],
    ['html', { outputFolder: '../playwright-report/api', open: 'never' }],
    ['json', { outputFile: '../test-results/api/results.json' }],
  ],
  use: { baseURL },
  webServer: {
    name: 'Lab API',
    command: 'node api/server.mjs',
    cwd: '..',
    env: { LAB_DUPLICATE_TASKS: '0', LAB_DEDUP_BY_TEXT: '0' },
    url: `${baseURL}/health`,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
});

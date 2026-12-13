import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';
import androidConfig from '../../playwright.config';

const root = resolve(__dirname, '../..');
const servers = Array.isArray(androidConfig.webServer) ? androidConfig.webServer : [androidConfig.webServer];

export default defineConfig({
  ...androidConfig,
  testDir: './variants',
  webServer: servers.flatMap(server => server ? [{ ...server, cwd: root }] : []),
});

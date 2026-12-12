import { expect } from '@playwright/test';
import { appPackage, test } from './support/android';
import { ReadyScreen } from './support/ready-screen';

test('opens the native Android app and checks the local health API', async ({ android, request }) => {
  await test.step('Appium reads the ready title by accessibility ID', async () => {
    const screen = new ReadyScreen(android);
    expect(await screen.readTitle()).toBe('Mobile QA Lab is ready');
    expect(await android.execute('mobile: getCurrentPackage')).toBe(appPackage);
  });

  await test.step('Playwright API client gets 200 OK from /health', async () => {
    const response = await request.get('/health', { timeout: 5_000 });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });
});

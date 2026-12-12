import { test as base } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { remote } from 'webdriverio';

export const appPackage = 'com.mobileqalab';

export const test = base.extend<{
  android: WebdriverIO.Browser;
  appIntentArguments: string | undefined;
}>({
  appIntentArguments: [undefined, { option: true }],
  android: async ({ appIntentArguments }, use) => {
    const serial = process.env.ANDROID_SERIAL;
    if (!serial || !/^emulator-\d+$/.test(serial)) {
      throw new Error('Set ANDROID_SERIAL to the dedicated Android emulator (e.g. emulator-5556)');
    }
    const apk = resolve('android/app/build/outputs/apk/release/app-release.apk');
    if (!existsSync(apk)) {
      throw new Error(`Missing APK at ${apk}. Build it with Gradle before running the smoke test.`);
    }

    const driver = await remote({
      hostname: '127.0.0.1',
      port: 4723,
      path: '/',
      logLevel: 'warn',
      connectionRetryCount: 0,
      connectionRetryTimeout: 90_000,
      capabilities: {
        platformName: 'Android',
        'appium:automationName': 'UiAutomator2',
        'appium:udid': serial,
        'appium:app': apk,
        'appium:appPackage': appPackage,
        'appium:appActivity': '.MainActivity',
        ...(appIntentArguments ? { 'appium:optionalIntentArguments': appIntentArguments } : {}),
        'appium:fullReset': true,
      },
    });
    try {
      await use(driver);
    } finally {
      await driver.deleteSession();
    }
  },
});

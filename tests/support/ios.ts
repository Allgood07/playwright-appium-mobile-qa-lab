import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { remote } from 'webdriverio';
import { test as assignmentTest } from './assignment-run';

export const iosBundleId = 'com.mobileqalab.ios';

export const test = assignmentTest.extend<{ ios: WebdriverIO.Browser }>({
  ios: [async ({ run }, use) => {
    const udid = process.env.IOS_SIMULATOR_UDID;
    if (!udid || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(udid)) {
      throw new Error('Set IOS_SIMULATOR_UDID to the booted iPhone simulator UDID');
    }
    const app = resolve('ios/DerivedData/Build/Products/Release-iphonesimulator/MobileQaLab.app');
    if (!existsSync(app)) throw new Error(`Build the Release simulator app first: ${app}`);

    const driver = await remote({
      hostname: '127.0.0.1',
      port: 4723,
      path: '/',
      logLevel: 'warn',
      connectionRetryCount: 0,
      connectionRetryTimeout: 230_000,
      capabilities: {
        platformName: 'iOS',
        'appium:automationName': 'XCUITest',
        'appium:udid': udid,
        'appium:app': app,
        'appium:bundleId': iosBundleId,
        'appium:processArguments': { args: ['--lab-run-id', run.id] },
        'appium:derivedDataPath': resolve('ios/DerivedData/WDA'),
        'appium:wdaLaunchTimeout': 120_000,
        'appium:maxTypingFrequency': 15,
        'appium:forceAppLaunch': true,
        'appium:shouldTerminateApp': true,
        'appium:fullReset': false,
        'appium:resetOnSessionStartOnly': true,
      },
    });
    try {
      await use(driver);
    } finally {
      await driver.deleteSession();
    }
  }, { timeout: 240_000 }],
});

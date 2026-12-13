import { expect } from '@playwright/test';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { remote } from 'webdriverio';
import { appPackage } from './android';
import { test as assignmentTest } from './assignment-run';

const exec = promisify(execFile);
const activity = `${appPackage}/.MainActivity`;

type ColdAndroid = {
  driver: WebdriverIO.Browser;
  restart: (runId: string, phase: string) => Promise<void>;
};
type Snapshot = {
  attempts: Array<{ submissionId: string; outcome: string }>;
  tasks: Array<{ taskId: string; submissionId: string; text: string }>;
};

export const test = assignmentTest.extend<{
  coldAndroid: ColdAndroid;
  otherRun: { id: string; observe: (name: string) => Promise<Snapshot> };
}>({
  otherRun: async ({ request }, use, testInfo) => {
    const id = randomUUID();
    const path = `/test/runs/${id}`;
    expect((await request.put(path)).status()).toBe(201);
    try {
      await use({ id, async observe(name) {
        const response = await request.get(path);
        expect(response.status()).toBe(200);
        await testInfo.attach(name, { body: await response.body(), contentType: 'application/json' });
        return response.json();
      } });
    } finally {
      const deleteStatus = (await request.delete(path)).status();
      const subsequentGetStatus = (await request.get(path)).status();
      await testInfo.attach('other-run-cleanup', {
        contentType: 'application/json', body: JSON.stringify({ id, deleteStatus, subsequentGetStatus }),
      });
      expect([deleteStatus, subsequentGetStatus]).toEqual([204, 404]);
    }
  },
  coldAndroid: async ({ run, otherRun }, use, testInfo) => {
    const serial = process.env.ANDROID_SERIAL;
    if (!serial || !/^emulator-\d+$/.test(serial)) throw new Error('Set ANDROID_SERIAL to a dedicated Android emulator');
    const apk = resolve('android/app/build/outputs/apk/release/app-release.apk');
    if (!existsSync(apk)) throw new Error(`Missing APK at ${apk}`);
    const adb = async (...args: string[]) => (await exec('adb', ['-s', serial, ...args], { timeout: 30_000 })).stdout.trim();
    async function pid() {
      try {
        const out = await adb('shell', 'pidof', appPackage);
        if (!/^\d+$/.test(out)) throw new Error(`Unexpected app PID: ${out}`);
        return Number(out);
      } catch (error) {
        // adb forwards pidof exit 1 when the target process is not running.
        if (error && typeof error === 'object' && 'code' in error && error.code === 1 &&
            'stdout' in error && !String(error.stdout).trim() && 'stderr' in error && !String(error.stderr).trim()) return null;
        throw error;
      }
    }
    async function installTimes() {
      const status = await adb('shell', 'dumpsys', 'package', appPackage);
      const times = [...status.matchAll(/^\s*(firstInstallTime|lastUpdateTime)=(.+)$/gm)].map(match => match[0].trim());
      expect(times.map(line => line.split('=')[0])).toEqual(expect.arrayContaining(['firstInstallTime', 'lastUpdateTime']));
      return times;
    }
    const launch = (runId: string) => adb('shell', 'am', 'start', '-W', '-n', activity, '--es', 'runId', runId);
    const stop = () => adb('shell', 'am', 'force-stop', appPackage);

    // Install exactly once before any submission. The session never resets the app.
    await adb('install', '-r', apk);
    const installed = await installTimes();
    const driver = await remote({
      hostname: '127.0.0.1', port: 4723, path: '/', logLevel: 'warn',
      connectionRetryCount: 0, connectionRetryTimeout: 90_000,
      capabilities: {
        platformName: 'Android', 'appium:automationName': 'UiAutomator2', 'appium:udid': serial,
        'appium:appPackage': appPackage, 'appium:appActivity': '.MainActivity',
        'appium:autoLaunch': false, 'appium:noReset': true, 'appium:fullReset': false,
        'appium:dontStopAppOnReset': true,
      },
    });
    try {
      await stop();
      expect(await launch(run.id)).toContain('Status: ok');
      await use({ driver, async restart(runId, phase) {
        expect([run.id, otherRun.id]).toContain(runId);
        const before = await pid();
        expect(before, 'app was running before force-stop').not.toBeNull();
        await stop();
        await expect.poll(pid, { message: 'pidof after force-stop and before launch' }).toBeNull();
        const launchOutput = await launch(runId);
        expect(launchOutput).toContain('LaunchState: COLD');
        const after = await pid();
        expect(after).not.toBeNull();
        expect(after, 'new PID after cold launch').not.toBe(before);
        const afterInstall = await installTimes();
        expect(afterInstall).toEqual(installed);
        await testInfo.attach(phase, {
          contentType: 'application/json',
          body: JSON.stringify({ runId, before, stopped: null, after, launchOutput,
            installTimes: afterInstall, session: driver.sessionId }, null, 2),
        });
      } });
    } finally {
      await driver.deleteSession();
    }
  },
});

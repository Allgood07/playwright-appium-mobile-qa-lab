import { expect } from '@playwright/test';
import { iosBundleId, test } from './support/ios';
import { IosAssignmentScreen } from './support/ios-assignment-screen';

const assignment = 'Проверить остаток льда к вечерней смене';
const unconfirmed = 'Подтверждение не получено';
const foreground = 4;
// XCUIApplicationState: a background process may still be running or already suspended.
const background = [2, 3];

test('iOS resumes the same assignment and retries without duplicating its task', async ({ ios, run }, testInfo) => {
  const screen = new IosAssignmentScreen(ios);
  const target = { bundleId: iosBundleId };
  const attachUI = async (name: string) => testInfo.attach(name, {
    body: Buffer.from(await ios.takeScreenshot(), 'base64'), contentType: 'image/png',
  });

  const first = await test.step('Send once and observe the first dropped response and stored task', async () => {
    expect(await run.observe()).toEqual({ attempts: [], tasks: [] });
    expect(await screen.enterDraft(assignment)).toBe(assignment);
    let state: Awaited<ReturnType<typeof run.observe>>;
    try {
      await screen.send();
      expect(await screen.readUnconfirmed()).toBe(unconfirmed);
    } finally {
      state = await run.observe('ios-server-after-send');
    }
    expect(state.attempts).toEqual([{ submissionId: expect.any(String), outcome: 'response-dropped' }]);
    expect(state.tasks).toEqual([{
      taskId: expect.any(String), submissionId: state.attempts[0].submissionId, text: assignment,
    }]);
    return state;
  });

  await test.step('Observe foreground → background → foreground without relaunching the app', async () => {
    const states: Array<{ phase: string; state: number }> = [];
    async function waitForState(phase: string, allowed: number[]) {
      let observed = 0;
      try {
        await expect.poll(async () => {
          const state: unknown = await ios.execute('mobile: queryAppState', target);
          if (typeof state !== 'number') throw new Error('XCUITest did not report a numeric app state');
          observed = state;
          return allowed.includes(observed);
        }, { message: `${phase}: expected XCUITest state ${allowed.join(' or ')}` }).toBe(true);
      } finally {
        states.push({ phase, state: observed });
      }
    }
    async function activeApp() {
      const info: unknown = await ios.execute('mobile: activeAppInfo');
      if (!info || typeof info !== 'object' || !('pid' in info) || typeof info.pid !== 'number' ||
          !('bundleId' in info) || typeof info.bundleId !== 'string') {
        throw new Error('XCUITest did not report the active app PID and bundle ID');
      }
      expect(info.bundleId).toBe(iosBundleId);
      expect(info.pid).toBeGreaterThan(0);
      return { pid: info.pid, bundleId: info.bundleId };
    }
    let before: Awaited<ReturnType<typeof activeApp>> | undefined;
    let after: Awaited<ReturnType<typeof activeApp>> | undefined;
    try {
      await waitForState('before Home', [foreground]);
      before = await activeApp();
      await ios.execute('mobile: pressButton', { name: 'home' });
      await waitForState('after Home', background);
      await ios.execute('mobile: activateApp', target);
      await waitForState('after activation', [foreground]);
      after = await activeApp();
      expect(after.pid, 'the app is resumed, not relaunched').toBe(before.pid);
    } finally {
      await testInfo.attach('ios-app-states', {
        contentType: 'application/json', body: JSON.stringify({ states, before, after }, null, 2),
      });
    }
  });

  await test.step('Before Retry the draft and first API records are unchanged', async () => {
    const beforeRetry = await run.observe('ios-server-before-retry');
    expect(await screen.readDraft()).toBe(assignment);
    expect(await screen.readUnconfirmed()).toBe(unconfirmed);
    expect(await screen.isRetryVisible()).toBe(true);
    expect(await screen.isRetryEnabled()).toBe(true);
    expect(beforeRetry).toEqual(first);
    await attachUI('ios-ui-before-retry');
  });

  await test.step('Retry once; UI confirms before checking the two attempts and task count', async () => {
    let after: Awaited<ReturnType<typeof run.observe>>;
    try {
      await screen.retry();
      expect(await screen.readConfirmation()).toBe('Поручение принято');
    } finally {
      after = await run.observe('ios-server-after-retry');
      await attachUI('ios-ui-after-retry');
    }
    const { submissionId } = first.attempts[0];
    expect(after.attempts).toEqual([
      { submissionId, outcome: 'response-dropped' },
      { submissionId, outcome: 'ack-sent' },
    ]);
    expect(after.tasks.length, 'stored tasks after iOS Retry').toBe(1);
    expect(after.tasks).toEqual(first.tasks);
  });
});

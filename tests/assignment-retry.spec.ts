import { expect } from '@playwright/test';
import { appPackage } from './support/android';
import { test } from './support/assignment-run';
import { AssignmentScreen } from './support/assignment-screen';

const assignment = 'Проверить остаток льда к вечерней смене';
const unconfirmed = 'Подтверждение не получено';
const foreground = 4;
const background = 3;

test('one submission, two attempts, one task', async ({ android, run }, testInfo) => {
  const screen = new AssignmentScreen(android);
  const attachJson = (name: string, data: unknown) =>
    testInfo.attach(name, { contentType: 'application/json', body: JSON.stringify(data, null, 2) });

  const before = await test.step('The first response is lost after one task is stored', async () => {
    expect(await run.observe()).toEqual({ attempts: [], tasks: [] });
    await screen.sendNew(assignment);
    expect(await screen.readUnconfirmed()).toBe(unconfirmed);
    expect(await screen.isRetryVisible()).toBe(true);

    const state = await run.observe();
    await attachJson('server-before-background', state);
    expect(state.attempts).toHaveLength(1);
    expect(state.attempts[0]).toEqual({ submissionId: expect.any(String), outcome: 'response-dropped' });
    expect(state.tasks).toEqual([{
      taskId: expect.any(String), submissionId: state.attempts[0].submissionId, text: assignment,
    }]);
    return state;
  });

  await test.step('The Android app moves to the background and returns with its draft intact', async () => {
    const states: unknown[] = [];
    async function waitForState(expected: number) {
      let observed: unknown;
      await expect.poll(async () => {
        observed = await android.execute('mobile: queryAppState', { appId: appPackage });
        return observed;
      }, { timeout: 10_000 }).toBe(expected);
      states.push(observed);
    }
    await waitForState(foreground);
    await android.execute('mobile: pressKey', { keycode: 3 }); // KEYCODE_HOME
    await waitForState(background);
    await android.execute('mobile: activateApp', { appId: appPackage });
    await waitForState(foreground);
    await attachJson('android-app-states', states);
    expect(await screen.readDraft()).toBe(assignment);
    expect(await screen.readUnconfirmed()).toBe(unconfirmed);
    expect(await screen.isRetryVisible()).toBe(true);
  });

  await test.step('Server state is unchanged before manual Retry', async () => {
    const beforeManualRetry = await run.observe('server-before-manual-retry');
    expect(beforeManualRetry).toEqual(before);
  });

  await test.step('Retry confirms in UI; the API must show two attempts and one task', async () => {
    await screen.retry();
    expect(await screen.readConfirmation()).toBe('Поручение принято');
    await testInfo.attach('confirmed-android-ui', {
      body: Buffer.from(await android.takeScreenshot(), 'base64'), contentType: 'image/png',
    });

    const after = await run.observe();
    await attachJson('server-after-retry', after);
    const { submissionId } = before.attempts[0];
    expect(after.attempts).toEqual([
      { submissionId, outcome: 'response-dropped' },
      { submissionId, outcome: 'ack-sent' },
    ]);
    expect(after.tasks.length, 'stored tasks after retry').toBe(1);
    expect(after.tasks).toEqual(before.tasks);
  });
});

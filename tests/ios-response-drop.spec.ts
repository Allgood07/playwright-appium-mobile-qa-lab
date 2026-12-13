import { expect } from '@playwright/test';
import { AssignmentScreen } from './support/assignment-screen';
import { test } from './support/ios';

const assignment = 'Проверить остаток льда к вечерней смене';

test('iOS shows a lost response after one native Send while the API stores one task', async ({ ios, run }, testInfo) => {
  const screen = new AssignmentScreen(ios);
  expect(await run.observe()).toEqual({ attempts: [], tasks: [] });

  let after: Awaited<ReturnType<typeof run.observe>>;
  try {
    await test.step('Enter and read back the exact text through the native field', async () => {
      const input = await ios.$('~assignment-input');
      await input.waitForDisplayed({ timeout: 15_000 });
      await input.click();
      await expect.poll(() => ios.isKeyboardShown()).toBe(true);
      await input.setValue(assignment);
      expect(await input.getAttribute('value')).toBe(assignment);
    });
    await test.step('Tap Send once and observe the lost response; do not tap Retry', async () => {
      await (await ios.$('~assignment-send')).click();
      expect(await screen.readUnconfirmed()).toBe('Подтверждение не получено');
      expect(await screen.isRetryVisible()).toBe(true);
      expect(await (await ios.$('~assignment-retry')).isEnabled()).toBe(true);
    });
  } finally {
    // Capture the actual attempt sequence even if iOS shows an unexpected UI state.
    after = await run.observe('ios-after-one-send');
    await testInfo.attach('ios-ui-after-one-send', {
      body: Buffer.from(await ios.takeScreenshot(), 'base64'), contentType: 'image/png',
    });
  }

  await test.step('Independently verify one dropped attempt and its stored task through the API', async () => {
    expect(after.attempts, 'exactly one attempt after one Send').toHaveLength(1);
    const { submissionId } = after.attempts[0];
    expect(submissionId).toBeTruthy();
    expect(after.attempts[0].outcome).toBe('response-dropped');
    expect(after.tasks).toEqual([{ taskId: expect.any(String), submissionId, text: assignment }]);
  });
});

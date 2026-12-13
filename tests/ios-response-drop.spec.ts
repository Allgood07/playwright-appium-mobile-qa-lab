import { expect } from '@playwright/test';
import { test } from './support/ios';
import { IosAssignmentScreen } from './support/ios-assignment-screen';

const assignment = 'Проверить остаток льда к вечерней смене';

test('iOS shows a lost response after one native Send while the API stores one task', async ({ ios, run }, testInfo) => {
  const screen = new IosAssignmentScreen(ios);
  expect(await run.observe()).toEqual({ attempts: [], tasks: [] });

  let after: Awaited<ReturnType<typeof run.observe>>;
  try {
    await test.step('Enter and read back the exact text through the native field', async () => {
      expect(await screen.enterDraft(assignment)).toBe(assignment);
    });
    await test.step('Tap Send once and observe the lost response; do not tap Retry', async () => {
      await screen.send();
      expect(await screen.readUnconfirmed()).toBe('Подтверждение не получено');
      expect(await screen.isRetryVisible()).toBe(true);
      expect(await screen.isRetryEnabled()).toBe(true);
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

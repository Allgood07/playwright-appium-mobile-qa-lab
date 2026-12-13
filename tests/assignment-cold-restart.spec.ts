import { expect } from '@playwright/test';
import { test } from './support/android-cold';
import { AssignmentScreen } from './support/assignment-screen';

const assignment = 'Проверить остаток льда к вечерней смене';
const unconfirmed = 'Подтверждение не получено';
const emptyRun = { attempts: [], tasks: [] };

test('Android cold launch restores a pending assignment until a manual Retry confirms it', async ({ coldAndroid, run, otherRun }, testInfo) => {
  const { driver, restart } = coldAndroid;
  const screen = new AssignmentScreen(driver);
  const attachUI = async (name: string) => testInfo.attach(name, {
    contentType: 'image/png', body: Buffer.from(await driver.takeScreenshot(), 'base64'),
  });
  const sendAndWait = async () => {
    await screen.sendNew(assignment);
    expect(await screen.readUnconfirmed()).toBe(unconfirmed);
  };
  const expectPending = async () => {
    expect(await screen.readDraft(), 'restored draft after cold launch').toBe(assignment);
    expect(await screen.readUnconfirmed()).toBe(unconfirmed);
    expect(await screen.isRetryVisible()).toBe(true);
    expect(await (await driver.$('~assignment-retry')).isEnabled()).toBe(true);
  };
  const expectNoPending = async () => {
    expect(await screen.readDraft()).toBe('');
    expect(await (await driver.$('~assignment-unconfirmed')).isDisplayed()).toBe(false);
    expect(await screen.isRetryVisible()).toBe(false);
  };

  const first = await test.step('Send once and record the original submission and stored task', async () => {
    expect(await run.observe()).toEqual(emptyRun);
    await sendAndWait();
    const snapshot = await run.observe('api-before-first-stop');
    await attachUI('ui-before-first-stop');
    expect(snapshot.attempts).toEqual([{ submissionId: expect.any(String), outcome: 'response-dropped' }]);
    expect(snapshot.tasks).toEqual([{ taskId: expect.any(String), submissionId: snapshot.attempts[0].submissionId, text: assignment }]);
    return snapshot;
  });

  await test.step('Cold-launch the same run and check the draft and unchanged API before Retry', async () => {
    await restart(run.id, 'android-first-cold-launch');
    const snapshot = await run.observe('api-after-first-cold-launch');
    await screen.readDraft(); // Wait for the native form, even on the unfixed APK.
    await attachUI('ui-after-first-cold-launch');
    await expectPending();
    expect(snapshot).toEqual(first);
    expect(await run.observe('api-before-manual-retry')).toEqual(first);
  });

  const confirmed = await test.step('Retry once; confirmation reuses the original submission and task', async () => {
    await screen.retry();
    expect(await screen.readConfirmation()).toBe('Поручение принято');
    const snapshot = await run.observe('api-after-manual-retry');
    await attachUI('ui-after-manual-retry');
    const { submissionId } = first.attempts[0];
    expect(snapshot.attempts).toEqual([
      { submissionId, outcome: 'response-dropped' },
      { submissionId, outcome: 'ack-sent' },
    ]);
    expect(snapshot.tasks).toEqual(first.tasks);
    return snapshot;
  });

  await test.step('A second cold launch does not resurrect the confirmed assignment or send again', async () => {
    await restart(run.id, 'android-second-cold-launch');
    await expectNoPending();
    expect(await run.observe('api-after-second-cold-launch')).toEqual(confirmed);
    await attachUI('ui-after-second-cold-launch');
  });

  await test.step('Another run may store the same text without leaking its pending state across run IDs', async () => {
    await restart(otherRun.id, 'android-launch-other-run');
    await expectNoPending();
    expect(await otherRun.observe('api-other-run-before-send')).toEqual(emptyRun);
    await sendAndWait();
    const other = await otherRun.observe('api-other-run-pending');
    expect(other.attempts).toHaveLength(1);
    const { submissionId: otherSubmissionId } = other.attempts[0];
    expect(otherSubmissionId).toBeTruthy();
    expect(otherSubmissionId).not.toBe(first.attempts[0].submissionId);
    expect(other).toEqual({
      attempts: [{ submissionId: otherSubmissionId, outcome: 'response-dropped' }],
      tasks: [{ taskId: expect.any(String), submissionId: otherSubmissionId, text: assignment }],
    });
    await restart(run.id, 'android-return-to-confirmed-run');
    await expectNoPending();
    expect(await run.observe('api-original-run-after-isolation')).toEqual(confirmed);
    await restart(otherRun.id, 'android-return-to-other-pending-run');
    await expectPending();
    expect(await otherRun.observe('api-other-run-after-isolation')).toEqual(other);
  });
});

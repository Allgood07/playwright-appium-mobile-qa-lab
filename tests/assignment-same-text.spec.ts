import { expect } from '@playwright/test';
import { test } from './support/assignment-run';
import { AssignmentScreen } from './support/assignment-screen';

const assignment = 'Проверить остаток льда к вечерней смене';
const unconfirmed = 'Подтверждение не получено';
const confirmed = 'Поручение принято';

test('two independent Sends with the same text create two tasks', async ({ android, run }) => {
  const screen = new AssignmentScreen(android);

  const first = await test.step('Send A loses its first response but stores a task', async () => {
    await screen.sendNew(assignment);
    expect(await screen.readUnconfirmed()).toBe(unconfirmed);

    const state = await run.observe();
    expect(state.attempts).toEqual([{ submissionId: expect.any(String), outcome: 'response-dropped' }]);
    expect(state.tasks).toEqual([{
      taskId: expect.any(String), submissionId: state.attempts[0].submissionId, text: assignment,
    }]);
    return state;
  });

  await test.step('Retry A shows acceptance', async () => {
    await screen.retry();
    expect(await screen.readConfirmation()).toBe(confirmed);
  });

  const a = first.attempts[0].submissionId;
  const attemptsA = [
    { submissionId: a, outcome: 'response-dropped' },
    { submissionId: a, outcome: 'ack-sent' },
  ];

  const { before, b } = await test.step('Send B with the same text loses its first response', async () => {
    const before = await run.observe('server-before-second-send');
    await screen.sendNew(assignment);
    expect(await screen.readUnconfirmed()).toBe(unconfirmed);

    const afterSend = await run.observe('server-after-second-send');
    expect(afterSend.attempts).toHaveLength(3);
    const b = afterSend.attempts[2].submissionId;
    expect(b).toEqual(expect.any(String));
    expect(b).not.toBe('');
    expect(b).not.toBe(a);
    expect(afterSend.attempts).toEqual([
      ...attemptsA,
      { submissionId: b, outcome: 'response-dropped' },
    ]);
    return { before, b };
  });

  await test.step('Retry B shows acceptance', async () => {
    await screen.retry();
    expect(await screen.readConfirmation()).toBe(confirmed);
  });

  const after = await run.observe('server-after-second-retry');
  await test.step('The API records A, A, B, B with the same B ID observed before Retry', async () => {
    expect(before.attempts).toEqual(attemptsA);
    expect(after.attempts).toEqual([
      ...attemptsA,
      { submissionId: b, outcome: 'response-dropped' },
      { submissionId: b, outcome: 'ack-sent' },
    ]);
  });

  await test.step('The API stores one task per independent Send without changing A', async () => {
    expect(before.tasks).toEqual(first.tasks);
    expect(after.tasks.length, 'stored tasks after two independent Sends (Stage D)').toBe(2);
    const taskA = after.tasks.find(task => task.submissionId === a);
    const taskB = after.tasks.find(task => task.submissionId === b);
    expect(taskA).toEqual(before.tasks[0]);
    expect(taskB).toEqual({ taskId: expect.any(String), submissionId: b, text: assignment });
    expect(taskB?.taskId).not.toBe(taskA?.taskId);
  });
});

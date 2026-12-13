import { expect, test as base, type APIResponse } from '@playwright/test';
import { randomUUID } from 'node:crypto';

type Submission = { submissionId: string; text: string };
type Task = Submission & { taskId: string };
type Snapshot = {
  attempts: Array<{ submissionId: string; outcome: string }>;
  tasks: Task[];
};
type Delivery =
  | { kind: 'response'; status: number; body: string }
  | { kind: 'error'; message: string };

type Run = {
  deliver: (label: string, submission: Submission) => Promise<Delivery>;
  observe: (label: string) => Promise<Snapshot>;
};

const test = base.extend<{ run: Run }>({
  run: async ({ request }, use, testInfo) => {
    const id = randomUUID();
    const path = `/test/runs/${id}`;
    const submitPath = `/runs/${id}/submissions`;
    const attach = (name: string, data: unknown) => testInfo.attach(name, {
      contentType: 'application/json', body: JSON.stringify(data, null, 2),
    });
    const created = await request.put(path);
    expect(created.status(), 'create a new isolated API run').toBe(201);
    try {
      await use({
        async deliver(label, submission) {
          let response: APIResponse;
          try {
            response = await request.post(submitPath, {
              data: submission, maxRetries: 0, timeout: 5_000, failOnStatusCode: false,
            });
          } catch (error) {
            const result: Delivery = { kind: 'error', message: error instanceof Error ? error.message : String(error) };
            await attach(label, { request: { method: 'POST', path: submitPath, body: submission }, result });
            return result;
          }
          const result: Delivery = { kind: 'response', status: response.status(), body: await response.text() };
          await attach(label, { request: { method: 'POST', path: submitPath, body: submission }, result });
          return result;
        },
        async observe(label) {
          const response = await request.get(path);
          const body = await response.text();
          await attach(label, { request: { method: 'GET', path }, status: response.status(), body });
          expect(response.status(), 'observe the current run independently of delivery responses').toBe(200);
          return JSON.parse(body) as Snapshot;
        },
      });
    } finally {
      const deleteStatus = (await request.delete(path)).status();
      const subsequentGetStatus = (await request.get(path)).status();
      await attach('run-cleanup', { id, deleteStatus, subsequentGetStatus });
      expect([deleteStatus, subsequentGetStatus], 'DELETE this run, then verify it is absent').toEqual([204, 404]);
    }
  },
});

// This is the transport symptom of the server closing the socket before headers.
// A timeout or connection refusal does not qualify; tests also verify the matching server record.
function isDropped(result: Delivery): boolean {
  return result.kind === 'error' && /^apiRequestContext\.post: socket hang up(?:\r?\n|$)/.test(result.message);
}

const text = 'Проверить остаток льда к вечерней смене';

test('F1: two concurrent deliveries of one submission keep one task', async ({ run }) => {
  const submission = { submissionId: randomUUID(), text };
  const deliveries = await Promise.all([
    run.deliver('client-a', submission),
    run.deliver('client-b', submission),
  ]);
  const snapshot = await run.observe('server-after-concurrent-deliveries');

  const acknowledgments = deliveries.filter(result => result.kind === 'response');
  expect(deliveries.filter(isDropped), 'one pre-response socket closure, regardless of client order').toHaveLength(1);
  expect(acknowledgments, 'the other client receives an HTTP acknowledgment').toHaveLength(1);
  expect(acknowledgments[0].status).toBe(200);
  expect(snapshot.attempts).toEqual([
    { submissionId: submission.submissionId, outcome: 'response-dropped' },
    { submissionId: submission.submissionId, outcome: 'ack-sent' },
  ]);
  expect(snapshot.tasks).toEqual([{ ...submission, taskId: expect.any(String) }]);
  expect(snapshot.tasks[0].taskId).toBeTruthy();
  expect(JSON.parse(acknowledgments[0].body)).toMatchObject({ taskId: snapshot.tasks[0].taskId });
});

test('F2: conflicting text cannot overwrite an existing submission', async ({ run }) => {
  const submission = { submissionId: randomUUID(), text };
  const original = await run.deliver('original-delivery', submission);
  const before = await run.observe('server-before-conflict');
  expect(isDropped(original), 'the original delivery is saved before its reply is lost').toBe(true);
  expect(before.attempts).toEqual([{ submissionId: submission.submissionId, outcome: 'response-dropped' }]);
  expect(before.tasks).toEqual([{ ...submission, taskId: expect.any(String) }]);
  expect(before.tasks[0].taskId).toBeTruthy();

  const conflict = await run.deliver('conflicting-delivery', { ...submission, text: 'Проверить остаток стаканов к вечерней смене' });
  const after = await run.observe('server-after-conflict');
  expect(conflict).toMatchObject({ kind: 'response', status: 409 });
  expect(after.tasks).toHaveLength(1);
  expect(after.tasks[0], '409 must leave the entire original task record unchanged').toEqual(before.tasks[0]);
});

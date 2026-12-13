import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { test as androidTest } from './android';

type Attempt = { submissionId: string; outcome: 'response-dropped' | 'ack-sent' };
type Task = { taskId: string; submissionId: string; text: string };
type RunState = { attempts: Attempt[]; tasks: Task[] };
type AssignmentRun = { id: string; observe: (attachmentName?: string) => Promise<RunState> };

export const test = androidTest.extend<{ run: AssignmentRun }>({
  run: async ({ request }, use, testInfo) => {
    const id = randomUUID();
    const route = `/test/runs/${id}`;
    const created = await request.put(route);
    expect(created.status(), 'allocate a new isolated run').toBe(201);
    try {
      await use({
        id,
        async observe(attachmentName) {
          const response = await request.get(route);
          if (attachmentName) {
            await testInfo.attach(attachmentName, { contentType: 'application/json', body: await response.body() });
          }
          expect(response.status(), 'observe only the current run').toBe(200);
          return response.json();
        },
      });
    } finally {
      const removed = await request.delete(route);
      const after = await request.get(route);
      const statuses = { id, deleteStatus: removed.status(), subsequentGetStatus: after.status() };
      await testInfo.attach('run-cleanup', { contentType: 'application/json', body: JSON.stringify(statuses, null, 2) });
      expect(statuses.deleteStatus, 'delete this run and its records').toBe(204);
      expect(statuses.subsequentGetStatus, 'verify the run no longer exists').toBe(404);
    }
  },
  appIntentArguments: async ({ run }, use) => {
    await use(`--es runId ${run.id}`);
  },
});

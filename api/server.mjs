import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const host = '127.0.0.1';
const port = 3100;
const duplicateMode = process.env.LAB_DUPLICATE_TASKS ?? '0';
if (!['0', '1'].includes(duplicateMode)) throw new Error('LAB_DUPLICATE_TASKS must be 0 or 1');
const textDedupMode = process.env.LAB_DEDUP_BY_TEXT ?? '0';
if (!['0', '1'].includes(textDedupMode)) throw new Error('LAB_DEDUP_BY_TEXT must be 0 or 1');
if (duplicateMode === '1' && textDedupMode === '1') {
  throw new Error('LAB_DUPLICATE_TASKS=1 and LAB_DEDUP_BY_TEXT=1 cannot be combined');
}

// This loopback-only lab keeps each run isolated, with no persistent storage.
const runs = new Map();
const runPath = /^\/test\/runs\/([0-9a-f-]{36})$/;
const submissionPath = /^\/runs\/([0-9a-f-]{36})\/submissions$/;

function json(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
}

async function readSubmission(request) {
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    if (body.length + chunk.length > 4096) {
      request.resume();
      return null;
    }
    body += chunk;
  }
  try {
    const { submissionId, text } = JSON.parse(body);
    if (typeof submissionId === 'string' && submissionId.length > 0 && submissionId.length <= 100 &&
        typeof text === 'string' && text.trim() && text.length <= 200) {
      return { submissionId, text };
    }
  } catch {
    // Invalid JSON or not an object.
  }
  return null;
}

async function handle(request, response) {
  const { method, url } = request;
  if (method === 'GET' && url === '/health') return json(response, 200, { status: 'ok' });

  const [, testRunId] = url.match(runPath) ?? [];
  if (testRunId) {
    const run = runs.get(testRunId);
    if (method === 'PUT') {
      if (run) return json(response, 409, { error: 'Run already exists' });
      runs.set(testRunId, { attempts: [], tasks: [], submittedTextById: new Map() });
      return json(response, 201, { runId: testRunId });
    }
    if (method === 'GET' && run) return json(response, 200, { attempts: run.attempts, tasks: run.tasks });
    if (method === 'DELETE' && runs.delete(testRunId)) return response.writeHead(204).end();
  }

  const [, runId] = url.match(submissionPath) ?? [];
  if (method === 'POST' && runId) {
    const submission = await readSubmission(request);
    const run = runs.get(runId);
    if (!run) return json(response, 404, { error: 'Run not found' });
    if (!submission) return json(response, 400, { error: 'Invalid submission' });

    const { submissionId, text } = submission;
    // A submission can be seen even when the storage control suppresses its task row.
    const previousText = run.submittedTextById.get(submissionId);
    const firstAttempt = previousText === undefined;
    if (!firstAttempt && previousText !== text) {
      return json(response, 409, { error: 'Submission ID already used for different text' });
    }

    const existing = run.tasks.find(task => textDedupMode === '1' ? task.text === text : task.submissionId === submissionId);
    const createTask = !existing || duplicateMode === '1';
    const task = createTask ? { taskId: randomUUID(), submissionId, text } : existing;
    if (createTask) run.tasks.push(task);
    if (firstAttempt) run.submittedTextById.set(submissionId, text);
    run.attempts.push({ submissionId, outcome: firstAttempt ? 'response-dropped' : 'ack-sent' });

    // Record the attempt before closing the connection without any response bytes.
    if (firstAttempt) return request.socket.destroy();
    return json(response, createTask ? 201 : 200, { taskId: task.taskId });
  }

  return json(response, 404, { error: 'Not found' });
}

createServer((request, response) => {
  handle(request, response).catch(error => {
    console.error(error);
    if (!response.headersSent && !response.destroyed) json(response, 500, { error: 'Server error' });
    else response.destroy();
  });
}).listen(port, host, () => {
  console.log(`Lab API listening at http://${host}:${port} (LAB_DUPLICATE_TASKS=${duplicateMode}, LAB_DEDUP_BY_TEXT=${textDedupMode})`);
});

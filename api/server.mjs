import { createServer } from 'node:http';

const host = '127.0.0.1';
const port = 3100;

createServer((request, response) => {
  const healthy = request.method === 'GET' && request.url === '/health';
  response.writeHead(healthy ? 200 : 404, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(healthy ? { status: 'ok' } : { error: 'Not found' }));
}).listen(port, host, () => {
  console.log(`Health API listening at http://${host}:${port}`);
});

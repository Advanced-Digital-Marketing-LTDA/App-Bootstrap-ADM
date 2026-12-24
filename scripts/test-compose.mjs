import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const app = mkdtempSync(join(tmpdir(), 'app-compose-'));
const env = {
  ...process.env,
  COMPOSE_PROJECT_NAME: `app-compose-${process.pid}`,
  ORIGIN: 'https://example.com',
  SERVICE_PASSWORD_POSTGRES: randomBytes(16).toString('hex'),
  SOURCE_COMMIT: 'a'.repeat(40)
};
function compose(args, stdout = 'inherit') {
  const result = spawnSync('docker', ['compose', '-f', 'compose.yaml', ...args], {
    cwd: app, env, encoding: 'utf8', stdio: ['ignore', stdout, 'inherit']
  });
  assert.equal(result.status, 0, `docker compose ${args[0]} failed`);
  return result.stdout?.trim();
}
const start = () => compose(['up', '--detach', '--wait', '--wait-timeout', '120']);
// Calls the app from inside its container, because compose.yaml publishes no host port.
const request = (path, method) => JSON.parse(compose(['exec', '-T', 'web', 'node', '-e',
  `fetch('http://127.0.0.1:3000${path}', { method: '${method}' }).then(async r => console.log(JSON.stringify({ status: r.status, body: await r.text() })))`
], 'pipe'));
const readJob = id => JSON.parse(compose(['exec', '-T', 'postgres', 'psql', '-U', 'app', '-d', 'app', '-tAc',
  `select json_build_object('state', state, 'output', output) from pgboss.job where id = '${id}'`
], 'pipe') || 'null');
async function waitForJob(id, attempts = 60) {
  const job = readJob(id);
  if (job?.state === 'completed') return job;
  assert.ok(attempts > 1, `job did not complete: ${JSON.stringify(job)}`);
  await delay(500);
  return waitForJob(id, attempts - 1);
}
function sendJob(value) {
  const response = request(`/send-job?value=${value}`, 'POST');
  assert.equal(response.status, 200, response.body);
  return JSON.parse(response.body).id;
}
try {
  cpSync(join(root, 'skills/app-bootstrap-adm/assets/app'), app, { recursive: true });
  const route = join(app, 'src/routes/send-job');
  mkdirSync(route);
  writeFileSync(join(route, '+server.ts'), `import { json } from '@sveltejs/kit';
import { sendJob } from '$lib/server/jobs';
export const POST = async ({ url }) => json({ id: await sendJob('example', { value: url.searchParams.get('value') }) });
`);
  compose(['build']);
  start();
  assert.equal(JSON.parse(request('/build.json', 'GET').body).commit, env.SOURCE_COMMIT);
  const first = sendJob('before');
  assert.deepEqual((await waitForJob(first)).output, { received: { value: 'before' } });

  // A deployment removes every container and keeps the volume.
  compose(['down']);
  start();
  assert.deepEqual(readJob(first), { state: 'completed', output: { received: { value: 'before' } } }, 'job was lost with its container');
  const second = sendJob('after');
  assert.deepEqual((await waitForJob(second)).output, { received: { value: 'after' } });
  console.log('Compose: app, worker, job completion and data kept after containers are replaced passed.');
} finally {
  spawnSync('docker', ['compose', '-f', 'compose.yaml', 'logs', '--tail', '50'], { cwd: app, env, stdio: 'inherit' });
  spawnSync('docker', ['compose', '-f', 'compose.yaml', 'down', '--volumes', '--rmi', 'local'], { cwd: app, env, stdio: 'inherit' });
  rmSync(app, { recursive: true, force: true });
}

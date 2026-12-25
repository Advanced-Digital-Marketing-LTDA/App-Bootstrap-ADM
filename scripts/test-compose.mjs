import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const docker = [
  '/usr/bin/docker', '/usr/local/bin/docker', '/opt/homebrew/bin/docker',
  'C:/Program Files/Docker/Docker/resources/bin/docker.exe'
].find(existsSync);
assert.ok(docker, 'Install Docker before running this check');
const app = mkdtempSync(join(tmpdir(), 'app-compose-'));
const env = {
  ...process.env,
  COMPOSE_PROJECT_NAME: `app-compose-${process.pid}`,
  ORIGIN: 'https://example.com',
  SERVICE_PASSWORD_POSTGRES: randomBytes(16).toString('hex'),
  SOURCE_COMMIT: 'a'.repeat(40)
};
const run = (args, stdout, changes) => spawnSync(docker, ['compose', '-f', 'compose.yaml', ...args], {
  cwd: app, env: { ...env, ...changes }, encoding: 'utf8', stdio: ['ignore', stdout, 'inherit']
});
function compose(args, stdout = 'inherit') {
  const result = run(args, stdout);
  assert.equal(result.status, 0, `docker compose ${args[0]} failed`);
  return result.stdout?.trim();
}
const start = () => compose(['up', '--detach', '--wait', '--wait-timeout', '120']);
const exec = (service, ...command) => compose(['exec', '-T', service, ...command], 'pipe');
const fetchFromApp = path => exec('web', 'node', '-e', `fetch('http://127.0.0.1:3000${path}').then(r => r.text()).then(console.log)`);
try {
  cpSync(join(root, 'skills/app-bootstrap-adm/assets/app'), app, { recursive: true });
  const route = join(app, 'src/routes/deployment-check');
  mkdirSync(route);
  writeFileSync(join(route, '+server.ts'), `import { db } from '$lib/server/db';
export const GET = async () => new Response((await db().query('select value from deployment_check')).rows[0].value);
`);
  for (const name of ['ORIGIN', 'SERVICE_PASSWORD_POSTGRES']) {
    assert.notEqual(run(['config', '--quiet'], 'inherit', { [name]: '' }).status, 0, `Compose accepted a blank ${name}`);
  }
  compose(['build']);
  start();
  assert.equal(JSON.parse(fetchFromApp('/build.json')).commit, env.SOURCE_COMMIT);
  exec('postgres', 'psql', '-U', 'app', '-d', 'app', '-v', 'ON_ERROR_STOP=1', '-c', "create table deployment_check as select 'kept' as value");
  assert.equal(fetchFromApp('/deployment-check'), 'kept');

  // A deployment removes every container and keeps the volume.
  compose(['down']);
  start();
  assert.equal(fetchFromApp('/deployment-check'), 'kept');
  console.log('Compose: app, database query and data kept after containers are replaced passed.');
} finally {
  run(['logs', '--tail', '50'], 'inherit');
  if (run(['down', '--volumes', '--rmi', 'local'], 'inherit').status !== 0) {
    console.error('docker compose down failed');
    process.exitCode = 1;
  }
  rmSync(app, { recursive: true, force: true });
}

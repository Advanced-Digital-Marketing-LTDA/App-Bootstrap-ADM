import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { sourceCommit } from '../skills/app-bootstrap-adm/assets/app/src/lib/server/commit.ts';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(root, 'skills/app-bootstrap-adm/assets/app');
assert.ok(existsSync(source), 'Missing copyable app template');
// A build accepts only a full commit SHA or local. One wrong character or length, or no value, is refused.
const pick = text => text[randomInt(text.length)];
for (let run = 0; run < 2000; run += 1) {
  const commit = Array.from({ length: 40 }, () => pick('0123456789abcdefABCDEF')).join('');
  assert.equal(sourceCommit(commit), commit);
  const at = randomInt(40);
  const damaged = [commit.slice(0, at), commit + pick(commit), commit.slice(0, at) + pick('gzGZ -_/\n') + commit.slice(at + 1), `${commit}\n`, `local${pick(commit)}`];
  for (const value of [...damaged, '', undefined]) assert.throws(() => sourceCommit(value), undefined, `accepted ${JSON.stringify(value)}`);
}
assert.equal(sourceCommit('local'), 'local');
const nodeDir = dirname(process.execPath);
const npm = ['../lib/node_modules/npm/bin/npm-cli.js', 'node_modules/npm/bin/npm-cli.js', '../share/nodejs/npm/bin/npm-cli.js']
  .map(path => join(nodeDir, path)).find(existsSync);
assert.ok(npm, 'Install npm alongside Node before running this check');
// Windows temp paths can use an 8.3 alias; Vite resolves source files to their full paths.
const app = realpathSync.native(mkdtempSync(join(tmpdir(), 'app-toolkit-')));
const env = { ...process.env, SOURCE_COMMIT: 'a'.repeat(40) };
let server;
let base;
const running = () => server.exitCode === null && server.signalCode === null;
async function waitForServer(attempts = 100, lastError = 'no response yet') {
  assert.ok(running(), `production server exited: ${server.exitCode ?? server.signalCode}`);
  if (base) {
    try {
      const response = await fetch(`${base}/healthz`, { signal: AbortSignal.timeout(1000) });
      if (response.ok && (await response.text()).trim() === 'ok') return;
      lastError = `health check answered ${response.status}`;
    } catch (error) {
      lastError = String(error);
    }
  }
  assert.ok(attempts > 1, `production server did not become ready: ${lastError}`);
  await delay(100);
  return waitForServer(attempts - 1, lastError);
}
function runNpm(args, changes) {
  const result = spawnSync(process.execPath, [npm, ...args], { cwd: app, env: { ...env, ...changes }, stdio: 'inherit' });
  assert.ifError(result.error);
  return result.status;
}
try {
  cpSync(source, app, { recursive: true });
  for (const args of [['ci', '--ignore-scripts', '--no-audit', '--no-fund'], ['run', 'check'], ['run', 'lint'], ['test']]) assert.equal(runNpm(args), 0, `npm ${args.join(' ')} failed`);
  console.log('The next build has no SOURCE_COMMIT and must fail.');
  assert.notEqual(runNpm(['run', 'build'], { SOURCE_COMMIT: undefined }), 0, 'a build without SOURCE_COMMIT passed');
  assert.equal(runNpm(['run', 'build']), 0, 'npm run build failed');
  server = spawn(process.execPath, ['build/index.js'], { cwd: app, env: { ...env, HOST: '127.0.0.1', PORT: '0', ORIGIN: 'https://example.com' }, stdio: ['ignore', 'pipe', 'inherit'] });
  let output = '';
  server.stdout.on('data', chunk => {
    process.stdout.write(chunk);
    output = (output + chunk).slice(-4096);
    const port = /127\.0\.0\.1:(\d+)/.exec(output)?.[1];
    if (port) base = `http://127.0.0.1:${port}`;
  });
  await waitForServer();
  const home = await fetch(base);
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-type'), /text\/html/);
  const html = await home.text();
  assert.equal([...html.matchAll(/<title>/g)].length, 1, 'Expected one document title');
  assert.match(html, /noindex/);
  const script = /"([^"\r\n]*_app\/immutable\/entry\/start[^"\r\n]+\.js)"/.exec(html)?.[1];
  assert.ok(script, 'Missing client hydration script');
  const asset = await fetch(new URL(script, base));
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type'), /javascript/);
  assert.equal((await fetch(`${base}/not-a-page`)).status, 404);
  const robots = await fetch(`${base}/robots.txt`);
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /Disallow: \//);
  const marker = await fetch(`${base}/build.json`);
  assert.equal(marker.status, 200);
  assert.equal((await marker.json()).commit, env.SOURCE_COMMIT);
  const health = await fetch(`${base}/healthz`);
  assert.match(health.headers.get('content-type'), /text\/plain/);
  console.log('Fresh app: install, check, lint, tests, build, standalone server, home, client asset, 404, health and source marker passed.');
} finally {
  if (server && running()) {
    server.kill('SIGTERM');
    await new Promise(resolve => server.once('exit', resolve));
  }
  rmSync(app, { recursive: true, force: true });
}

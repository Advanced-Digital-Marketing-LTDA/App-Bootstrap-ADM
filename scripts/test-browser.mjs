import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4330';
const commit = process.argv[2];
assert.match(commit ?? '', /^[a-f0-9]{40}$/, 'Pass the expected full source commit');
const home = await fetch(base);
assert.equal(home.status, 200);
assert.match(home.headers.get('content-type'), /text\/html/);
const html = await home.text();
const script = /"\.\/(_app\/immutable\/entry\/start\.[a-zA-Z0-9_-]+\.js)"/.exec(html)?.[1];
assert.ok(script, 'Missing client hydration script');
const asset = await fetch(`${base}/${script}`);
assert.equal(asset.status, 200);
assert.match(asset.headers.get('content-type'), /javascript/);
const health = await fetch(`${base}/healthz`);
assert.equal(health.status, 200);
assert.match(health.headers.get('content-type'), /text\/plain/);
assert.equal((await health.text()).trim(), 'ok');
assert.equal(health.headers.get('cache-control'), 'no-store');
const marker = await fetch(`${base}/build.json`);
assert.equal(marker.status, 200);
assert.match(marker.headers.get('content-type'), /application\/json/);
assert.equal((await marker.json()).commit, commit);
const robots = await fetch(`${base}/robots.txt`);
assert.equal(robots.status, 200);
assert.match(await robots.text(), /Disallow: \//);
const missing = await fetch(`${base}/not-a-page`);
assert.equal(missing.status, 404);

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
const pick = list => list[randomInt(list.length)];
const replies = {
  working: route => route.continue(),
  error: route => route.fulfill({ status: pick([400, 404, 500, 502, 503]), body: 'ok' }),
  wrong: route => route.fulfill({ status: 200, body: pick(['', 'no', 'okay', '<p>ok</p>']) }),
  lost: route => route.abort('failed'),
  late: () => {},
};

/** After any run of good and bad replies, the page shows the result of the latest one and the button works again. */
async function checkStatus(page) {
  const button = page.getByRole('button');
  const shown = { true: new Set(), false: new Set() };
  // One late reply, because the page waits seconds for it.
  const order = [...Array.from({ length: 30 }, () => pick(['working', 'error', 'wrong', 'lost'])), 'working'];
  order.splice(randomInt(order.length), 0, 'late');
  for (const name of order) {
    await page.unrouteAll();
    await page.route('**/healthz', replies[name]);
    await button.click();
    await page.waitForFunction(() => document.querySelector('main [aria-live]').textContent.trim() && !document.querySelector('button').disabled, null, { timeout: 7000 });
    shown[name === 'working'].add(await page.locator('main [aria-live]').innerText());
  }
  await page.unrouteAll();
  assert.ok(shown.true.size === 1 && shown.false.size > 0, `a working server showed ${shown.true.size} results`);
  assert.ok(!shown.false.has([...shown.true][0]), 'a failed check looks like a working server');
}
async function checkViewport(viewport) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // The browser logs a failed load for the health failures and the missing page below, and the starter has no icon.
  const expected = new Set([`${base}/healthz`, `${base}/not-a-page`, `${base}/favicon.ico`]);
  page.on('console', message => {
    if (message.type() === 'error' && !expected.has(message.location().url)) errors.push(message.text());
  });
  assert.equal((await page.goto(base, { waitUntil: 'networkidle' })).status(), 200);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow');
  await checkStatus(page);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  assert.equal((await page.goto(`${base}/not-a-page`, { waitUntil: 'networkidle' })).status(), 404);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow');
  await page.locator('main a').click();
  await page.getByRole('button').waitFor();
  assert.equal(new URL(page.url()).pathname, '/');
  assert.deepEqual(errors, []);
  await page.close();
}
try {
  const results = await Promise.allSettled([{ width: 1440, height: 900 }, { width: 390, height: 844 }].map(checkViewport));
  const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
  if (failures.length) throw new AggregateError(failures, `${failures.length} of ${results.length} viewports failed`);
} finally {
  await browser.close();
}
console.log('Production image: HTTP, client asset, marker, hydration, health results in random order, 404/home and desktop/mobile checks passed.');

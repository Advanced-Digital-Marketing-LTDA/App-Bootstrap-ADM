import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import * as fc from 'fast-check';

/** The address of every page without a parameter. */
const pages = readdirSync('src/routes', { recursive: true, encoding: 'utf8' })
  .map((path) => `/${path.replaceAll('\\', '/')}`)
  .filter((path) => path.endsWith('/+page.svelte') && !path.includes('['))
  .map((path) => path.replace(/\/\([^)]*\)/g, '').replace(/\/\+page\.svelte$/, '') || '/');

/** Presses the button and waits for the answer. */
async function check(page: Page) {
  const button = page.getByRole('button');
  const [ready, problem] = [page.getByRole('status'), page.getByRole('alert')];
  await button.click();
  await expect(ready.or(problem).filter({ hasText: /\S/ })).toHaveCount(1);
  await expect(button).toBeEnabled();
  return { ready: (await ready.innerText()) !== '', problem: (await problem.innerText()) !== '' };
}

const space = fc.string({ unit: fc.constantFrom(' ', '\n', '\t'), maxLength: 3 });
const healthy = fc.tuple(space, space).map(([before, after]) => `${before}ok${after}`);
const body = fc.oneof(healthy, fc.string({ unit: 'grapheme' }), fc.constantFrom('OK', 'not ok', 'okay', ''));
// 0 stands for a connection that breaks. An answer with status 204, 205 or 304 has no text.
const status = fc.oneof(fc.constant(200), fc.integer({ min: 200, max: 599 }).filter((code) => ![204, 205].includes(code) && (code < 300 || code >= 400)), fc.constant(0));

test('the server counts as ready exactly when its last answer says so', async ({ page }) => {
  await page.goto('/');
  expect(await check(page)).toEqual({ ready: true, problem: false });
  await fc.assert(
    fc.property(status, body, async (code, text) => {
      await page.unrouteAll();
      await page.route('**/healthz', (route) =>
        code === 0 ? route.abort() : route.fulfill({ status: code, contentType: 'text/plain; charset=utf-8', body: text }),
      );
      const ready = code >= 200 && code < 300 && text.trim() === 'ok';
      expect(await check(page)).toEqual({ ready, problem: !ready });
    }),
  );
});

test('a server that never answers counts as unavailable, and is asked once at a time', async ({ page }) => {
  let asked = 0;
  await page.route('**/healthz', () => {
    asked += 1;
  });
  await page.goto('/');
  await page.getByRole('button').click();
  await expect(page.getByRole('button')).toBeDisabled();
  await expect(page.getByRole('alert')).not.toBeEmpty({ timeout: 15_000 });
  await expect(page.getByRole('button')).toBeEnabled();
  expect(asked).toBe(1);
});

test('every page fits the screen and has only working links, also the one for a wrong address', async ({ page }) => {
  expect(pages.length).toBeGreaterThan(0);
  for (const path of [...pages, '/not-a-page']) {
    expect((await page.goto(path))?.status()).toBe(pages.includes(path) ? 200 : 404);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const links = await page.locator('a[href]').evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href));
    if (!pages.includes(path)) expect(links).not.toEqual([]);
    for (const link of links.filter((href) => new URL(href).origin === new URL(page.url()).origin)) {
      expect((await page.request.get(link)).status(), link).toBe(200);
    }
  }
});

test('an address that leads nowhere is answered as the visitor’s mistake, never as a failure of the server', async ({ request }) => {
  const segment = fc.oneof(fc.string({ unit: 'grapheme', minLength: 1 }).map(encodeURIComponent), fc.stringMatching(/^[a-z%0-9]{1,9}$/));
  await fc.assert(
    fc.property(fc.array(segment, { minLength: 1, maxLength: 4 }), async (segments) => {
      const answer = await request.get(`/nowhere-${segments.join('/')}`);
      expect(answer.status()).toBeGreaterThanOrEqual(400);
      expect(answer.status()).toBeLessThan(500);
    }),
  );
});

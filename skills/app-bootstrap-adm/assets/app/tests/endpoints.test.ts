import * as fc from 'fast-check';
import { expect, test, vi } from 'vitest';

const sha = fc.string({ unit: fc.constantFrom(...'0123456789abcdef'), minLength: 40, maxLength: 40 });

test('the build says which commit it came from', () =>
  fc.assert(
    fc.property(sha, async (commit) => {
      vi.resetModules();
      vi.doMock('$app/env/private', () => ({ SOURCE_COMMIT: commit }));
      const { GET, prerender } = await import('../src/routes/build.json/+server');
      expect(await GET().json()).toEqual({ commit });
      // Otherwise a running server would answer, and the address would depend on its settings.
      expect(prerender).toBe(true);
    }),
  ));

test('the health check is answered by the running server each time, with text that nothing may store', async () => {
  const { GET, prerender } = await import('../src/routes/healthz/+server');
  const answer = GET();
  expect(prerender).toBe(false);
  expect(answer.ok).toBe(true);
  expect(answer.headers.get('content-type')).toMatch(/^text\/plain/);
  expect(answer.headers.get('cache-control')).toBe('no-store');
  expect((await answer.text()).trim()).toBe('ok');
});

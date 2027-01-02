import { setImmediate } from 'node:timers/promises';
import * as fc from 'fast-check';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { startPostgres } from './postgres';

let postgres: Awaited<ReturnType<typeof startPostgres>>;
beforeAll(async () => {
  postgres = await startPostgres();
});
afterAll(() => postgres.stop());
afterEach(() => {
  vi.restoreAllMocks();
});

const shutDown = () => process.emit('sveltekit:shutdown' as never);

/** The app's database module as a server that has just started loads it. */
async function started(url: string | undefined) {
  vi.resetModules();
  vi.doMock('$app/env/private', () => ({ DATABASE_URL: url }));
  return (await import('../src/lib/server/db')).db;
}

// Postgres stores every character but the zero byte.
const value = fc.string({ unit: 'binary' }).filter((text) => !text.includes('\0') && text.isWellFormed());
const values = fc.array(value, { minLength: 1, maxLength: 15 });
const read = async (db: Awaited<ReturnType<typeof started>>, given: string[]) =>
  Promise.all(given.map(async (text) => (await db().query<{ value: string }>('select $1::text as value', [text])).rows[0].value));

test('every query gets its own answer, and all share one pool', () =>
  fc.assert(
    fc.property(values, async (given) => {
      const db = await started(postgres.url);
      const pool = db();
      expect(await read(db, given)).toEqual(given);
      expect(db()).toBe(pool);
      shutDown();
    }),
  ));

test('a server that lost its database connections works again when the database is back', () =>
  fc.assert(
    fc.property(fc.array(values, { minLength: 2, maxLength: 4 }), async (rounds) => {
      const lost = vi.spyOn(console, 'error').mockImplementation(() => {});
      const db = await started(postgres.url);
      for (const given of rounds) {
        expect(await read(db, given)).toEqual(given);
        lost.mockClear();
        await postgres.restart();
        await vi.waitFor(() => expect(lost).toHaveBeenCalled());
      }
      shutDown();
    }),
    { numRuns: 25 },
  ));

test('a server that stops leaves no connection open', () =>
  fc.assert(
    fc.property(values, async (given) => {
      const db = await started(postgres.url);
      await read(db, given);
      expect(postgres.connections()).toBeGreaterThan(0);
      shutDown();
      await vi.waitFor(() => expect(postgres.connections()).toBe(0));
      await expect(read(db, given)).rejects.toThrow();
    }),
  ));

test('without a connection string, only using the database fails, and it names the setting', () =>
  fc.assert(
    fc.property(fc.constantFrom(undefined, ''), fc.integer({ min: 1, max: 5 }), async (url, uses) => {
      const db = await started(url);
      for (let use = 0; use < uses; use += 1) expect(() => db()).toThrow('DATABASE_URL');
      await setImmediate();
    }),
  ));

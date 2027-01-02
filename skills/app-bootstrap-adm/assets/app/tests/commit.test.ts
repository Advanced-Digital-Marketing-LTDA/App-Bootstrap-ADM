import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { sourceCommit } from '../src/lib/server/commit';

const digit = fc.constantFrom(...'0123456789abcdefABCDEF');
const sha = fc.string({ unit: digit, minLength: 40, maxLength: 40 });
const isDigit = (character: string) => /^[0-9a-f]$/i.test(character);

test('a full commit SHA, or local, is kept as it is', () =>
  fc.assert(
    fc.property(fc.oneof(sha, fc.constant('local')), (commit) => {
      expect(sourceCommit(commit)).toBe(commit);
    }),
  ));

test('a commit SHA with one wrong character is refused', () =>
  fc.assert(
    fc.property(sha, fc.nat(39), fc.string({ unit: 'binary', minLength: 1, maxLength: 1 }).filter((character) => !isDigit(character)), (commit, at, wrong) => {
      expect(() => sourceCommit(commit.slice(0, at) + wrong + commit.slice(at + 1))).toThrow();
    }),
  ));

test('a commit SHA of another length is refused', () =>
  fc.assert(
    fc.property(sha, fc.nat(39), fc.string({ unit: digit, minLength: 1, maxLength: 40 }), (commit, length, more) => {
      for (const wrong of [commit.slice(1), commit.slice(0, length), commit + more]) expect(() => sourceCommit(wrong)).toThrow();
    }),
  ));

test('anything around a valid value, or no value, is refused', () =>
  fc.assert(
    fc.property(fc.oneof(sha, fc.constant('local')), fc.string({ unit: 'binary', maxLength: 5 }), fc.string({ unit: 'binary', maxLength: 5 }), (commit, before, after) => {
      fc.pre(before + after !== '');
      expect(() => sourceCommit(before + commit + after)).toThrow();
      expect(() => sourceCommit(undefined)).toThrow();
    }),
  ));

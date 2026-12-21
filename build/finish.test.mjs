import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finish, normalizeText, isTest } from './finish.mjs';

test('Cyrillic schwa becomes Latin only in Latin-script text', () => {
  assert.equal(normalizeText('Әli və әmi', 'Latn'), 'Əli və əmi');
  assert.equal(normalizeText('Әли', 'Cyrl'), 'Әли');
});

test('text is put in NFC', () => {
  assert.equal(normalizeText('c\u0327ay', 'Latn'), 'çay');
});

const row = (id, text, extra = {}) => ({ id, text, needs_review: false, words: text.split(' ').length, ...extra });
const part = (name, rows) => ({ name, rows, script: () => 'Latn', group: (r) => r.id });

test('drops exact duplicates across parts, keeps the first', () => {
  const [a, b] = finish([
    part('a', [row('1', 'Bir iki üç'), row('2', 'bir  iki üç')]),
    part('b', [row('3', 'Bir iki üç'), row('4', 'dörd beş')]),
  ]);
  assert.deepEqual(a.train.map((r) => r.id), ['1']);
  assert.equal(a.stats.duplicates, 1);
  assert.deepEqual(b.train.map((r) => r.id), ['4']);
});

test('rows that need review, or are short, never go to test', () => {
  const long = Array(60).fill('söz').join(' ');
  assert.equal(isTest({ needs_review: true, words: 60 }, 'g'), false);
  assert.equal(isTest({ needs_review: false, words: 10 }, 'g'), false);
  // about 1% of groups land in test
  let n = 0;
  for (let i = 0; i < 10000; i++) if (isTest({ needs_review: false, words: 60, text: long }, `g${i}`)) n++;
  assert.ok(n > 50 && n < 160, `${n} of 10000`);
});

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

test('a row in test at 1% stays in test at 5%', () => {
  const r = { needs_review: false, words: 60 };
  let at1 = 0;
  let at5 = 0;
  for (let i = 0; i < 10000; i++) {
    const in1 = isTest(r, `g${i}`, 1);
    const in5 = isTest(r, `g${i}`, 5);
    if (in1) assert.ok(in5, `g${i}`);
    at1 += in1;
    at5 += in5;
  }
  assert.ok(at5 > 400 && at5 < 600, `${at5} of 10000`);
  assert.ok(at1 < at5);
});

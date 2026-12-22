import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, tatoebaRow } from '../collectors/sentences.mjs';

test('clean puts Cyrillic ә right and drops Cyrillic sentences', () => {
  assert.equal(clean('  Sizә   söz verirәm. '), 'Sizə söz verirəm.');
  assert.equal(clean('Мән сәни севирәм.'), null);
  assert.equal(clean('123'), null);
});

test('a Tatoeba line keeps its author and page for the CC BY credit', () => {
  const r = tatoebaRow('1184221\taze\tNə var, nə yox?\tImp\t2011-10-19 06:29:28\t\\N', '2026-12-22');
  assert.equal(r.id, 'tatoeba-1184221');
  assert.equal(r.author, 'Imp');
  assert.equal(r.url, 'https://tatoeba.org/sentences/show/1184221');
  assert.equal(r.license, 'CC-BY-2.0-FR');
  assert.equal(r.words, 4);
  assert.equal(tatoebaRow('1\ttur\tMerhaba\tx\t\\N\t\\N', '2026-12-22'), null);
});

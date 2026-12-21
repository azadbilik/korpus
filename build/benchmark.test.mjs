import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strip, sentences, ambiguous, makeCloze, rng } from './benchmark.mjs';

test('strips the Azerbaijani letters, keeping case', () => {
  assert.equal(strip('Şəhər çıxış Ağ Ölkə İş'), 'Seher cixis Ag Olke Is');
});

test('splits prose at sentence ends and verse at lines', () => {
  assert.deepEqual(sentences('Bir cümlə. İkinci cümlə!\nŞeir misrası'), ['Bir cümlə.', 'İkinci cümlə!', 'Şeir misrası']);
});

test('marks words whose stripped form has two common spellings', () => {
  const sp = new Map([
    ['seher', new Map([['səhər', 60], ['şəhər', 40]])],
    ['kitab', new Map([['kitab', 100]])],
  ]);
  assert.deepEqual(ambiguous('Bu səhər kitab aldım', sp), [1]);
});

test('cloze options share the suffix, match frequency, and include the answer once', () => {
  const freq = new Map([['kitablar', 100], ['dağlar', 90], ['bağlar', 80], ['yollar', 120], ['güllər', 5]]);
  const bySuffix = new Map([['lar', ['kitablar', 'dağlar', 'bağlar', 'yollar']], ['lər', ['güllər']]]);
  const item = makeCloze('Biz orada köhnə kitablar gördük', freq, bySuffix, rng('t'));
  assert.ok(item);
  assert.equal(item.sentence, 'Biz orada köhnə ___ gördük');
  assert.equal(item.options[item.answer], 'kitablar');
  assert.equal(new Set(item.options).size, 4);
  assert.ok(item.options.every((o) => o.endsWith('lar')));
});

test('no cloze item when three suitable options cannot be found', () => {
  const freq = new Map([['kitablar', 100], ['dağlar', 90]]);
  const bySuffix = new Map([['lar', ['kitablar', 'dağlar']]]);
  assert.equal(makeCloze('Biz orada köhnə kitablar gördük', freq, bySuffix, rng('t')), null);
});

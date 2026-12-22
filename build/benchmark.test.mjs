import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strip, sentences, ambiguous, againstDictionary, clozeSlots, makeHardCloze, pairScore, rng } from './benchmark.mjs';

test('strips the Azerbaijani letters, keeping case', () => {
  assert.equal(strip('Şəhər çıxış Ağ Ölkə İş'), 'Seher cixis Ag Olke Is');
});

test('splits prose at sentence ends and verse at lines', () => {
  assert.deepEqual(sentences('Bir cümlə. İkinci cümlə!\nŞeir misrası'), ['Bir cümlə.', 'İkinci cümlə!', 'Şeir misrası']);
});

const sp = new Map([
  ['seher', new Map([['səhər', 60], ['şəhər', 40]])],
  ['kitab', new Map([['kitab', 100]])],
  ['i', new Map([['i', 500], ['ı', 100]])],
]);

test('marks words whose stripped form has two common spellings', () => {
  assert.deepEqual(ambiguous('Bu səhər kitab aldım', sp), [1]);
});

test('against the dictionary: only a real, less common spelling of a whole word', () => {
  assert.deepEqual(againstDictionary('Bu şəhər böyükdür', sp, [1]), [1]);
  assert.deepEqual(againstDictionary('Bu səhər soyuqdur', sp, [1]), []);
  // a letter of a spaced-out name is not a word
  assert.deepEqual(againstDictionary('M ə ş ə d ı', sp, [5]), []);
});

const freq = new Map([['köhnə', 50], ['kitablar', 100], ['yollar', 120], ['gördük', 40], ['otaqlar', 110], ['bağlar', 95], ['dağlar', 105]]);
const bySuffix = new Map([['blar', ['kitablar', 'otaqlar', 'bağlar', 'dağlar']]]);

test('cloze slots need a common lower-case word with bare words on both sides', () => {
  const slots = clozeSlots('Biz orada köhnə kitablar gördük', freq);
  assert.deepEqual(slots.map((s) => s.word), ['köhnə', 'kitablar']);
  assert.equal(slots[1].prev, 'köhnə');
  assert.equal(slots[1].next, 'gördük');
  // punctuation before the next word: no slot
  assert.deepEqual(clozeSlots('Biz orada köhnə kitablar, gördük', freq), []);
});

test('word-pair score: an unseen pair counts as half a use', () => {
  const pairs = new Map([['köhnə kitablar', 4], ['kitablar gördük', 2]]);
  assert.equal(pairScore(pairs, freq, 'köhnə', 'kitablar', 'gördük'), (4 / 50) * (2 / 100));
  assert.equal(pairScore(pairs, freq, 'köhnə', 'yollar', 'gördük'), (0.5 / 50) * (0.5 / 120));
});

test('hard cloze: distractors follow the word before, and word pairs miss the answer', () => {
  const pairs = new Map([['köhnə otaqlar', 9], ['otaqlar gördük', 9], ['köhnə bağlar', 9], ['bağlar gördük', 9],
    ['köhnə dağlar', 9], ['dağlar gördük', 9], ['köhnə kitablar', 1]]);
  const item = makeHardCloze('Biz orada köhnə kitablar gördük', freq, pairs, bySuffix, rng('t'));
  assert.ok(item);
  assert.equal(item.sentence, 'Biz orada köhnə ___ gördük');
  assert.equal(item.options[item.answer], 'kitablar');
  assert.equal(new Set(item.options).size, 4);
});

test('hard cloze: no item when too few words follow the word before', () => {
  const pairs = new Map([['köhnə otaqlar', 9], ['köhnə bağlar', 9], ['köhnə kitablar', 1]]);
  assert.equal(makeHardCloze('Biz orada köhnə kitablar gördük', freq, pairs, bySuffix, rng('t')), null);
});

test('hard cloze: no item when word pairs already pick the answer', () => {
  const pairs = new Map([['köhnə kitablar', 50], ['kitablar gördük', 50], ['köhnə otaqlar', 1], ['köhnə bağlar', 1], ['köhnə dağlar', 1]]);
  assert.equal(makeHardCloze('Biz orada köhnə kitablar gördük', freq, pairs, bySuffix, rng('t')), null);
});

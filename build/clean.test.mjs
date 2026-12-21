import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, closeLetterSpacing } from './clean.mjs';

test('joins hard-wrapped lines into one paragraph', () => {
  assert.equal(
    clean('Azərbaycan Respublikasının Milli Məclisi Azərbaycan Respublikası\nKonstitusiyasının 94-cü maddəsini\nrəhbər tutaraq qərara alır:'),
    'Azərbaycan Respublikasının Milli Məclisi Azərbaycan Respublikası Konstitusiyasının 94-cü maddəsini rəhbər tutaraq qərara alır:',
  );
});

test('starts a paragraph at an article or item', () => {
  assert.equal(
    clean('qərara alır:\nMaddə 1. Məcəllənin\nmaddəsində dəyişiklik edilsin\n1.1. 355-cü maddədə'),
    'qərara alır:\nMaddə 1. Məcəllənin maddəsində dəyişiklik edilsin\n1.1. 355-cü maddədə',
  );
});

test('drops page numbers and page breaks', () => {
  assert.equal(clean('Birinci cümlə bitdi.\n109\n\fİkinci cümlə.'), 'Birinci cümlə bitdi.\nİkinci cümlə.');
  // Inside a sentence the paragraph runs on over the break
  assert.equal(clean('tədbirlər planında\n\n109\n\fnəzərdə tutulmuş'), 'tədbirlər planında nəzərdə tutulmuş');
  assert.equal(clean('Başlıq\n\nYeni bölmə'), 'Başlıq\nYeni bölmə');
});

test('joins a word broken over the line, keeps hyphens after digits', () => {
  assert.equal(clean('aşağıdakı dəyişik-\nliklər edilsin'), 'aşağıdakı dəyişikliklər edilsin');
  assert.equal(clean('maddənin 355-\n4-cü hissəsi'), 'maddənin 355- 4-cü hissəsi');
});

test('closes up letter-spaced words, leaves ordinary text', () => {
  assert.equal(closeLetterSpacing('Q A N U N U'), 'QANUNU');
  assert.equal(closeLetterSpacing('Məclisi q ə r a r a a l ı r :'), 'Məclisi qərara alır :');
  assert.equal(closeLetterSpacing('o və bu'), 'o və bu');
});

test('a new sentence after a full stop starts a paragraph', () => {
  assert.equal(clean('Qanun qəbul edildi.\nNövbəti məsələ'), 'Qanun qəbul edildi.\nNövbəti məsələ');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decode, htmlToText, PEOPLE_LISTS, GARBLED } from './laws.mjs';

test('decodes each text by the code page it declares', () => {
  const utf8 = Buffer.from('<meta charset="utf-8"><body><p>Azərbaycan Respublikası</p></body>');
  assert.match(decode(utf8), /Azərbaycan Respublikası/);
  // ı is 0xFD in windows-1254, ý in windows-1252
  const cp1254 = Buffer.from([0x3c, 0x6d, 0x65, 0x74, 0x61, 0x20, ...Buffer.from('charset=windows-1254>'), 0x6b, 0xfd, 0x7a]);
  assert.match(decode(cp1254), /kız/);
});

test('Word HTML becomes one paragraph per line, entities resolved', () => {
  const html = '<html><head><style>p{}</style></head><body><p class=MsoNormal>Maddə\n1. K&ouml;hnə\nqanun</p><p>&Ccedil;ıxarış &laquo;bu&raquo;</p><table><tr><td>a</td><td>b</td></tr></table></body></html>';
  assert.equal(htmlToText(html), 'Maddə 1. Köhnə qanun\nÇıxarış «bu»\na b');
});

test('pardons, awards and honorary titles are lists of people', () => {
  assert.ok(PEOPLE_LISTS.test('Bir qrup məhkumun əfv edilməsi haqqında'));
  assert.ok(PEOPLE_LISTS.test('Azərbaycan Respublikasının orden və medalları ilə təltif edilməsi haqqında'));
  assert.ok(!PEOPLE_LISTS.test('Vergi Məcəlləsində dəyişiklik edilməsi haqqında'));
});

test('flags text decoded in the wrong code page', () => {
  assert.ok(GARBLED.test('Respublikasýnýn'));
  assert.ok(!GARBLED.test('Respublikasının'));
});

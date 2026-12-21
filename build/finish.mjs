/**
 * The last pass over a release's rows, shared by every part:
 *
 * - text in Unicode NFC, and the Cyrillic «ә/Ә» put right as Latin «ə/Ə» in Latin-script text
 *   (the two look the same, so they slip into typed text; to a model they are different letters);
 * - exact duplicates dropped (same text after collapsing white space and case), first one kept;
 * - a held-out `test` split of about 1%, from clean rows only, chosen by a hash of the row's group
 *   (the work itself, or the bill for its readings), so no group sits on both sides.
 *
 * Tried and left out: a share of words missing from a word list of the clean rows, as a scan
 * quality score. It measured archaic vocabulary, not OCR damage: Azerbaijani's suffixes make most
 * word forms rare anyway, and the usual OCR slips (c/ç, o/ö, ı/i) give real letters.
 */
import { createHash } from 'node:crypto';

export const TEST_PERCENT = 1;
const MIN_TEST_WORDS = 50;

const hash = (s) => createHash('sha1').update(s).digest();

/** Cyrillic schwa inside Latin-script text becomes the Latin letter */
export function normalizeText(text, script) {
  let t = text.normalize('NFC');
  if (script === 'Latn') t = t.replace(/ә/g, 'ə').replace(/Ә/g, 'Ə');
  return t;
}

/** Rows whose group hashes into the lowest TEST_PERCENT go to test, if they are clean and long enough */
export function isTest(row, group) {
  if (row.needs_review !== false || (row.words ?? 0) < MIN_TEST_WORDS) return false;
  return hash(`test:${group}`).readUInt16BE(0) % 100 < TEST_PERCENT;
}

/**
 * parts: [{ name, rows, script(row), group(row) }]. Returns, per part, { train, test, stats }.
 * Duplicates are looked for across all parts, in the order given.
 */
export function finish(parts) {
  const seen = new Set();
  return parts.map((p) => {
    const stats = { rows: 0, normalized: 0, duplicates: 0, train: 0, test: 0 };
    const train = [];
    const test = [];
    for (const r of p.rows) {
      stats.rows++;
      const before = r.text;
      r.text = normalizeText(r.text, p.script(r));
      if (r.text !== before) stats.normalized++;
      const key = hash(r.text.replace(/\s+/g, ' ').trim().toLocaleLowerCase('az')).toString('hex');
      if (seen.has(key)) {
        stats.duplicates++;
        continue;
      }
      seen.add(key);
      (isTest(r, p.group(r)) ? test : train).push(r);
    }
    stats.train = train.length;
    stats.test = test.length;
    return { name: p.name, train, test, stats };
  });
}

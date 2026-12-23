#!/usr/bin/env node
/**
 * A benchmark of how well a model knows Azerbaijani, made from the release's held-out test split
 * (Azerbaijani, Latin script) so no model has trained on it from this corpus.
 *
 * Two sets. The first, `cloze` and `diacritics` (2026-12-22), is frozen: its files are kept as
 * published and no longer rebuilt, so scores on it stay comparable. Its generator is in git at
 * commit 18e15c3. Claude Opus 5.5 scored about 97% on both, so this file now builds the hard set:
 *
 *   cloze_hard       a sentence with one word blanked and four options. The three wrong ones end in
 *                    the same four letters as the right one (the same inflection), are about as
 *                    common, and each is seen in the train split right after the word before the
 *                    blank, so each fits where it stands. Items a word-pair model (bigram counts
 *                    on both sides of the blank) gets right are dropped: what is left needs more
 *                    of the sentence than the words next to the blank.
 *   diacritics_hard  a sentence typed without Azerbaijani letters (ə→e, ı→i, ö→o, ü→u, ş→s, ç→c,
 *                    ğ→g); the model puts them back. Only sentences with at least one word whose
 *                    right spelling is not its most common one («seher» that is *şəhər* where
 *                    *səhər* is commoner), so a word list gets them wrong.
 *
 * Hard cloze items a reviewer found more than one option fitting are listed in
 * benchmark/review.jsonl (by `itemKey`) and left out; a dropped item is not replaced.
 *
 * Both lean to literature, two items in three where the texts allow: that is where models still
 * make mistakes. Word and word-pair counts come from the train split. Everything is seeded: the
 * same release gives the same items. Writes data/release/benchmark/{cloze,diacritics}_hard.jsonl.
 * The hard set is frozen too since 2026-12-23: `npm run build:release` keeps the published files
 * and runs this only with `--rebuild-hard`.
 *
 *   node build/benchmark.mjs [--items 1000]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const REL = path.resolve(import.meta.dirname, '../data/release');
const OUT = path.join(REL, 'benchmark');

const WORD = /^[\p{L}]+$/u;
const LETTERS = /[\p{L}]+/gu;
const STRIP = { ə: 'e', ı: 'i', ö: 'o', ü: 'u', ş: 's', ç: 'c', ğ: 'g', Ə: 'E', İ: 'I', Ö: 'O', Ü: 'U', Ş: 'S', Ç: 'C', Ğ: 'G' };
const AZ_EXTRA = /[əıöüşçğƏİÖÜŞÇĞ]/g;

export const lower = (s) => s.toLocaleLowerCase('az');
export const strip = (s) => s.replace(AZ_EXTRA, (c) => STRIP[c]);

/** A small seeded generator (mulberry32), so a release always yields the same items */
export function rng(seed) {
  let a = createHash('sha1').update(String(seed)).digest().readUInt32BE(0);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sentences of a text: prose split at sentence ends, verse at line ends */
export function sentences(text) {
  return text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?…])\s+(?=[\p{Lu}«“"—–-])/u))
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The word in a token, lower-cased, or null */
const wordOf = (tok) => {
  const m = tok.match(/[\p{L}]+/u);
  return m ? lower(m[0]) : null;
};

/**
 * Positions (in the whitespace-split sentence) of words whose stripped form has two or more real
 * spellings in the train split, the less common at least 5% of uses: «seher» is səhər or şəhər.
 * A word list gets the rest right; these need the sentence.
 */
export function ambiguous(sentence, spellings) {
  const out = [];
  sentence.split(/\s+/).forEach((tok, i) => {
    const w = wordOf(tok);
    if (!w) return;
    const m = spellings.get(strip(w));
    if (!m) return;
    const counts = [...m.values()].sort((a, b) => b - a);
    const total = counts.reduce((a, b) => a + b, 0);
    if (counts.length >= 2 && total >= 10 && counts[1] / total >= 0.05) out.push(i);
  });
  return out;
}

/**
 * Of the ambiguous positions, those where the sentence uses a spelling other than the most common
 * one, and a real one (at least 20 uses and 5% of its stripped form's), not a slip in the source.
 * Only whole words of three letters or more: not a letter of a spaced-out name («M ə ş ə d i»), not
 * a piece of a word with an apostrophe in it (Arabic in transcription, «əs’ədəkuma»).
 */
export function againstDictionary(sentence, spellings, positions) {
  const tokens = sentence.split(/\s+/);
  return positions.filter((i) => {
    if (!/^[«“"(]*[\p{L}]{3,}[.,;:!?»”")…]*$/u.test(tokens[i])) return false;
    const w = wordOf(tokens[i]);
    const m = spellings.get(strip(w));
    const ranked = [...m].sort((a, b) => b[1] - a[1]);
    const total = ranked.reduce((n, [, c]) => n + c, 0);
    const n = m.get(w) ?? 0;
    return ranked[0][0] !== w && n >= 20 && n / total >= 0.05;
  });
}

const wordCount = (s) => s.split(/\s+/).filter(Boolean).length;

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

/**
 * Azerbaijani in today's Latin spelling. Ergin's editions are left out: they give old Turkic texts
 * in Turkish scholarly transcription (â, k for q), which would test that, not Azerbaijani spelling.
 */
export const TRANSCRIBED_SOURCES = ['ergin'];
export const isAzLatin = (r) => (r.language ?? 'aze') === 'aze' && (r.script ?? 'Latn') === 'Latn' && !TRANSCRIBED_SOURCES.includes(r.source);

/** A blankable token: a lower-case word, optional closing punctuation */
const BLANKABLE = /^([\p{L}]+)([.,;:!?»”")…]*)$/u;
/** A neighbour that a word pair can be counted across: letters only, no punctuation between */
export const bare = (tok) => (/^[\p{L}]+$/u.test(tok) ? lower(tok) : null);

/**
 * Blank positions in a sentence that a hard cloze item can use: not the first or last word, a
 * lower-case word of five letters or more seen 20 times in train, with bare words on both sides
 */
export function clozeSlots(sentence, freq) {
  const tokens = sentence.split(/\s+/);
  const out = [];
  tokens.forEach((tok, i) => {
    if (i === 0 || i === tokens.length - 1) return;
    const m = tok.match(BLANKABLE);
    if (!m || m[1] !== lower(m[1]) || m[1].length < 5 || (freq.get(m[1]) ?? 0) < 20) return;
    const prev = bare(tokens[i - 1]);
    const next = m[2] ? null : bare(tokens[i + 1]);
    if (!prev || !next) return;
    out.push({ i, word: m[1], post: m[2], prev, next });
  });
  return out;
}

/**
 * How well a word fits between two neighbours by word-pair counts alone, P(w | prev) · P(next | w),
 * with a pair never seen counted as half a use so one unseen side does not zero the other
 */
export const pairScore = (pairs, freq, prev, w, next) =>
  (((pairs.get(`${prev} ${w}`) ?? 0.5) / (freq.get(prev) || 1)) * ((pairs.get(`${w} ${next}`) ?? 0.5) / (freq.get(w) || 1)));

/**
 * One hard cloze item for a sentence, or null. Distractors share the answer's last four letters,
 * are within a factor of three of its frequency, start differently, and each is seen after `prev`
 * in train. Drawn at random from those; an item the word-pair model answers
 * right is redrawn, a few times, then given up.
 */
export function makeHardCloze(sentence, freq, pairs, bySuffix, rand) {
  const tokens = sentence.split(/\s+/);
  const slots = clozeSlots(sentence, freq);
  const inSentence = new Set((sentence.match(LETTERS) ?? []).map(lower));
  while (slots.length) {
    const s = slots.splice(Math.floor(rand() * slots.length), 1)[0];
    const f = freq.get(s.word);
    const pool = (bySuffix.get(s.word.slice(-4)) ?? []).filter((w) =>
      w !== s.word &&
      !inSentence.has(w) &&
      Math.abs(w.length - s.word.length) <= 3 &&
      w.slice(0, 3) !== s.word.slice(0, 3) &&
      freq.get(w) >= f / 3 && freq.get(w) <= f * 3 &&
      pairs.has(`${s.prev} ${w}`));
    if (pool.length < 3) continue;
    for (let draw = 0; draw < 5; draw++) {
      const options = [s.word];
      while (options.length < 4) {
        const w = pool[Math.floor(rand() * pool.length)];
        if (!options.includes(w)) options.push(w);
      }
      const scores = options.map((o) => pairScore(pairs, freq, s.prev, o, s.next));
      if (scores[0] >= Math.max(...scores.slice(1))) continue;
      for (let k = options.length - 1; k > 0; k--) {
        const j = Math.floor(rand() * (k + 1));
        [options[k], options[j]] = [options[j], options[k]];
      }
      const blanked = tokens.map((t, i) => (i === s.i ? `___${s.post}` : t)).join(' ');
      return { sentence: blanked, options, answer: options.indexOf(s.word) };
    }
  }
  return null;
}

/** Word counts, word-pair counts (only pairs that touch a word in `keep`, if given), spellings */
export function trainCounts(keep) {
  const freq = new Map();
  const pairs = new Map();
  const spellings = new Map();
  for (const part of ['literature', 'parliament']) {
    for (const r of readJsonl(path.join(REL, part, 'train.jsonl'))) {
      if (!isAzLatin(r)) continue;
      for (const line of r.text.split('\n')) {
        let prev = null;
        for (const tok of line.split(/\s+/)) {
          const w = bare(tok);
          if (w && prev && (!keep || keep.has(prev) || keep.has(w))) {
            const k = `${prev} ${w}`;
            pairs.set(k, (pairs.get(k) ?? 0) + 1);
          }
          prev = w;
        }
        for (const t of line.match(LETTERS) ?? []) {
          if (!WORD.test(t)) continue;
          const l = lower(t);
          freq.set(l, (freq.get(l) ?? 0) + 1);
          const k = strip(l);
          if (!spellings.has(k)) spellings.set(k, new Map());
          spellings.get(k).set(l, (spellings.get(k).get(l) ?? 0) + 1);
        }
      }
    }
  }
  return { freq, pairs, spellings };
}

/** Three single letters in a row: a spaced-out name or heading («H a c ı  İ b r a h i m») */
const SPACED = /(^|\s)\p{L}\s+\p{L}\s+\p{L}(\s|$)/u;

/** A cloze item's key for the review list: its blanked sentence and right answer */
export const itemKey = (x) => createHash('sha1').update(`${x.sentence}\n${x.options[x.answer]}`).digest('hex').slice(0, 16);

/** Keys of items the review left out */
export function reviewedOut(file = path.resolve(import.meta.dirname, '../benchmark/review.jsonl')) {
  return new Set(readJsonl(file).map((r) => r.key));
}

/** Candidate sentences from the test split: 8 to 40 words, no long numbers, no spaced-out letters */
export function testSentences() {
  const out = [];
  for (const part of ['literature', 'parliament']) {
    for (const r of readJsonl(path.join(REL, part, 'test.jsonl'))) {
      if (!isAzLatin(r)) continue;
      const pool = sentences(r.text).filter((s) => {
        const n = wordCount(s);
        return n >= 8 && n <= 40 && !/\d{3,}/.test(s) && !SPACED.test(s);
      });
      out.push({ part, r, pool });
    }
  }
  return out;
}

/** The bare words of some sentences: word pairs are counted only around these, or they would not fit in memory */
export function neighbourWords(texts) {
  const keep = new Set();
  for (const s of texts) {
    for (const tok of s.split(/\s+/)) {
      const w = bare(tok.replace(/^[«“"(]+|[.,;:!?»”")…]+$/gu, ''));
      if (w) keep.add(w);
    }
  }
  return keep;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argItems = process.argv.indexOf('--items');
  const ITEMS = argItems > 0 ? Number(process.argv[argItems + 1]) : 1000;
  const PER_DOC = 40;
  // A handful of words (yəni/yeni, necə/neçə) would fill the diacritics set otherwise
  const PER_WORD = 8;
  const perWord = new Map();

  const docs = testSentences();
  const { freq, pairs, spellings } = trainCounts(neighbourWords(docs.flatMap((d) => d.pool)));
  const bySuffix = new Map();
  for (const [w, n] of freq) {
    if (n < 10 || w.length < 5) continue;
    const k = w.slice(-4);
    if (!bySuffix.has(k)) bySuffix.set(k, []);
    bySuffix.get(k).push(w);
  }

  const rand = rng('azadbilik-korpus-benchmark-hard-1');
  const cloze = [];
  const diacritics = [];
  for (const { part, r, pool } of docs) {
    let c = 0;
    let d = 0;
    for (const s of pool) {
      const meta = { source_id: r.id, part, genre: r.genre ?? r.section ?? null };
      // A sentence that suits the diacritics set goes there first: there are fewer of them
      const amb = ambiguous(s, spellings);
      const against = againstDictionary(s, spellings, amb);
      const hardWords = against.map((i) => wordOf(s.split(/\s+/)[i]));
      // «I» starting a lower-case word is a slip for «İ» in the source («Iskəndər»): not a test of the model
      if (d < PER_DOC && !/(^|\s)[«“"(]*I\p{Ll}/u.test(s) && hardWords.some((w) => (perWord.get(w) ?? 0) < PER_WORD)) {
        for (const w of hardWords) perWord.set(w, (perWord.get(w) ?? 0) + 1);
        diacritics.push({ input: strip(s), target: s, ambiguous_words: amb, against_dictionary: against, ...meta });
        d++;
        continue;
      }
      if (c < PER_DOC) {
        const item = makeHardCloze(s, freq, pairs, bySuffix, rand);
        if (item) {
          cloze.push({ ...item, ...meta });
          c++;
        }
      }
    }
  }

  // Up to ITEMS, two literature items to one parliament while both last, shuffled within each part
  // by the seeded generator so no single text fills the front
  const shuffle = (a) => {
    for (let k = a.length - 1; k > 0; k--) {
      const j = Math.floor(rand() * (k + 1));
      [a[k], a[j]] = [a[j], a[k]];
    }
    return a;
  };
  const balance = (items) => {
    const lit = shuffle(items.filter((x) => x.part === 'literature'));
    const parl = shuffle(items.filter((x) => x.part === 'parliament'));
    const out = [];
    while (out.length < ITEMS && (lit.length || parl.length)) {
      for (let k = 0; k < 2 && lit.length && out.length < ITEMS; k++) out.push(lit.shift());
      if (parl.length && out.length < ITEMS) out.push(parl.shift());
    }
    return out;
  };
  const out = reviewedOut();
  const kept = cloze.filter((x) => !out.has(itemKey(x)));
  if (out.size) console.log(`cloze_hard: ${cloze.length - kept.length} items left out by the review`);
  fs.mkdirSync(OUT, { recursive: true });
  const write = (name, items, prefix) => {
    const rows = balance(items).map((x, i) => ({ id: `${prefix}-${String(i + 1).padStart(4, '0')}`, ...x }));
    fs.writeFileSync(path.join(OUT, `${name}.jsonl`), rows.map((x) => JSON.stringify(x)).join('\n') + '\n');
    const byPart = rows.reduce((m, x) => ({ ...m, [x.part]: (m[x.part] ?? 0) + 1 }), {});
    console.log(`${name.padEnd(16)} ${rows.length} items from ${new Set(rows.map((x) => x.source_id)).size} texts`, byPart);
  };
  write('cloze_hard', kept, 'clozeh');
  write('diacritics_hard', diacritics, 'diach');
}

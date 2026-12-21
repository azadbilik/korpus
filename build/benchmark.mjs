#!/usr/bin/env node
/**
 * A benchmark of how well a model knows Azerbaijani, made from the release's held-out test split
 * (Azerbaijani, Latin script) so no model has trained on it from this corpus:
 *
 *   cloze       a sentence with one word blanked and four options. The three wrong ones share the
 *               right word's last three letters (so the same suffix) and are about as common, so
 *               neither grammar nor word frequency alone gives the answer away.
 *   diacritics  a sentence typed without Azerbaijani letters (ə→e, ı→i, ö→o, ü→u, ş→s, ç→c, ğ→g),
 *               as people type without an Azerbaijani keyboard; the model puts them back.
 *
 * Word counts for the options come from the train split. Everything is seeded: the same release
 * gives the same items. Writes data/release/benchmark/{cloze,diacritics}.jsonl.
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

/**
 * Positions (in the whitespace-split sentence) of words whose stripped form has two or more real
 * spellings in the train split, the less common at least 5% of uses: «seher» is səhər or şəhər.
 * A word list gets the rest right; these need the sentence.
 */
export function ambiguous(sentence, spellings) {
  const out = [];
  sentence.split(/\s+/).forEach((tok, i) => {
    const w = (tok.match(/[\p{L}]+/u) ?? [])[0];
    if (!w) return;
    const m = spellings.get(strip(lower(w)));
    if (!m) return;
    const counts = [...m.values()].sort((a, b) => b - a);
    const total = counts.reduce((a, b) => a + b, 0);
    if (counts.length >= 2 && total >= 10 && counts[1] / total >= 0.05) out.push(i);
  });
  return out;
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
const isAzLatin = (r) => (r.language ?? 'aze') === 'aze' && (r.script ?? 'Latn') === 'Latn' && !TRANSCRIBED_SOURCES.includes(r.source);

/** Pick the blank and three options for one sentence, or null */
export function makeCloze(sentence, freq, bySuffix, rand) {
  const tokens = sentence.split(/\s+/);
  const candidates = [];
  tokens.forEach((tok, i) => {
    const m = tok.match(/^([«“"(]*)([\p{L}]+)([.,;:!?»”")…]*)$/u);
    if (!m || i === 0) return;
    const w = lower(m[2]);
    if (w.length < 5 || (freq.get(w) ?? 0) < 20 || m[2] !== lower(m[2])) return;
    candidates.push({ i, pre: m[1], word: m[2], post: m[3] });
  });
  if (!candidates.length) return null;
  const inSentence = new Set((sentence.match(LETTERS) ?? []).map(lower));
  for (let tries = 0; tries < 4 && candidates.length; tries++) {
    const c = candidates.splice(Math.floor(rand() * candidates.length), 1)[0];
    const f = freq.get(c.word);
    const pool = (bySuffix.get(c.word.slice(-3)) ?? []).filter((w) =>
      w !== c.word &&
      !inSentence.has(w) &&
      Math.abs(w.length - c.word.length) <= 2 &&
      w.slice(0, 3) !== c.word.slice(0, 3) &&
      freq.get(w) >= f / 2 && freq.get(w) <= f * 2);
    if (pool.length < 3) continue;
    const distractors = [];
    while (distractors.length < 3) {
      const w = pool[Math.floor(rand() * pool.length)];
      if (!distractors.includes(w)) distractors.push(w);
    }
    const options = [c.word, ...distractors];
    for (let k = options.length - 1; k > 0; k--) {
      const j = Math.floor(rand() * (k + 1));
      [options[k], options[j]] = [options[j], options[k]];
    }
    const blanked = tokens.map((t, i) => (i === c.i ? `${c.pre}___${c.post}` : t)).join(' ');
    return { sentence: blanked, options, answer: options.indexOf(c.word) };
  }
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argItems = process.argv.indexOf('--items');
  const ITEMS = argItems > 0 ? Number(process.argv[argItems + 1]) : 1000;
  const PER_DOC = 60;

  // Word counts from the train split, and the spellings each stripped form has
  const freq = new Map();
  const spellings = new Map();
  for (const part of ['literature', 'parliament']) {
    for (const r of readJsonl(path.join(REL, part, 'train.jsonl'))) {
      if (!isAzLatin(r)) continue;
      for (const w of r.text.match(LETTERS) ?? []) {
        if (!WORD.test(w)) continue;
        const l = lower(w);
        freq.set(l, (freq.get(l) ?? 0) + 1);
        const k = strip(l);
        if (!spellings.has(k)) spellings.set(k, new Map());
        spellings.get(k).set(l, (spellings.get(k).get(l) ?? 0) + 1);
      }
    }
  }
  const bySuffix = new Map();
  for (const [w, n] of freq) {
    if (n < 10 || w.length < 4) continue;
    const k = w.slice(-3);
    if (!bySuffix.has(k)) bySuffix.set(k, []);
    bySuffix.get(k).push(w);
  }

  // Candidate sentences from the test split, a few per document so no text dominates
  const docs = [];
  for (const part of ['literature', 'parliament']) {
    for (const r of readJsonl(path.join(REL, part, 'test.jsonl'))) {
      if (isAzLatin(r)) docs.push({ part, r });
    }
  }
  const rand = rng('azadbilik-korpus-benchmark-1');
  const cloze = [];
  const diacritics = [];
  for (const { part, r } of docs) {
    const pool = sentences(r.text).filter((s) => {
      const n = wordCount(s);
      return n >= 8 && n <= 40 && !/\d{3,}/.test(s);
    });
    let c = 0;
    let d = 0;
    for (const s of pool) {
      const meta = { source_id: r.id, part, genre: r.genre ?? r.section ?? null };
      // Each sentence serves one task: alternate, falling through when a sentence suits only one
      if (c < PER_DOC && (c <= d || d >= PER_DOC)) {
        const item = makeCloze(s, freq, bySuffix, rand);
        if (item) {
          cloze.push({ ...item, ...meta });
          c++;
          continue;
        }
      }
      if (d < PER_DOC && (s.match(AZ_EXTRA) ?? []).length >= 3) {
        diacritics.push({ input: strip(s), target: s, ambiguous_words: ambiguous(s, spellings), ...meta });
        d++;
      }
    }
  }

  // Even out the parts: take up to ITEMS, alternating literature and parliament
  const balance = (items) => {
    const lit = items.filter((x) => x.part === 'literature');
    const parl = items.filter((x) => x.part === 'parliament');
    const out = [];
    while (out.length < ITEMS && (lit.length || parl.length)) {
      if (lit.length) out.push(lit.shift());
      if (parl.length && out.length < ITEMS) out.push(parl.shift());
    }
    return out;
  };
  fs.mkdirSync(OUT, { recursive: true });
  const write = (name, items, prefix) => {
    const rows = balance(items).map((x, i) => ({ id: `${prefix}-${String(i + 1).padStart(4, '0')}`, ...x }));
    fs.writeFileSync(path.join(OUT, `${name}.jsonl`), rows.map((x) => JSON.stringify(x)).join('\n') + '\n');
    const byPart = rows.reduce((m, x) => ({ ...m, [x.part]: (m[x.part] ?? 0) + 1 }), {});
    console.log(`${name.padEnd(10)} ${rows.length} items from ${new Set(rows.map((x) => x.source_id)).size} texts`, byPart);
  };
  write('cloze', cloze, 'cloze');
  write('diacritics', diacritics, 'diac');
}

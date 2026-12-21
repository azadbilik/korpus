#!/usr/bin/env node
/**
 * Simple baselines for the benchmark, so a model's score has a floor to beat:
 *   cloze       random choice; the option most common in the train split
 *   diacritics  the input unchanged; each word's most common spelling in the train split
 * Writes predictions to data/release/benchmark/baselines/ for benchmark/score.py.
 */
import fs from 'node:fs';
import path from 'node:path';
import { lower, rng, strip, TRANSCRIBED_SOURCES } from './benchmark.mjs';

const REL = path.resolve(import.meta.dirname, '../data/release');
const B = path.join(REL, 'benchmark');
const OUT = path.join(B, 'baselines');
const readJsonl = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const write = (name, rows) => fs.writeFileSync(path.join(OUT, `${name}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');

const freq = new Map();
const spelling = new Map(); // stripped lower form → Map(lower form → count)
for (const part of ['literature', 'parliament']) {
  for (const r of readJsonl(path.join(REL, part, 'train.jsonl'))) {
    if ((r.language ?? 'aze') !== 'aze' || (r.script ?? 'Latn') !== 'Latn' || TRANSCRIBED_SOURCES.includes(r.source)) continue;
    for (const w of r.text.match(/[\p{L}]+/gu) ?? []) {
      const l = lower(w);
      freq.set(l, (freq.get(l) ?? 0) + 1);
      const k = strip(l);
      if (!spelling.has(k)) spelling.set(k, new Map());
      const m = spelling.get(k);
      m.set(l, (m.get(l) ?? 0) + 1);
    }
  }
}
const best = (k) => {
  const m = spelling.get(k);
  if (!m) return null;
  return [...m].sort((a, b) => b[1] - a[1])[0][0];
};
/** Put the letters back in one word, keeping its capitals and punctuation */
const restore = (token) => token.replace(/[\p{L}]+/gu, (w) => {
  const b = best(lower(w));
  if (!b || b.length !== w.length) return w;
  return [...b].map((c, i) => (w[i] === w[i].toLocaleUpperCase('az') && w[i] !== w[i].toLocaleLowerCase('az') ? c.toLocaleUpperCase('az') : c)).join('');
});

fs.mkdirSync(OUT, { recursive: true });
const cloze = readJsonl(path.join(B, 'cloze.jsonl'));
const rand = rng('baseline-random');
write('cloze-random', cloze.map((x) => ({ id: x.id, answer: Math.floor(rand() * 4) })));
write('cloze-frequency', cloze.map((x) => ({ id: x.id, answer: x.options.map((o) => freq.get(o) ?? 0).reduce((bi, n, i, a) => (n > a[bi] ? i : bi), 0) })));
const diac = readJsonl(path.join(B, 'diacritics.jsonl'));
write('diacritics-unchanged', diac.map((x) => ({ id: x.id, output: x.input })));
write('diacritics-dictionary', diac.map((x) => ({ id: x.id, output: x.input.split(/(\s+)/).map(restore).join('') })));
console.log(`baselines written to ${path.relative(process.cwd(), OUT)}`);

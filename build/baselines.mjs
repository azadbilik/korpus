#!/usr/bin/env node
/**
 * Simple baselines for the benchmark, so a model's score has a floor to beat, for both sets
 * (`cloze` / `diacritics`, and `cloze_hard` / `diacritics_hard`):
 *   cloze       random choice; the option most common in the train split; the option that fits
 *               best between its two neighbours by word-pair counts in train
 *   diacritics  the input unchanged; each word's most common spelling in the train split
 * Writes predictions to data/release/benchmark/baselines/<set>-<baseline>.jsonl for benchmark/score.py.
 */
import fs from 'node:fs';
import path from 'node:path';
import { bare, lower, neighbourWords, pairScore, rng, trainCounts } from './benchmark.mjs';

const REL = path.resolve(import.meta.dirname, '../data/release');
const B = path.join(REL, 'benchmark');
const OUT = path.join(B, 'baselines');
const readJsonl = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const write = (name, rows) => fs.writeFileSync(path.join(OUT, `${name}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');

const CLOZE = ['cloze', 'cloze_hard'].filter((n) => fs.existsSync(path.join(B, `${n}.jsonl`)));
const DIAC = ['diacritics', 'diacritics_hard'].filter((n) => fs.existsSync(path.join(B, `${n}.jsonl`)));
const cloze = Object.fromEntries(CLOZE.map((n) => [n, readJsonl(path.join(B, `${n}.jsonl`))]));
const diac = Object.fromEntries(DIAC.map((n) => [n, readJsonl(path.join(B, `${n}.jsonl`))]));

/** The words either side of the blank, if they are bare words */
const neighbours = (x) => {
  const t = x.sentence.split(/\s+/);
  const i = t.findIndex((w) => w.includes('___'));
  return { prev: i > 0 ? bare(t[i - 1]) : null, next: /^___$/.test(t[i]) && i < t.length - 1 ? bare(t[i + 1]) : null };
};

const { freq, pairs, spellings } = trainCounts(neighbourWords(Object.values(cloze).flat().map((x) => x.sentence)));
const best = (k) => {
  const m = spellings.get(k);
  if (!m) return null;
  return [...m].sort((a, b) => b[1] - a[1])[0][0];
};
/** Put the letters back in one word, keeping its capitals and punctuation */
const restore = (token) => token.replace(/[\p{L}]+/gu, (w) => {
  const b = best(lower(w));
  if (!b || b.length !== w.length) return w;
  return [...b].map((c, i) => (w[i] === w[i].toLocaleUpperCase('az') && w[i] !== w[i].toLocaleLowerCase('az') ? c.toLocaleUpperCase('az') : c)).join('');
});
const argmax = (a) => a.reduce((bi, n, i) => (n > a[bi] ? i : bi), 0);

fs.mkdirSync(OUT, { recursive: true });
for (const [name, items] of Object.entries(cloze)) {
  const rand = rng(name === 'cloze' ? 'baseline-random' : `baseline-random-${name}`);
  write(`${name}-random`, items.map((x) => ({ id: x.id, answer: Math.floor(rand() * 4) })));
  write(`${name}-frequency`, items.map((x) => ({ id: x.id, answer: argmax(x.options.map((o) => freq.get(o) ?? 0)) })));
  write(`${name}-pairs`, items.map((x) => {
    const { prev, next } = neighbours(x);
    // With a neighbour missing, the side that is there decides; ties go to the more common option
    const s = x.options.map((o) => (prev && next ? pairScore(pairs, freq, prev, o, next)
      : prev ? (pairs.get(`${prev} ${o}`) ?? 0) : next ? (pairs.get(`${o} ${next}`) ?? 0) / (freq.get(o) || 1) : 0) + (freq.get(o) ?? 0) * 1e-12);
    return { id: x.id, answer: argmax(s) };
  }));
}
for (const [name, items] of Object.entries(diac)) {
  write(`${name}-unchanged`, items.map((x) => ({ id: x.id, output: x.input })));
  write(`${name}-dictionary`, items.map((x) => ({ id: x.id, output: x.input.split(/(\s+)/).map(restore).join('') })));
}
console.log(`baselines written to ${path.relative(process.cwd(), OUT)}`);

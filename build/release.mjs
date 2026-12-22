#!/usr/bin/env node
/**
 * Puts a release together in data/release/ and writes its dataset card:
 *
 *   literature/   kitabxana's export: `pnpm parse export-dataset --out <korpus>/data/release/literature`
 *   parliament/   node build/parliament.mjs
 *   donations/    from data/donations (npm run donations), when there are any
 *
 * finish.mjs then normalises, drops duplicates and holds out a test split:
 * each part is written as <part>/train.jsonl and <part>/test.jsonl, which are what go up.
 *
 * Then upload data/release/ to Hugging Face (see README). Nothing here uploads.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { finish } from './finish.mjs';

const DATA = path.resolve(import.meta.dirname, '../data');
const REL = path.join(DATA, 'release');
const fmt = (n) => n.toLocaleString('en-US');

function readJsonl(file) {
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}
function need(file, how) {
  if (!fs.existsSync(file)) throw new Error(`${path.relative(DATA, file)} is missing: ${how}`);
}

need(path.join(REL, 'literature/stats.json'), 'run kitabxana\'s export-dataset into data/release/literature');
need(path.join(REL, 'parliament/parliament.stats.json'), 'run node build/parliament.mjs');

const lit = JSON.parse(fs.readFileSync(path.join(REL, 'literature/stats.json'), 'utf8'));
const parl = JSON.parse(fs.readFileSync(path.join(REL, 'parliament/parliament.stats.json'), 'utf8'));
const authors = readJsonl(path.join(REL, 'literature/authors.jsonl')).length;

// Donations: only accepted ones ever reach data/donations; an empty file means none yet
const donSrc = path.join(DATA, 'donations/donations.jsonl');
const donationRows = fs.existsSync(donSrc) ? readJsonl(donSrc) : [];

const finished = finish([
  { name: 'literature', rows: readJsonl(path.join(REL, 'literature/works.jsonl')), script: (r) => r.script, group: (r) => r.id },
  { name: 'parliament', rows: readJsonl(path.join(REL, 'parliament/parliament.jsonl')), script: () => 'Latn', group: (r) => r.id.replace(/-r\d+$/, '') },
  { name: 'donations', rows: donationRows, script: (r) => r.script, group: (r) => r.id },
]);
const part = Object.fromEntries(finished.map((f) => [f.name, f]));
fs.rmSync(path.join(REL, 'donations'), { recursive: true, force: true });
for (const f of finished) {
  if (!f.train.length && !f.test.length) continue;
  fs.mkdirSync(path.join(REL, f.name), { recursive: true });
  for (const split of ['train', 'test']) {
    fs.writeFileSync(path.join(REL, f.name, `${split}.jsonl`), f[split].map((r) => JSON.stringify(r)).join('\n') + (f[split].length ? '\n' : ''));
  }
}
const kept = (f) => [...f.train, ...f.test];
const sumWords = (rows) => rows.reduce((n, r) => n + (r.words ?? 0), 0);
const donations = kept(part.donations);
const donWords = sumWords(donations);
const litRows = kept(part.literature).length;
const litWords = sumWords(kept(part.literature));
const parlRows = kept(part.parliament).length;
const parlWords = sumWords(kept(part.parliament));
const testRows = finished.reduce((n, f) => n + f.test.length, 0);
const testWords = finished.reduce((n, f) => n + sumWords(f.test), 0);
const dupes = finished.reduce((n, f) => n + f.stats.duplicates, 0);
const normalized = finished.reduce((n, f) => n + f.stats.normalized, 0);

const pending = Object.entries(parl).filter(([, s]) => s.missing).map(([k, s]) => `${s.missing} ${k}`);
const totalRows = litRows + lit.translations.included + parlRows + donations.length;
const totalWords = litWords + lit.translations.words + parlWords + donWords;
const label = { laws: 'Laws', resolutions: 'Resolutions', transcripts: 'Session transcripts', bills: 'Bill readings' };

// The benchmark: the first set (cloze, diacritics) is frozen as published, the hard set is made
// from the splits just written; baselines for both are scored with the same score.py users run
for (const f of ['cloze', 'diacritics']) {
  need(path.join(REL, `benchmark/${f}.jsonl`), `the frozen first benchmark set: download benchmark/${f}.jsonl from the Hugging Face dataset`);
}
execFileSync(process.execPath, [path.join(import.meta.dirname, 'benchmark.mjs')], { stdio: 'inherit' });
execFileSync(process.execPath, [path.join(import.meta.dirname, 'baselines.mjs')], { stdio: 'ignore' });
fs.copyFileSync(path.resolve(import.meta.dirname, '../benchmark/score.py'), path.join(REL, 'benchmark/score.py'));
const scoreOf = (task, set, baseline) => JSON.parse(execFileSync('python3', ['-I', path.join(REL, 'benchmark/score.py'), task,
  path.join(REL, `benchmark/${set}.jsonl`), path.join(REL, `benchmark/baselines/${set}-${baseline}.jsonl`)], { encoding: 'utf8' })).all;
const bench = Object.fromEntries(['cloze', 'diacritics', 'cloze_hard', 'diacritics_hard'].map((s) => [s, readJsonl(path.join(REL, `benchmark/${s}.jsonl`))]));
const count = (rows, k) => rows.reduce((n, x) => n + x[k].length, 0);
const share = (rows, part) => `${Math.round((100 * rows.filter((x) => x.part === part).length) / rows.length)}%`;
const base = {
  random: scoreOf('cloze', 'cloze', 'random'),
  frequency: scoreOf('cloze', 'cloze', 'frequency'),
  pairs: scoreOf('cloze', 'cloze', 'pairs'),
  unchanged: scoreOf('diacritics', 'diacritics', 'unchanged'),
  dictionary: scoreOf('diacritics', 'diacritics', 'dictionary'),
  hRandom: scoreOf('cloze', 'cloze_hard', 'random'),
  hFrequency: scoreOf('cloze', 'cloze_hard', 'frequency'),
  hUnchanged: scoreOf('diacritics', 'diacritics_hard', 'unchanged'),
  hDictionary: scoreOf('diacritics', 'diacritics_hard', 'dictionary'),
};

const vars = {
  date: new Date().toISOString().slice(0, 10),
  sizeCategory: totalRows < 100_000 ? '10K<n<100K' : '100K<n<1M',
  totalRows: fmt(totalRows),
  totalWords: fmt(totalWords),
  litRows: fmt(litRows),
  litWords: fmt(litWords),
  trRows: fmt(lit.translations.included),
  trWords: fmt(lit.translations.words),
  authorRows: fmt(authors),
  parlRows: fmt(parlRows),
  parlWords: fmt(parlWords),
  faShare: `${Math.round((100 * (lit.works.wordsByLang.FA ?? 0)) / lit.works.words)}%`,
  testRows: fmt(testRows),
  testWords: fmt(testWords),
  dupes: fmt(dupes),
  normalized: fmt(normalized),
  erginWorks: fmt(kept(part.literature).filter((r) => r.source === 'ergin').length),
  clozeItems: fmt(bench.cloze.length),
  diacItems: fmt(bench.diacritics.length),
  ambiguousWords: fmt(count(bench.diacritics, 'ambiguous_words')),
  clozeRandom: base.random.accuracy,
  clozeFrequency: base.frequency.accuracy,
  clozePairs: base.pairs.accuracy,
  diacUnchangedAmb: base.unchanged.ambiguous_word_accuracy,
  diacUnchangedMarked: base.unchanged.marked_word_accuracy,
  diacDictAmb: base.dictionary.ambiguous_word_accuracy,
  diacDictMarked: base.dictionary.marked_word_accuracy,
  hClozeItems: fmt(bench.cloze_hard.length),
  hClozeLit: share(bench.cloze_hard, 'literature'),
  hDiacItems: fmt(bench.diacritics_hard.length),
  hDiacLit: share(bench.diacritics_hard, 'literature'),
  hAmbiguousWords: fmt(count(bench.diacritics_hard, 'ambiguous_words')),
  hAgainstWords: fmt(count(bench.diacritics_hard, 'against_dictionary')),
  hClozeRandom: base.hRandom.accuracy,
  hClozeFrequency: base.hFrequency.accuracy,
  hDiacUnchangedAmb: base.hUnchanged.ambiguous_word_accuracy,
  hDiacUnchangedMarked: base.hUnchanged.marked_word_accuracy,
  hDiacDictAmb: base.hDictionary.ambiguous_word_accuracy,
  hDiacDictMarked: base.hDictionary.marked_word_accuracy,
  hDiacDictSentences: base.hDictionary.sentence_accuracy,
  excludedWorks: fmt(lit.excluded.works['author not public domain'] ?? 0),
  parlTable: ['| Section | Documents | Words |', '|---|---:|---:|',
    ...Object.entries(parl).map(([k, s]) => `| ${label[k] ?? k} | ${fmt(s.rows)} | ${fmt(s.words)} |`)].join('\n'),
  pendingNote: pending.length
    ? `Listed on meclis.gov.az but without text in this release: ${pending.join(', ')} (not yet downloaded, or the site serves a broken file).`
    : 'Every document listed on meclis.gov.az when this release was built has its text.',
  donationsConfig: donations.length
    ? '- config_name: donations\n  data_files:\n  - split: train\n    path: donations/train.jsonl\n  - split: test\n    path: donations/test.jsonl\n'
    : '',
  donationsRow: donations.length
    ? `| \`donations\` | People's own writing, given through [azadbilik.org/bagisla](https://azadbilik.org/bagisla/) | ${fmt(donations.length)} | ${fmt(donWords)} | CC0, given by the writer |\n`
    : '',
  donationsSection: donations.length
    ? `## Donations\n\nEveryday writing (letters, diaries, stories, poems) that people gave under CC0 through [azadbilik.org/bagisla](https://azadbilik.org/bagisla/). Each donor confirmed the text is their own, contains no one's personal details, and that they are 16 or older; an editor read every text before it went in. Rows carry no names, emails or exact times. Fields: \`id\`, \`text\`, \`title\`, \`kind\`, \`script\`, \`region\`, \`year_written\`, \`words\`, \`donated_on\`, \`consent_version\`, \`license\`, \`source\`, \`transcription\`, \`needs_review\`, \`collected\`.\n\n`
    : 'Donated writing from [azadbilik.org/bagisla](https://azadbilik.org/bagisla/) joins in a later release.\n\n',
};

let card = fs.readFileSync(path.join(import.meta.dirname, 'card.md'), 'utf8');
card = card.replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in vars)) throw new Error(`card.md: no value for {{${k}}}`);
  return vars[k];
});
fs.writeFileSync(path.join(REL, 'README.md'), card);

// Not for upload: kept beside the release for checking
const upload = ['README.md', 'literature/README.md', 'literature/train.jsonl', 'literature/test.jsonl', 'literature/translations.jsonl',
  'literature/authors.jsonl', 'parliament/train.jsonl', 'parliament/test.jsonl',
  'benchmark/cloze.jsonl', 'benchmark/diacritics.jsonl', 'benchmark/cloze_hard.jsonl', 'benchmark/diacritics_hard.jsonl',
  'benchmark/score.py', ...(donations.length ? ['donations/train.jsonl', 'donations/test.jsonl'] : [])];
let bytes = 0;
for (const f of upload) bytes += fs.statSync(path.join(REL, f)).size;
console.log(`release ${vars.date}: ${vars.totalRows} documents, ${vars.totalWords} words, ${(bytes / 1e6).toFixed(0)} MB to upload`);
console.log(`  literature ${vars.litRows} · translations ${vars.trRows} · parliament ${vars.parlRows} · donations ${donations.length}`);
console.log(`  test ${vars.testRows} rows (${vars.testWords} words) · ${vars.dupes} duplicates dropped · ${vars.normalized} rows normalised`);
fs.writeFileSync(path.join(REL, 'upload.txt'), upload.join('\n') + '\n');

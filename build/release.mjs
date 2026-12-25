#!/usr/bin/env node
/**
 * Puts a release together in data/release/ and writes its dataset card:
 *
 *   literature/   kitabxana's export: `pnpm parse export-dataset --out <korpus>/data/release/literature`
 *   parliament/   node build/parliament.mjs
 *   laws/         node build/laws.mjs (from data/eqanun), when there are any
 *   donations/    from data/donations (npm run donations), when there are any
 *
 * finish.mjs then normalises, drops duplicates and holds out a test split:
 * each part is written as <part>/train.jsonl and <part>/test.jsonl, which are what go up.
 *
 * Then upload data/release/ to Hugging Face (see README). Nothing here uploads.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { finish } from './finish.mjs';

const DATA = path.resolve(import.meta.dirname, '../data');
const REL = path.join(DATA, 'release');
const fmt = (n) => n.toLocaleString('en-US');

/** JSON lines, read line by line from the bytes: the laws file is too big for one string */
function readJsonl(file) {
  const buf = fs.readFileSync(file);
  const rows = [];
  for (let start = 0; start < buf.length;) {
    let end = buf.indexOf(10, start);
    if (end < 0) end = buf.length;
    if (end > start) rows.push(JSON.parse(buf.toString('utf8', start, end)));
    start = end + 1;
  }
  return rows;
}
/** Rows as JSON lines, written a row at a time */
function writeJsonl(file, rows) {
  const fd = fs.openSync(file, 'w');
  for (const r of rows) fs.writeSync(fd, JSON.stringify(r) + '\n');
  fs.closeSync(fd);
}
function need(file, how) {
  if (!fs.existsSync(file)) throw new Error(`${path.relative(DATA, file)} is missing: ${how}`);
}

need(path.join(REL, 'literature/stats.json'), 'run kitabxana\'s export-dataset into data/release/literature');
need(path.join(REL, 'parliament/parliament.stats.json'), 'run node build/parliament.mjs');

const lit = JSON.parse(fs.readFileSync(path.join(REL, 'literature/stats.json'), 'utf8'));
const parl = JSON.parse(fs.readFileSync(path.join(REL, 'parliament/parliament.stats.json'), 'utf8'));
const authors = readJsonl(path.join(REL, 'literature/authors.jsonl')).length;

// Laws: e-qanun.az acts, built by build/laws.mjs; left out while there are none
const lawSrc = path.join(REL, 'laws/laws.jsonl');
const lawRows = fs.existsSync(lawSrc) ? readJsonl(lawSrc) : [];

// Donations: only accepted ones ever reach data/donations; an empty file means none yet
const donSrc = path.join(DATA, 'donations/donations.jsonl');
const donationRows = fs.existsSync(donSrc) ? readJsonl(donSrc) : [];

// Sentences: Tatoeba (CC BY) and Common Voice (CC0), from collectors/sentences.mjs
const senSrc = path.join(DATA, 'sentences/sentences.jsonl');
const sentenceRows = fs.existsSync(senSrc) ? readJsonl(senSrc) : [];

const finished = finish([
  { name: 'literature', rows: readJsonl(path.join(REL, 'literature/works.jsonl')), script: (r) => r.script, group: (r) => r.id },
  { name: 'parliament', rows: readJsonl(path.join(REL, 'parliament/parliament.jsonl')), script: () => 'Latn', group: (r) => r.id.replace(/-r\d+$/, '') },
  { name: 'laws', rows: lawRows, script: () => 'Latn', group: (r) => r.id },
  { name: 'donations', rows: donationRows, script: (r) => r.script, group: (r) => r.id },
  { name: 'sentences', rows: sentenceRows, script: () => 'Latn', group: (r) => r.id },
]);
const part = Object.fromEntries(finished.map((f) => [f.name, f]));
for (const p of ['donations', 'sentences']) fs.rmSync(path.join(REL, p), { recursive: true, force: true });
for (const f of finished) {
  if (!f.train.length && !f.test.length) continue;
  fs.mkdirSync(path.join(REL, f.name), { recursive: true });
  for (const split of ['train', 'test']) {
    writeJsonl(path.join(REL, f.name, `${split}.jsonl`), f[split]);
  }
}
const kept = (f) => [...f.train, ...f.test];
const lawStatsFile = path.join(REL, 'laws/laws.stats.json');
const lawStats = fs.existsSync(lawStatsFile) ? JSON.parse(fs.readFileSync(lawStatsFile, 'utf8')) : {};
/** The laws part by kind of act, the larger kinds first */
const lawTable = (rows) => {
  const by = new Map();
  for (const r of rows) {
    const k = r.type ?? 'other';
    const e = by.get(k) ?? { rows: 0, words: 0 };
    e.rows++;
    e.words += r.words ?? 0;
    by.set(k, e);
  }
  const top = [...by].sort((a, b) => b[1].rows - a[1].rows);
  const head = top.slice(0, 10);
  const rest = top.slice(10).reduce((s, [, e]) => ({ rows: s.rows + e.rows, words: s.words + e.words }), { rows: 0, words: 0 });
  const names = [[/PREZİDENTİNİN SƏRƏNCAM/, 'Presidential orders (sərəncamlar)'], [/PREZİDENTİNİN FƏRMAN/, 'Presidential decrees (fərmanlar)'],
    [/NAZİRLƏR KABİNETİNİN QƏRAR/, 'Cabinet of Ministers decisions'], [/NAZİRLƏR KABİNETİNİN SƏRƏNCAM/, 'Cabinet of Ministers orders'],
    [/^Qanunlar$/, 'Laws and codes'], [/MƏRKƏZİ SEÇKİ KOMİSSİYASI/, 'Central Election Commission decisions and instructions'],
    [/MİLLİ MƏCLİSİNİN QƏRAR/, 'Milli Məclis resolutions'], [/YERLİ ÖZÜNÜİDARƏ/, 'Municipal decisions'],
    [/KONSTİTUSİYA MƏHKƏMƏSİ/, 'Constitutional Court decisions'], [/^Dövlət Statistika Komitəsi$/, 'State Statistics Committee'],
    [/^Ədliyyə Nazirliyi$/, 'Ministry of Justice'], [/^Mərkəzi bankın qərarı$/, 'Central Bank decisions']];
  const name = (k) => names.find(([re]) => re.test(k))?.[1] ?? k;
  return ['| Kind of act | Acts | Words |', '|---|---:|---:|',
    ...head.map(([k, e]) => `| ${name(k)} | ${fmt(e.rows)} | ${fmt(e.words)} |`),
    `| Other bodies (${top.length - head.length} kinds) | ${fmt(rest.rows)} | ${fmt(rest.words)} |`].join('\n');
};
const sumWords = (rows) => rows.reduce((n, r) => n + (r.words ?? 0), 0);
const laws = kept(part.laws);
const lawWords = sumWords(laws);
const donations = kept(part.donations);
const donWords = sumWords(donations);
const sentences = kept(part.sentences);
const senWords = sumWords(sentences);
const tatoeba = sentences.filter((r) => r.source === 'tatoeba');
const litRows = kept(part.literature).length;
const litWords = sumWords(kept(part.literature));
const parlRows = kept(part.parliament).length;
const parlWords = sumWords(kept(part.parliament));
const testRows = finished.reduce((n, f) => n + f.test.length, 0);
const testWords = finished.reduce((n, f) => n + sumWords(f.test), 0);
const dupes = finished.reduce((n, f) => n + f.stats.duplicates, 0);
const normalized = finished.reduce((n, f) => n + f.stats.normalized, 0);

const pending = Object.entries(parl).filter(([, s]) => s.missing).map(([k, s]) => `${s.missing} ${k}`);
const totalRows = litRows + lit.translations.included + parlRows + laws.length + donations.length + sentences.length;
const totalWords = litWords + lit.translations.words + parlWords + lawWords + donWords + senWords;
const label = { laws: 'Laws', resolutions: 'Resolutions', transcripts: 'Session transcripts', bills: 'Bill readings' };

// The benchmark: both sets are frozen as published (the first on 2026-12-22, the hard one on
// 2026-12-23), so new texts in the test split don't change them and scores stay comparable.
// `--rebuild-hard` makes the hard set again from the splits just written (a new set, new scores).
// Baselines for both are scored with the same score.py users run
for (const f of ['cloze', 'diacritics', 'cloze_hard', 'diacritics_hard']) {
  need(path.join(REL, `benchmark/${f}.jsonl`), `the frozen benchmark set: download benchmark/${f}.jsonl from the Hugging Face dataset`);
}
if (process.argv.includes('--rebuild-hard')) execFileSync(process.execPath, [path.join(import.meta.dirname, 'benchmark.mjs')], { stdio: 'inherit' });
execFileSync(process.execPath, [path.join(import.meta.dirname, 'baselines.mjs')], { stdio: 'ignore' });
fs.copyFileSync(path.resolve(import.meta.dirname, '../benchmark/score.py'), path.join(REL, 'benchmark/score.py'));
fs.copyFileSync(path.resolve(import.meta.dirname, '../benchmark/known-issues.csv'), path.join(REL, 'benchmark/known-issues.csv'));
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

// The files that go up (the rest of data/release/ is kept beside them for checking)
const upload = ['README.md', 'literature/README.md', 'literature/train.jsonl', 'literature/test.jsonl', 'literature/translations.jsonl',
  'literature/authors.jsonl', 'parliament/train.jsonl', 'parliament/test.jsonl',
  'benchmark/cloze.jsonl', 'benchmark/diacritics.jsonl', 'benchmark/cloze_hard.jsonl', 'benchmark/diacritics_hard.jsonl',
  'benchmark/score.py', 'benchmark/known-issues.csv', ...(laws.length ? ['laws/train.jsonl', 'laws/test.jsonl'] : []), ...(donations.length ? ['donations/train.jsonl', 'donations/test.jsonl'] : []),
  ...(sentences.length ? ['sentences/train.jsonl'] : [])];

// The release date is the day the data last changed, not the day of the build: a rebuild that only
// changes the card (a new benchmark row) keeps the date. data/release/release.json remembers the
// date and a hash of the data files; the card (README.md) is not part of the hash.
function sha256(file) {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.allocUnsafe(1 << 22);
  for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0;) h.update(buf.subarray(0, n));
  fs.closeSync(fd);
  return h.digest('hex');
}
const dataHash = crypto.createHash('sha256')
  .update(upload.filter((f) => f !== 'README.md').map((f) => `${f} ${sha256(path.join(REL, f))}\n`).join('')).digest('hex');
const stampFile = path.join(REL, 'release.json');
const stamp = fs.existsSync(stampFile) ? JSON.parse(fs.readFileSync(stampFile, 'utf8')) : null;
const releaseDate = stamp?.hash === dataHash ? stamp.date : new Date().toISOString().slice(0, 10);
fs.writeFileSync(stampFile, JSON.stringify({ date: releaseDate, hash: dataHash }, null, '\t') + '\n');

const vars = {
  date: releaseDate,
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
  folkFormWorks: fmt(kept(part.literature).filter((r) => ['QOSMA', 'GERAYLI', 'BAYATI'].includes(r.form)).length),
  anthologyWorks: fmt(kept(part.literature).filter((r) => /^halle-(33543|35518)-/.test(r.id) && r.author_died_year == null).length),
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
  lawsConfig: laws.length
    ? '- config_name: laws\n  data_files:\n  - split: train\n    path: laws/train.jsonl\n  - split: test\n    path: laws/test.jsonl\n'
    : '',
  lawsRow: laws.length
    ? `| \`laws\` | Legal acts from [e-qanun.az](https://e-qanun.az), the Ministry of Justice's database: laws and codes (the Tax Code among them), presidential decrees and orders, Cabinet decisions, ministries' and committees' rules, Constitutional Court decisions, as in force today | ${fmt(laws.length)} | ${fmt(lawWords)} | Official texts, not protected by copyright (Law on Copyright and Related Rights, art. 7) |\n`
    : '',
  lawsSection: laws.length
    ? `## Laws\n\n${lawTable(laws)}\n\nEach row is one legal act as the database serves it today: amended acts in their amended text, repealed ones too (\`status\`: Qüvvədədir in force, Ləğv olunmuşdur repealed). Fields: \`id\`, \`title\`, \`type\`, \`number\`, \`status\`, \`accepted\`, \`effective\`, \`text\`, \`words\`, \`url\`, \`source\`, \`license\`, \`transcription\`, \`needs_review\`, \`collected\`. Tax law is here in full: the Tax Code and the decrees and decisions on taxes (${fmt(laws.filter((r) => /vergi/i.test(r.title ?? '')).length)} acts with «vergi» in the title).\n\nThe texts are the database's Word documents turned into plain text, one paragraph per line. Left out: pardon decrees and decrees of awards and honorary titles, which are lists of people's names (${fmt(lawStats.peopleLists ?? 0)} acts). ${fmt(laws.filter((r) => r.needs_review).length)} acts whose letters came out garbled (typed in one code page, saved as another) have \`needs_review: true\`. The laws Milli Məclis passed are in \`parliament\` too, as passed; here they are as amended since.\n\n`
    : '',
  donationsConfig: donations.length
    ? '- config_name: donations\n  data_files:\n  - split: train\n    path: donations/train.jsonl\n  - split: test\n    path: donations/test.jsonl\n'
    : '',
  donationsRow: donations.length
    ? `| \`donations\` | People's own writing, given through [azadbilik.org/bagisla](https://azadbilik.org/bagisla/) | ${fmt(donations.length)} | ${fmt(donWords)} | CC0, given by the writer |\n`
    : '',
  donationsSection: donations.length
    ? `## Donations\n\nEveryday writing (letters, diaries, stories, poems) that people gave under CC0 through [azadbilik.org/bagisla](https://azadbilik.org/bagisla/). Each donor confirmed the text is their own, contains no one's personal details, and that they are 16 or older; an editor read every text before it went in. Rows carry no names, emails or exact times. Fields: \`id\`, \`text\`, \`title\`, \`kind\`, \`script\`, \`region\`, \`year_written\`, \`words\`, \`donated_on\`, \`consent_version\`, \`license\`, \`source\`, \`transcription\`, \`needs_review\`, \`collected\`.\n\n`
    : 'Donated writing from [azadbilik.org/bagisla](https://azadbilik.org/bagisla/) joins in a later release.\n\n',
  sentencesConfig: sentences.length
    ? '- config_name: sentences\n  data_files:\n  - split: train\n    path: sentences/train.jsonl\n'
    : '',
  sentencesRow: sentences.length
    ? `| \`sentences\` | Short everyday sentences: [Tatoeba](https://tatoeba.org) (${fmt(tatoeba.length)}) and [Mozilla Common Voice](https://commonvoice.mozilla.org)'s read-aloud sentences (${fmt(sentences.length - tatoeba.length)}) | ${fmt(sentences.length)} | ${fmt(senWords)} | Tatoeba CC BY 2.0 FR (credit its authors); Common Voice CC0 |\n`
    : '',
  sentencesSection: sentences.length
    ? `## Sentences\n\nOne sentence per row. [Tatoeba](https://tatoeba.org)'s ${fmt(tatoeba.length)} are written by its members, mostly everyday speech («Nə var, nə yox?»), and are the most conversational text here. They are under [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/): reusing them means crediting their authors, so each row keeps its author's Tatoeba username (\`author\`) and the sentence's page (\`url\`). [Mozilla Common Voice](https://commonvoice.mozilla.org)'s ${fmt(sentences.length - tatoeba.length)} are the sentences people read aloud for its voice dataset, mostly short sentences taken from Wikipedia, CC0. Fields: \`id\`, \`text\`, \`words\`, \`author\` and \`added\` (Tatoeba), \`url\`, \`source\`, \`license\`, \`language\`, \`script\`, \`needs_review\`, \`collected\`. All are in \`train\`: the test split takes documents of 50 words or more.\n\n`
    : '',
};

let card = fs.readFileSync(path.join(import.meta.dirname, 'card.md'), 'utf8');
card = card.replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in vars)) throw new Error(`card.md: no value for {{${k}}}`);
  return vars[k];
});
fs.writeFileSync(path.join(REL, 'README.md'), card);

let bytes = 0;
for (const f of upload) bytes += fs.statSync(path.join(REL, f)).size;
console.log(`release ${vars.date}: ${vars.totalRows} documents, ${vars.totalWords} words, ${(bytes / 1e6).toFixed(0)} MB to upload`);
console.log(`  literature ${vars.litRows} · translations ${vars.trRows} · parliament ${vars.parlRows} · laws ${fmt(laws.length)} · donations ${donations.length} · sentences ${fmt(sentences.length)}`);
console.log(`  test ${vars.testRows} rows (${vars.testWords} words) · ${vars.dupes} duplicates dropped · ${vars.normalized} rows normalised`);
fs.writeFileSync(path.join(REL, 'upload.txt'), upload.join('\n') + '\n');

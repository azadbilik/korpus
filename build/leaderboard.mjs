#!/usr/bin/env node
/**
 * Builds the benchmark leaderboard, a static Hugging Face Space (azadbilik/leaderboard), from the
 * score files in data/release/benchmark/runs/ and the baselines. Writes data/release/leaderboard/
 * {README.md,index.html}. Every number on it comes from a score file; ENTRIES below only names the
 * runs and says how each was made.
 *
 *   node build/leaderboard.mjs
 *   hf upload azadbilik/leaderboard data/release/leaderboard . --repo-type space
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const B = path.join(ROOT, 'data/release/benchmark');
const OUT = path.join(ROOT, 'data/release/leaderboard');

const ENTRIES = [
  { run: 'claude-opus-5-6-subagents', name: 'Claude Opus 5.6', how: 'chat', note: 'Claude Code subagents that saw only the items; a rough reading' },
  { run: 'claude-sonnet-5-6-subagents', name: 'Claude Sonnet 5.6', how: 'chat', note: 'Claude Code subagents that saw only the items; a rough reading' },
  { run: ['claude-opus-5-5-claude-code-subagents', 'claude-opus-5-5-hard-subagents'], name: 'Claude Opus 5.5', how: 'chat', note: 'Claude Code subagents that saw only the items; a rough reading' },
  { run: 'claude-haiku-5-5-subagents', name: 'Claude Haiku 5.5', how: 'chat', note: 'Claude Code subagents that saw only the items; a rough reading' },
  { run: 'azadbilik-restorer-gemma-3-12b-lora-m2', name: 'Azad Bilik restorer + Gemma 3 12B (LoRA)', how: 'restorer, then likelihood', note: 'margin picked on these sets', url: 'https://github.com/azadbilik/korpus/tree/main/tools/hybrid' },
  { run: 'azadbilik-restorer-v4', name: 'Azad Bilik diacritics restorer (10.7M, v3)', how: 'character model', url: 'https://huggingface.co/azadbilik/diacritics-restorer' },
  { run: 'azadbilik-restorer-hard', name: 'Azad Bilik diacritics restorer (3.2M, v2)', how: 'character model', url: 'https://huggingface.co/azadbilik/diacritics-restorer/tree/main/small' },
  { run: 'azadbilik-restorer', name: 'Azad Bilik diacritics restorer (3.2M, v1)', how: 'character model' },
  { run: 'azadbilik-restorer-10m', name: 'Azad Bilik diacritics restorer (10.7M, first run)', how: 'character model' },
  { run: 'gemma-3-12b-pt-4bit-korpus-lora-likelihood', name: 'Gemma 3 12B base + LoRA on the train split', how: 'likelihood' },
  { run: 'gemma-3-27b-pt-4bit-likelihood', name: 'Gemma 3 27B base', how: 'likelihood' },
  { run: 'gemma-3-12b-pt-4bit-likelihood', name: 'Gemma 3 12B base', how: 'likelihood' },
  { run: 'Meta-Llama-3.1-8B-4bit-likelihood', name: 'Llama 3.1 8B base', how: 'likelihood' },
  { run: 'Qwen3-14B-4bit-likelihood', name: 'Qwen3 14B', how: 'likelihood' },
  { run: 'gemma3-27b', name: 'Gemma 3 27B', how: 'chat (ollama)' },
  { run: 'qwen3-14b', name: 'Qwen3 14B', how: 'chat (ollama)' },
  { run: 'gemma3-12b', name: 'Gemma 3 12B', how: 'chat (ollama)' },
  { run: 'llama3.1-8b', name: 'Llama 3.1 8B', how: 'chat (ollama)' },
  { baseline: 'dictionary', name: 'Word list: each word’s commonest spelling', how: 'baseline' },
  { baseline: 'pairs', name: 'Word pairs: the option that fits its neighbours', how: 'baseline', note: 'the hard set drops what it solves, so 0 there by construction' },
  { baseline: 'frequency', name: 'Commonest option', how: 'baseline' },
  { baseline: 'random', name: 'Random option', how: 'baseline' },
];
const SETS = ['cloze', 'cloze_hard', 'diacritics', 'diacritics_hard'];

const readJson = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
function scoreOf(e, set) {
  if (e.baseline) {
    const f = path.join(B, 'baselines', `${set}-${e.baseline}.jsonl`);
    if (!fs.existsSync(f)) return null;
    const kind = set.startsWith('cloze') ? 'cloze' : 'diacritics';
    return JSON.parse(execFileSync('python3', [path.join(B, 'score.py'), kind, path.join(B, `${set}.jsonl`), f], { encoding: 'utf8' }));
  }
  for (const r of [e.run].flat()) {
    const s = readJson(path.join(B, 'runs', r, `${set}.scores.json`));
    if (s) return s;
  }
  return null;
}
const pct = (x) => (x == null ? '' : `${x.toFixed(1)}`);
const rows = ENTRIES.map((e) => {
  const v = {};
  for (const set of SETS) {
    const s = scoreOf(e, set);
    if (!s) continue;
    if (set.startsWith('cloze')) v[set] = s.accuracy_sum ?? s.all?.accuracy;
    else v[set] = { amb: s.all.ambiguous_word_accuracy, sent: s.all.sentence_accuracy };
  }
  return { ...e, v };
});

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nameCell = (r) => `${r.url ? `<a href="${r.url}">${esc(r.name)}</a>` : esc(r.name)}${r.note ? `<small>${esc(r.note)}</small>` : ''}`;
function table(kind) {
  const list = rows.filter((r) => SETS.some((s) => s.startsWith(kind) && r.v[s] != null));
  const key = (r) => (kind === 'cloze' ? (r.v.cloze_hard ?? -1) : (r.v.diacritics_hard?.amb ?? -1));
  list.sort((a, b) => key(b) - key(a));
  const head = kind === 'cloze'
    ? '<tr><th>Model</th><th>Method</th><th>Cloze</th><th>Cloze (hard)</th></tr>'
    : '<tr><th>Model</th><th>Method</th><th>Ambiguous words</th><th>Sentences</th><th>Ambiguous words (hard)</th><th>Sentences (hard)</th></tr>';
  const body = list.map((r) => kind === 'cloze'
    ? `<tr><td>${nameCell(r)}</td><td>${esc(r.how)}</td><td>${pct(r.v.cloze)}</td><td>${pct(r.v.cloze_hard)}</td></tr>`
    : `<tr><td>${nameCell(r)}</td><td>${esc(r.how)}</td><td>${pct(r.v.diacritics?.amb)}</td><td>${pct(r.v.diacritics?.sent)}</td><td>${pct(r.v.diacritics_hard?.amb)}</td><td>${pct(r.v.diacritics_hard?.sent)}</td></tr>`).join('\n');
  return `<table>\n<thead>${head}</thead>\n<tbody>\n${body}\n</tbody>\n</table>`;
}

const date = new Date().toISOString().slice(0, 10);
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Azad Bilik Korpus benchmark: leaderboard</title>
<style>
  :root { color-scheme: light dark; --ink: #1a1410; --muted: #6b6259; --rule: #e2dbd0; --bg: #f8f5ef; --accent: #a81e28; }
  @media (prefers-color-scheme: dark) { :root { --ink: #f4efe6; --muted: #a89f94; --rule: #3a322b; --bg: #14100d; --accent: #e0606a; } }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 system-ui, sans-serif; }
  main { max-width: 60rem; margin: 0 auto; padding: 2rem 1.25rem 4rem; }
  h1 { font: 600 1.9rem/1.2 Georgia, serif; margin: 0 0 .5rem; }
  h2 { font: 600 1.3rem/1.3 Georgia, serif; margin: 2.5rem 0 .5rem; }
  p { max-width: 44rem; }
  a { color: var(--accent); }
  table { width: 100%; border-collapse: collapse; margin: 1rem 0; font-size: .95rem; }
  th, td { padding: .45rem .6rem; border-bottom: 1px solid var(--rule); text-align: right; vertical-align: top; }
  th:first-child, td:first-child, th:nth-child(2), td:nth-child(2) { text-align: left; }
  th { font-weight: 600; color: var(--muted); font-size: .85rem; }
  td:nth-child(2) { color: var(--muted); white-space: nowrap; }
  td small { display: block; color: var(--muted); font-size: .8rem; }
  code { font-size: .9em; }
  .wrap { overflow-x: auto; }
</style>
</head>
<body>
<main>
<h1>Azerbaijani benchmark: leaderboard</h1>
<p>Scores on the benchmark of the <a href="https://huggingface.co/datasets/azadbilik/korpus">Azad Bilik Korpus</a>, an open corpus of Azerbaijani. Every item comes from the corpus's test split; scores are percentages. Updated ${date}.</p>

<h2>Fill in the word (cloze)</h2>
<p>A word is taken out of a real sentence; pick it from four options. The options share the word's ending and frequency, so random guessing and picking the commonest word both score about 25%. In the hard set the wrong options also fit after the word before the blank. <b>Chat</b>: the model is asked in a chat. <b>Likelihood</b>: each option is put in and the model's most likely sentence is its answer, which shows what a model knows without its chat skills in the way.</p>
<div class="wrap">${table('cloze')}</div>

<h2>Putting the letters back (diacritics)</h2>
<p>A sentence typed without ə ı ö ü ş ç ğ; write it out with them. Scored on the words that have two or more real spellings («seher»: səhər or şəhər), where the sentence decides, and on whole sentences. In the hard set, every sentence has a word whose right spelling is not its commonest one.</p>
<div class="wrap">${table('diacritics')}</div>

<p>Some first-set sentences, nearly all from parliament, also stand in the train split (184 of 635 cloze, 253 of 626 diacritics; hard sets 62 of 781 and 5 of 304), because laws and legal formulas repeat across documents. That flatters the rows trained or counted on the train split (the restorer, the LoRA fine-tune, the word-pair baseline) on parliament; the other rows are not affected. The <a href="https://huggingface.co/datasets/azadbilik/korpus">dataset card</a> has the counts.</p>
<p>The sets are frozen, mistakes included: 38 literature items have a misspelt word that was since corrected in the source (the dataset's <code>benchmark/known-issues.csv</code> lists them). Without them every score here moves by 0.8 points or less, except whole sentences in the first diacritics set, where the stronger models gain about 1.5; the order holds, apart from two pairs a tenth or two apart that draw level.</p>
<h2>Add a model</h2>
<p>Write one JSON line per item with its <code>id</code> and, for cloze, <code>answer</code> (the option's index, 0–3), or for diacritics, <code>output</code> (the restored sentence). Score it with <code>score.py</code> from the dataset (<code>python score.py cloze cloze.jsonl predictions.jsonl</code>). Then open a discussion on this Space with the prediction files and a line on how they were made (model, prompt or method, date), and we add the row. Don't train on the test split if you report a score here.</p>
<p>The benchmark and these runs: <a href="https://github.com/azadbilik/korpus">github.com/azadbilik/korpus</a>. Built by <a href="https://azadbilik.org">Azad Bilik</a>.</p>
</main>
</body>
</html>
`;
const readme = `---
title: Azerbaijani benchmark leaderboard
emoji: 🔤
colorFrom: red
colorTo: gray
sdk: static
pinned: false
license: mit
short_description: Azad Bilik Korpus benchmark scores for Azerbaijani
---

Leaderboard for the benchmark of the [Azad Bilik Korpus](https://huggingface.co/datasets/azadbilik/korpus): fill-in-the-word and diacritics restoration in Azerbaijani. Built by \`build/leaderboard.mjs\` in [azadbilik/korpus](https://github.com/azadbilik/korpus).
`;
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), html);
fs.writeFileSync(path.join(OUT, 'README.md'), readme);
console.log(`${rows.length} rows → ${OUT}`);

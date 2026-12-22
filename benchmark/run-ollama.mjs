#!/usr/bin/env node
/**
 * Runs a local model (ollama) on the benchmark and scores it with benchmark/score.py.
 *
 *   ollama serve &  ollama pull gemma3:12b
 *   node benchmark/run-ollama.mjs --model gemma3:12b [--sets cloze,diacritics,cloze_hard,diacritics_hard]
 *                                 [--dir data/release/benchmark] [--parallel 4] [--limit N] [--think]
 *
 * One chat request per item, temperature 0, the answer constrained to JSON by a schema
 * ({answer: 0-3} for cloze, {output: string} for diacritics); thinking off where a model has it, unless --think (then
 * the run goes to runs/<model>-think/ and the model gets room to reason before it answers).
 * Writes <dir>/runs/<model>/<set>.predictions.jsonl and <set>.scores.json. Resumable: items
 * already answered are skipped.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const MODEL = arg('model');
if (!MODEL) {
  console.error('usage: node benchmark/run-ollama.mjs --model <name> [--sets …] [--dir …] [--parallel N] [--limit N]');
  process.exit(2);
}
const DIR = path.resolve(arg('dir', path.join(import.meta.dirname, '../data/release/benchmark')));
const SETS = arg('sets', 'cloze,diacritics,cloze_hard,diacritics_hard').split(',');
const PARALLEL = Number(arg('parallel', 4));
const LIMIT = Number(arg('limit', Infinity));
const THINK = process.argv.includes('--think');
const budget = (set) => (task(set) === 'cloze' ? (THINK ? 4096 : 32) : THINK ? 8192 : 1024);
const HOST = process.env.OLLAMA_HOST ?? 'http://127.0.0.1:11434';
const OUT = path.join(DIR, 'runs', MODEL.replace(/[/:]/g, '-') + (THINK ? '-think' : ''));
const SCORER = path.join(import.meta.dirname, 'score.py');

const CLOZE_SYSTEM = 'You are taking an Azerbaijani language test. One word in the sentence is replaced by ___. Choose the option that the original text had. Reply with its number only, as JSON.';
const DIAC_SYSTEM = 'You are taking an Azerbaijani language test. The sentence was typed without the Azerbaijani letters (ə→e, ı→i, ö→o, ü→u, ş→s, ç→c, ğ→g, capitals likewise). Put the letters ə ı ö ü ş ç ğ (and Ə İ Ö Ü Ş Ç Ğ) back where they belong. Change nothing else: no other letters, spacing or punctuation, and do not modernise old spellings. Reply as JSON.';

const task = (set) => (set.startsWith('cloze') ? 'cloze' : 'diacritics');
const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

function request(set, item) {
  if (task(set) === 'cloze') {
    return {
      system: CLOZE_SYSTEM,
      user: `${item.sentence}\n\n${item.options.map((o, i) => `${i}. ${o}`).join('\n')}`,
      schema: { type: 'object', properties: { answer: { type: 'integer', enum: [0, 1, 2, 3] } }, required: ['answer'] },
    };
  }
  return {
    system: DIAC_SYSTEM,
    user: item.input,
    schema: { type: 'object', properties: { output: { type: 'string' } }, required: ['output'] },
  };
}

async function ask(set, item) {
  const r = request(set, item);
  for (let tries = 1; ; tries++) {
    try {
      const res = await fetch(`${HOST}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: MODEL,
          stream: false,
          think: THINK,
          format: r.schema,
          options: { temperature: 0, num_predict: budget(set) },
          messages: [{ role: 'system', content: r.system }, { role: 'user', content: r.user }],
        }),
      });
      const body = await res.json();
      // A model without a thinking mode refuses `think`: ask again without it
      if (!res.ok && /think/i.test(body.error ?? '') && tries === 1) {
        throw Object.assign(new Error('no thinking mode'), { noThink: true });
      }
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      const j = JSON.parse(body.message?.content ?? '{}');
      return task(set) === 'cloze' ? { id: item.id, answer: j.answer } : { id: item.id, output: j.output ?? '' };
    } catch (e) {
      if (e.noThink) return askWithoutThink(set, item, r);
      if (tries >= 3) return task(set) === 'cloze' ? { id: item.id, answer: null, error: e.message } : { id: item.id, output: '', error: e.message };
      await new Promise((ok) => setTimeout(ok, 2000 * tries));
    }
  }
}

async function askWithoutThink(set, item, r) {
  const res = await fetch(`${HOST}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL, stream: false, format: r.schema,
      options: { temperature: 0, num_predict: budget(set) },
      messages: [{ role: 'system', content: r.system }, { role: 'user', content: r.user }],
    }),
  });
  const body = await res.json();
  try {
    const j = JSON.parse(body.message?.content ?? '{}');
    return task(set) === 'cloze' ? { id: item.id, answer: j.answer } : { id: item.id, output: j.output ?? '' };
  } catch (e) {
    return task(set) === 'cloze' ? { id: item.id, answer: null, error: e.message } : { id: item.id, output: '', error: e.message };
  }
}

fs.mkdirSync(OUT, { recursive: true });
for (const set of SETS) {
  const items = readJsonl(path.join(DIR, `${set}.jsonl`)).slice(0, LIMIT);
  const predFile = path.join(OUT, `${set}.predictions.jsonl`);
  const done = new Set(readJsonl(predFile).map((p) => p.id));
  const todo = items.filter((x) => !done.has(x.id));
  const out = fs.createWriteStream(predFile, { flags: 'a' });
  const started = Date.now();
  let n = 0;
  let next = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (next < todo.length) {
      const item = todo[next++];
      out.write(JSON.stringify(await ask(set, item)) + '\n');
      if (++n % 100 === 0) console.log(`${MODEL} ${set}: ${n}/${todo.length} (${Math.round((Date.now() - started) / 1000)} s)`);
    }
  }));
  await new Promise((ok) => out.end(ok));
  const scores = execFileSync('python3', ['-I', SCORER, task(set), path.join(DIR, `${set}.jsonl`), predFile], { encoding: 'utf8' });
  fs.writeFileSync(path.join(OUT, `${set}.scores.json`), scores);
  const all = JSON.parse(scores).all;
  console.log(`${MODEL} ${set}:`, task(set) === 'cloze' ? `${all.accuracy}%` : `ambiguous words ${all.ambiguous_word_accuracy}%, sentences ${all.sentence_accuracy}%`);
}

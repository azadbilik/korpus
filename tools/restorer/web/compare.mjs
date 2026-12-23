#!/usr/bin/env node
/**
 * Checks the JavaScript restorer against the MLX one: runs restorer.js on a diacritics benchmark
 * set and compares with the MLX run's predictions, line by line.
 *
 *   node tools/restorer/web/compare.mjs [data/restorer/web] [diacritics]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRestorer } from './restorer.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const dir = path.resolve(process.argv[2] ?? path.join(ROOT, 'data/restorer/web'));
const set = process.argv[3] ?? 'diacritics';
const B = path.join(ROOT, 'data/release/benchmark');
const jsonl = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

const meta = JSON.parse(fs.readFileSync(path.join(dir, 'restorer.json'), 'utf8'));
const bin = fs.readFileSync(path.join(dir, 'restorer.bin'));
const r = createRestorer(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const mlx = new Map(jsonl(path.join(B, 'runs', process.argv[4] ?? 'azadbilik-restorer', `${set}.predictions.jsonl`)).map((p) => [p.id, p.output]));
const items = jsonl(path.join(B, `${set}.jsonl`));
let same = 0, chars = 0;
const started = Date.now();
const out = [];
for (const it of items) {
  const o = r.restore(it.input);
  chars += it.input.length;
  if (o === mlx.get(it.id)) same++;
  else if (out.length < 5) out.push(`${mlx.get(it.id)}\n${o}`);
  if (process.env.WRITE) fs.appendFileSync(process.env.WRITE, JSON.stringify({ id: it.id, output: o }) + '\n');
}
const s = (Date.now() - started) / 1000;
console.log(`${same}/${items.length} identical to MLX · ${s.toFixed(1)}s · ${Math.round(chars / s)} chars/s`);
for (const d of out) console.log(d + '\n');

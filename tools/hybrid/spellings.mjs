#!/usr/bin/env node
/**
 * Writes data/hybrid/spellings.json: for each stripped word form with more than one real spelling
 * in the train split (the benchmark's own rule: 10+ uses, the second spelling 5%+ of them), its
 * spellings with their counts, commonest first. Spellings under 1% of uses are left out as slips.
 */
import fs from 'node:fs';
import path from 'node:path';
import { trainCounts } from '../../build/benchmark.mjs';

const OUT = path.resolve(import.meta.dirname, '../../data/hybrid');
const { spellings } = trainCounts(new Set());
const out = {};
for (const [k, m] of spellings) {
  const ranked = [...m].sort((a, b) => b[1] - a[1]);
  const total = ranked.reduce((n, [, c]) => n + c, 0);
  if (ranked.length < 2 || total < 10 || ranked[1][1] / total < 0.05) continue;
  out[k] = ranked.filter(([, c]) => c / total >= 0.01);
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'spellings.json'), JSON.stringify(out));
console.log(`${Object.keys(out).length} ambiguous forms`);

#!/usr/bin/env node
/**
 * Short everyday sentences under open licences, the corpus's only casual text besides donations.
 *
 *   node collectors/sentences.mjs
 *
 * - Tatoeba (tatoeba.org): sentences people write and translate, mostly everyday speech
 *   ("Nə var, nə yox?"). CC BY 2.0 FR: each row keeps its author's Tatoeba username and the
 *   sentence's page, which is the credit the licence asks for.
 * - Mozilla Common Voice: the Azerbaijani sentences people read aloud for the voice dataset,
 *   CC0 (github.com/common-voice/common-voice, server/data/az). Most are short sentences taken
 *   from Wikipedia, so they are plainer than conversation but still everyday Azerbaijani.
 *
 * Only Latin-script Azerbaijani; exact duplicates (after trimming) are kept once, Tatoeba first.
 * Each run rewrites data/sentences/sentences.jsonl. Needs `bunzip2` (macOS and Linux have it).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const OUT = path.resolve(import.meta.dirname, '../data/sentences');
const HEADERS = { 'User-Agent': 'azadbilik-korpus (+https://azadbilik.org)' };
const TATOEBA = 'https://downloads.tatoeba.org/exports/per_language/aze/aze_sentences_detailed.tsv.bz2';
const CV = 'https://raw.githubusercontent.com/common-voice/common-voice/main/server/data/az/';
const CV_FILES = ['sentence-collector.txt', 'wiki.az.txt'];

const CYRILLIC = /[\u0400-\u04FF]/;
const LATIN_AZ = /[A-Za-zƏəÇçĞğIıİiÖöŞşÜü]/;
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;

/** Latin-script Azerbaijani, with Cyrillic «ә» typed for «ə» put right */
export function clean(text) {
  const t = text.normalize('NFC').replace(/ә/g, 'ə').replace(/Ә/g, 'Ə').replace(/\s+/g, ' ').trim();
  if (!t || CYRILLIC.test(t) || !LATIN_AZ.test(t)) return null;
  return t;
}

/** One line of Tatoeba's detailed export: id, lang, text, username, added, modified */
export function tatoebaRow(line, collected) {
  const [id, lang, raw, user, added] = line.split('\t');
  if (lang !== 'aze') return null;
  const text = clean(raw ?? '');
  if (!text) return null;
  return {
    id: `tatoeba-${id}`,
    text,
    words: words(text),
    author: user && user !== '\\N' ? user : null,
    added: added && added !== '\\N' ? added.slice(0, 10) : null,
    url: `https://tatoeba.org/sentences/show/${id}`,
    source: 'tatoeba',
    license: 'CC-BY-2.0-FR',
    language: 'aze',
    script: 'Latn',
    needs_review: false,
    collected,
  };
}

async function get(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const collected = new Date().toISOString().slice(0, 10);
  const seen = new Set();
  const rows = [];
  const keep = (r) => {
    if (!r || seen.has(r.text)) return 0;
    seen.add(r.text);
    rows.push(r);
    return 1;
  };

  const tsv = execFileSync('bunzip2', ['-c'], { input: await get(TATOEBA), maxBuffer: 1 << 28 }).toString('utf8');
  let tatoeba = 0;
  for (const line of tsv.split('\n')) if (line) tatoeba += keep(tatoebaRow(line, collected));

  let cv = 0;
  for (const file of CV_FILES) {
    const lines = (await get(CV + file)).toString('utf8').split('\n');
    lines.forEach((raw, i) => {
      const text = clean(raw);
      if (!text) return;
      cv += keep({
        id: `commonvoice-${file.replace(/\.txt$/, '')}-${i + 1}`,
        text,
        words: words(text),
        url: `${CV}${file}`.replace('raw.githubusercontent.com', 'github.com').replace('/main/', '/blob/main/'),
        source: 'common-voice',
        license: 'CC0-1.0',
        language: 'aze',
        script: 'Latn',
        needs_review: false,
        collected,
      });
    });
  }

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'sentences.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const w = rows.reduce((n, r) => n + r.words, 0);
  console.log(`sentences: ${rows.length} (Tatoeba ${tatoeba}, Common Voice ${cv}), ${w.toLocaleString('en')} words`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

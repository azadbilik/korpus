#!/usr/bin/env node
/**
 * Parliament texts for a release: data/meclis → data/release/parliament.jsonl, one row per law,
 * resolution, session transcript, or reading of a bill, cleaned by clean.mjs.
 *
 * Official texts of a legislative nature are not protected by copyright in Azerbaijan (Law on
 * Copyright and Related Rights, art. 7), so every row is marked public domain. Session
 * transcripts are the parliament's own official record; the card says so.
 */
import fs from 'node:fs';
import path from 'node:path';
import { clean } from './clean.mjs';

const DATA = path.resolve(import.meta.dirname, '../data');
const SRC = path.join(DATA, 'meclis');
const OUT = path.join(DATA, 'release', 'parliament');
const SECTIONS = ['laws', 'resolutions', 'transcripts', 'bills'];
const MIN_WORDS = 20;

const words = (s) => s.split(/\s+/).filter(Boolean).length;
const safe = (id) => id.replace(/[^\w.-]+/g, '_');

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

/** The text files one listed item produced: one, or one per reading for a bill */
function textsOf(section, item) {
  const dir = path.join(SRC, 'text', section);
  const base = safe(item.id);
  if (section !== 'bills') {
    const f = path.join(dir, `${base}.txt`);
    return fs.existsSync(f) ? [{ file: f, reading: null }] : [];
  }
  const out = [];
  for (let r = 1; fs.existsSync(path.join(dir, `${base}.r${r}.txt`)); r++) {
    out.push({ file: path.join(dir, `${base}.r${r}.txt`), reading: r });
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, 'parliament.jsonl');
  const out = fs.createWriteStream(`${file}.tmp`);
  const stats = {};
  const seen = new Set();
  for (const section of SECTIONS) {
    const s = (stats[section] = { listed: 0, rows: 0, words: 0, missing: 0, short: 0, garbled: 0 });
    for (const item of readJsonl(path.join(SRC, `${section}.jsonl`))) {
      s.listed++;
      const texts = textsOf(section, item);
      if (!texts.length) { s.missing++; continue; }
      for (const { file: f, reading } of texts) {
        const id = `meclis-${section}-${safe(item.id.trim())}${reading ? `-r${reading}` : ''}`;
        if (seen.has(id)) continue;
        seen.add(id);
        let text = clean(fs.readFileSync(f, 'utf8'));
        // Older entries' pages carry the heading above the text, which repeats the title
        const norm = (t) => t.replace(/[“”«»"]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
        const [first, ...rest] = text.split('\n');
        if (rest.length && norm(first) === norm(item.title)) text = rest.join('\n');
        const n = words(text);
        if (n < MIN_WORDS) { s.short++; continue; }
        // U+FFFD: characters the site itself served broken; kept, but marked for review
        const garbled = (text.match(/\uFFFD/g) ?? []).length;
        if (garbled) s.garbled++;
        out.write(JSON.stringify({
          id,
          section,
          title: item.title,
          date: item.date ?? null,
          number: item.number ?? null,
          reading,
          text,
          words: n,
          url: item.url,
          source: 'meclis.gov.az',
          license: 'public-domain',
          transcription: item.format === 'html' || section === 'bills' ? 'web-text' : 'text-layer',
          needs_review: garbled > 0,
          collected: item.listed,
        }) + '\n');
        s.rows++;
        s.words += n;
      }
    }
  }
  out.end(() => {
    fs.renameSync(`${file}.tmp`, file);
    fs.writeFileSync(path.join(OUT, 'parliament.stats.json'), JSON.stringify(stats, null, 2) + '\n');
    for (const [k, s] of Object.entries(stats)) {
      console.log(`${k.padEnd(12)} ${String(s.rows).padStart(6)} rows ${String(s.words).padStart(10)} words  (${s.missing} without text, ${s.short} too short, ${s.garbled} with broken characters)`);
    }
  });
}

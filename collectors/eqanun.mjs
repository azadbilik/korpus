#!/usr/bin/env node
/**
 * e-qanun.az, the Ministry of Justice's official database of legal acts.
 *
 * Acts are numbered from 1 up; api.e-qanun.az/framework/<id> answers each act's details (title,
 * type, number, status, dates, official publications) and the address of its full text. A missing
 * id answers HTTP 500. The search needs a term, so the collector walks the ids.
 *
 *   node collectors/eqanun.mjs acts [--from N] [--to N]   details of every act → data/eqanun/acts.jsonl
 *   node collectors/eqanun.mjs texts                       full texts → data/eqanun/texts/<id>.html
 *
 * Texts already there as <id>.html.gz (gzipped, as copied from an earlier download) count as done.
 *
 * Both are resumable: ids already written are skipped. One request a second.
 *
 * The full texts (e-qanun.az/frameworks/…) are served only to connections from Azerbaijan; from
 * elsewhere they answer 403. `texts` stops at the first 403 and says so: run it from an
 * Azerbaijani connection. The details (`acts`) answer from anywhere.
 *
 * Official legal acts are not protected by copyright in Azerbaijan (check the current text of the
 * Law on Copyright and Related Rights, art. 7, before release).
 */
import fs from 'node:fs';
import path from 'node:path';

const API = 'https://api.e-qanun.az';
const SITE = 'https://e-qanun.az';
const OUT = path.resolve(import.meta.dirname, '../data/eqanun');
const HEADERS = { 'Accept-Language': 'AZ', 'User-Agent': 'azadbilik-korpus (+https://azadbilik.org)' };
const DELAY_MS = 1000;
/** Stop walking after this many missing ids in a row: past the newest act */
const GAP = 300;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : fallback;
}

/** "17.05.2015" → "2015-05-17" */
function isoDate(d) {
  const m = d?.match(/^(\d{2})[.-](\d{2})[.-](\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : d || null;
}

async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      return await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      if (i >= tries) throw e;
      await sleep(5000 * i);
    }
  }
}

function readIds(file) {
  if (!fs.existsSync(file)) return new Set();
  return new Set(
    fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).id),
  );
}

async function acts() {
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, 'acts.jsonl');
  const done = readIds(file);
  const out = fs.createWriteStream(file, { flags: 'a' });
  const from = arg('from', 1);
  const to = arg('to', Infinity);
  let missing = 0;
  let written = 0;
  for (let id = from; id <= to && missing < GAP; id++) {
    if (done.has(id)) { missing = 0; continue; }
    const res = await get(`${API}/framework/${id}`);
    await sleep(DELAY_MS);
    if (res.status !== 200) { missing++; continue; }
    missing = 0;
    const d = (await res.json())?.data ?? {};
    const r = d.requisite ?? {};
    out.write(JSON.stringify({
      id,
      title: r.title ?? null,
      type: r.typeName ?? null,
      number: r.citation ?? null,
      status: r.statusName ?? null,
      accepted: isoDate(r.acceptDate),
      effective: isoDate(r.effectDate),
      registered: isoDate(r.registerDate),
      register_code: r.registerCode || null,
      class_codes: r.classCodes ?? [],
      publications: (r.fields ?? []).map((f) => ({ in: f.name, field: f.fieldName, value: f.fieldValue })),
      text_url: d.htmlUrl ?? null,
      url: `${SITE}/framework/${id}`,
    }) + '\n');
    if (++written % 100 === 0) console.log(`acts: ${written} new, at id ${id}`);
  }
  out.end();
  console.log(`acts: ${written} new (${done.size + written} in all)`);
}

async function texts() {
  const file = path.join(OUT, 'acts.jsonl');
  if (!fs.existsSync(file)) throw new Error('No acts yet: run `acts` first');
  const dir = path.join(OUT, 'texts');
  fs.mkdirSync(dir, { recursive: true });
  let written = 0;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    const act = JSON.parse(line);
    const target = path.join(dir, `${act.id}.html`);
    if (!act.text_url || fs.existsSync(target) || fs.existsSync(`${target}.gz`)) continue;
    const res = await get(act.text_url);
    await sleep(DELAY_MS);
    if (res.status === 403) {
      console.error('texts: e-qanun.az answers 403. The full texts are served only to connections from Azerbaijan; run `texts` from one.');
      process.exitCode = 1;
      break;
    }
    if (res.status !== 200) { console.warn(`texts: ${act.id} answered ${res.status}`); continue; }
    fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()));
    if (++written % 100 === 0) console.log(`texts: ${written} new`);
  }
  console.log(`texts: ${written} new`);
}

const command = process.argv[2];
if (command === 'acts') await acts();
else if (command === 'texts') await texts();
else {
  console.error('usage: node collectors/eqanun.mjs acts [--from N] [--to N] | texts');
  process.exitCode = 2;
}

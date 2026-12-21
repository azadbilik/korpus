#!/usr/bin/env node
/**
 * meclis.gov.az, the Milli Məclis (parliament): its laws, resolutions, session transcripts and
 * bills, in Azerbaijani.
 *
 *   node collectors/meclis.mjs list  [section…]   walk the listings → data/meclis/<section>.jsonl
 *   node collectors/meclis.mjs fetch [section…] [--limit N]   documents → data/meclis/files/<section>/,
 *                                                 their text → data/meclis/text/<section>/<id>.txt
 *
 * Sections (all by default): laws, resolutions, transcripts, bills. Laws, resolutions and
 * transcripts are PDFs with a text layer, read with `pdftotext` (poppler: `brew install poppler`);
 * older entries (laws before 2019 and the like) are pages with the text in them, kept as
 * `page-<id>`.
 * A bill is an HTML page with one tab per reading; each reading's text is kept, as
 * `<id>.r1.txt`, `<id>.r2.txt`, `<id>.r3.txt`.
 *
 * Resumable: `list` adds only items it hasn't seen, `fetch` skips files already on disk. One
 * request a second. The transcripts name the deputies and officials who speak: they speak in
 * office, in a public session, and the record is the parliament's own.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SITE = 'https://meclis.gov.az';
const OUT = path.resolve(import.meta.dirname, '../data/meclis');
const HEADERS = { 'User-Agent': 'azadbilik-korpus (+https://azadbilik.org)' };
const DELAY_MS = 1000;
/** Safety stop for a listing that never runs out */
const MAX_PAGES = 1000;

const SECTIONS = {
  laws: { page: 'cat-qanun.php', cat: 72, kind: 'pdf' },
  resolutions: { page: 'cat-qanun.php', cat: 138, kind: 'pdf' },
  transcripts: { page: 'cat-cari.php', cat: 84, kind: 'pdf' },
  bills: { page: 'cat-layihe.php', cat: 83, kind: 'bill' },
};

const MONTHS = {
  yanvar: 1, fevral: 2, mart: 3, aprel: 4, may: 5, iyun: 6,
  iyul: 7, avqust: 8, sentyabr: 9, oktyabr: 10, noyabr: 11, dekabr: 12,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad = (n) => String(n).padStart(2, '0');

/** "30 oktyabr 2026" or "13.07.2026" → "2026-10-30" / "2026-07-13" */
function isoDate(text) {
  const named = text.match(/(\d{1,2})\s+([a-zəğıöüçş]+)\s+(\d{4})/i);
  if (named && MONTHS[named[2].toLowerCase()]) return `${named[3]}-${pad(MONTHS[named[2].toLowerCase()])}-${pad(named[1])}`;
  const dotted = text.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  return dotted ? `${dotted[3]}-${dotted[2]}-${dotted[1]}` : null;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…', uuml: 'ü', Uuml: 'Ü', ouml: 'ö', Ouml: 'Ö', ccedil: 'ç', Ccedil: 'Ç' };
function unescape(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name] ?? m);
}

/** HTML → plain text, keeping paragraph breaks */
function htmlText(html) {
  return unescape(
    html
      .replace(/\r\n?/g, '\n')
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h\d|li|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(60_000) });
      await sleep(DELAY_MS);
      return res;
    } catch (e) {
      if (i >= tries) throw e;
      await sleep(5000 * i);
    }
  }
}

/** The items of one listing page, and how many entries the page had (0: past the last page) */
function parseListing(html, section) {
  const items = [];
  const blocks = html.split('<article class="post post-tp-24"').slice(1);
  for (const block of blocks) {
    const a = block.match(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) continue;
    const href = a[1];
    const title = htmlText(a[2]);
    const head = htmlText(block.slice(0, block.indexOf(a[0])));
    const url = href.startsWith('http') ? href.replace(/(?<!:)\/\/+/g, '/') : `${SITE}/${href}`;
    if (section === 'bills') {
      const id = href.match(/id=(\d+)/)?.[1];
      if (!id || !/par=0/.test(href)) continue;
      items.push({ id, title, date: isoDate(head), url: `${SITE}/news-layihe.php?id=${id}&lang=az&par=0` });
    } else if (/^news-[a-z]+\.php\?id=\d+/.test(href)) {
      // Older entries (laws before 2019 and the like) are a page with the text in it, not a PDF
      const n = href.match(/id=(\d+)/)[1];
      items.push({
        id: `page-${n}`,
        title,
        date: isoDate(head) ?? isoDate(title),
        number: head.match(/Nömrə:\s*(\S+)/)?.[1] ?? null,
        url: `${SITE}/${href.replace(/&lang=\w+/, '')}&lang=az`,
        format: 'html',
      });
    } else {
      if (!/\.pdf$/i.test(href)) continue;
      const file = decodeURIComponent(href.split('/').pop());
      items.push({
        id: file.replace(/\.pdf$/i, ''),
        title,
        date: isoDate(head) ?? isoDate(title),
        number: head.match(/Nömrə:\s*(\S+)/)?.[1] ?? null,
        url,
      });
    }
  }
  return { items, entries: blocks.length };
}

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

async function list(section) {
  const { page, cat } = SECTIONS[section];
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `${section}.jsonl`);
  const seen = new Set(readJsonl(file).map((r) => r.id));
  const out = fs.createWriteStream(file, { flags: 'a' });
  let added = 0;
  let prevFirst = null;
  for (let p = 0; p < MAX_PAGES; p++) {
    const res = await get(`${SITE}/${page}?p=${p}&cat=${cat}&lang=az`);
    if (res.status !== 200) { console.warn(`${section}: page ${p} answered ${res.status}`); break; }
    const { items, entries } = parseListing(await res.text(), section);
    // Past the last page the site answers an empty list, or repeats the last page
    if (!entries || (items.length && items[0].id === prevFirst)) break;
    if (items.length) prevFirst = items[0].id;
    for (const item of items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.write(JSON.stringify({ section, ...item, listed: new Date().toISOString().slice(0, 10) }) + '\n');
      added++;
    }
    if (p % 10 === 9) console.log(`${section}: page ${p + 1}, ${seen.size} items`);
  }
  await new Promise((r) => out.end(r));
  console.log(`${section}: ${added} new, ${seen.size} in all`);
}

/** An older entry's page: the text is the article inside .post-content, under its title */
function pageText(html) {
  const start = html.indexOf('<div class="post-content">');
  if (start < 0) return '';
  const article = html.slice(start, html.indexOf('</article>', start))
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<div class="meta-tp-5">[\s\S]*?<\/div>/, '');
  return htmlText(article).replace(/\n*Fayl şəklində yüklə\s*$/, '').trim();
}

/** A bill's readings: one `tab-item` per reading; the last tab is the public-comment form */
function billReadings(html) {
  return html
    .split(/<div class="tab-item"/)
    .slice(1)
    .filter((chunk) => !/<form/i.test(chunk.slice(0, chunk.search(/<div class="tab-item"|$/))))
    .map((chunk) => htmlText(`<div${chunk}`))
    .filter((t) => t.split(/\s+/).length > 20);
}

async function fetchSection(section, limit = Infinity) {
  const items = readJsonl(path.join(OUT, `${section}.jsonl`)).slice(0, limit);
  if (!items.length) throw new Error(`${section}: nothing listed yet; run \`list ${section}\` first`);
  const files = path.join(OUT, 'files', section);
  const texts = path.join(OUT, 'text', section);
  fs.mkdirSync(files, { recursive: true });
  fs.mkdirSync(texts, { recursive: true });
  let done = 0;
  let failed = 0;
  for (const item of items) {
    const safe = item.id.replace(/[^\w.-]+/g, '_');
    if (SECTIONS[section].kind === 'bill') {
      const raw = path.join(files, `${safe}.html`);
      if (!fs.existsSync(raw)) {
        const res = await get(item.url);
        if (res.status !== 200) { failed++; continue; }
        fs.writeFileSync(raw, await res.text());
      }
      billReadings(fs.readFileSync(raw, 'utf8')).forEach((text, i) => {
        const target = path.join(texts, `${safe}.r${i + 1}.txt`);
        if (!fs.existsSync(target)) fs.writeFileSync(target, text + '\n');
      });
    } else if (item.format === 'html') {
      const raw = path.join(files, `${safe}.html`);
      const target = path.join(texts, `${safe}.txt`);
      if (!fs.existsSync(raw)) {
        const res = await get(item.url);
        if (res.status !== 200) { failed++; continue; }
        fs.writeFileSync(raw, await res.text());
      }
      if (!fs.existsSync(target)) {
        const text = pageText(fs.readFileSync(raw, 'utf8'));
        if (text.split(/\s+/).length < 20) { failed++; continue; }
        fs.writeFileSync(target, text + '\n');
      }
    } else {
      const raw = path.join(files, `${safe}.pdf`);
      const target = path.join(texts, `${safe}.txt`);
      if (!fs.existsSync(raw)) {
        const res = await get(item.url);
        const body = Buffer.from(await res.arrayBuffer());
        if (res.status !== 200 || body.subarray(0, 4).toString() !== '%PDF') { failed++; continue; }
        fs.writeFileSync(raw, body);
      }
      if (!fs.existsSync(target)) {
        try {
          execFileSync('pdftotext', ['-enc', 'UTF-8', raw, target], { stdio: 'ignore' });
        } catch {
          failed++;
          continue;
        }
      }
    }
    if (++done % 100 === 0) console.log(`${section}: ${done}/${items.length}`);
  }
  console.log(`${section}: ${done} done, ${failed} failed, of ${items.length}`);
}

const args = process.argv.slice(2);
const limitAt = args.indexOf('--limit');
const limit = limitAt >= 0 ? Number(args.splice(limitAt, 2)[1]) : Infinity;
const [command, ...rest] = args;
const sections = rest.length ? rest : Object.keys(SECTIONS);
const unknown = sections.filter((s) => !SECTIONS[s]);
if (!['list', 'fetch'].includes(command) || unknown.length) {
  console.error(`usage: node collectors/meclis.mjs list|fetch [${Object.keys(SECTIONS).join('|')}…]`);
  process.exitCode = 2;
} else {
  for (const s of sections) await (command === 'list' ? list(s) : fetchSection(s, limit));
}

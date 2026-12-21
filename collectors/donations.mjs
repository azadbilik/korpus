#!/usr/bin/env node
/**
 * Text people donated on azadbilik.org/bagisla, as the corpus gets it: only donations an editor
 * accepted in kitabxana's admin (Bağışlar), read from its editor-only API.
 *
 *   KITABXANA_TOKEN=<token> node collectors/donations.mjs [--api https://kitabxana.az/api]
 *
 * The token is an editor's login: sign in at kitabxana.az/admin, then copy `token` from the
 * browser's local storage (it lasts 8 hours). Never commit it.
 *
 * Each run rewrites data/donations/donations.jsonl from scratch, so a donation an editor later
 * rejects or sends back to waiting drops out of the next build. Kept: the text and what the donor
 * said about it. Left out: the email, the editor's note, and exact times (the date is enough).
 */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(import.meta.dirname, '../data/donations');
const HEADERS = { 'User-Agent': 'azadbilik-korpus (+https://azadbilik.org)' };
const PAGE = 100;

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const api = opt('--api', 'https://kitabxana.az/api').replace(/\/$/, '');
const token = process.env.KITABXANA_TOKEN;
if (!token) {
  console.error('KITABXANA_TOKEN is not set: sign in at kitabxana.az/admin and copy `token` from local storage');
  process.exit(1);
}

const SCRIPTS = { LATIN: 'Latn', CYRILLIC: 'Cyrl', ARABIC: 'Arab' };
const day = (iso) => iso.slice(0, 10);
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;

/** One donation as a corpus row: nothing that could reach the donor */
export function toRow(d, collected) {
  return {
    id: `donation-${d.id}`,
    text: d.text.replace(/\r\n?/g, '\n').trim(),
    title: d.title ?? null,
    kind: d.kind,
    script: SCRIPTS[d.script] ?? d.script,
    region: d.region ?? null,
    year_written: d.yearWritten ?? null,
    words: words(d.text),
    donated_on: day(d.createdAt),
    consent_version: d.consentVersion,
    license: 'CC0-1.0',
    source: 'azadbilik.org/bagisla',
    transcription: 'born-digital',
    needs_review: false,
    collected,
  };
}

async function fetchAccepted() {
  const all = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${api}/admin/donations?status=ACCEPTED&limit=${PAGE}&page=${page}`, {
      headers: { ...HEADERS, Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) throw new Error('token refused: it has run out or is not an editor\'s (sign in again)');
    if (res.status === 403) throw new Error('this account is not an editor');
    if (!res.ok) throw new Error(`${api} answered ${res.status}`);
    const { data, meta } = await res.json();
    // The API is asked for accepted ones only; check anyway, since a wrong row cannot be taken back once released
    all.push(...data.filter((d) => d.status === 'ACCEPTED'));
    if (page >= (meta?.totalPages ?? 1)) break;
  }
  return all;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const collected = new Date().toISOString().slice(0, 10);
  const accepted = await fetchAccepted();
  const rows = accepted
    .map((d) => toRow(d, collected))
    .sort((a, b) => a.donated_on.localeCompare(b.donated_on) || a.id.localeCompare(b.id));
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, 'donations.jsonl');
  fs.writeFileSync(`${file}.tmp`, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
  fs.renameSync(`${file}.tmp`, file);
  const byKind = {};
  for (const r of rows) byKind[r.kind] = (byKind[r.kind] ?? 0) + 1;
  const total = rows.reduce((n, r) => n + r.words, 0);
  console.log(`donations: ${rows.length} accepted, ${total} words → ${path.relative(process.cwd(), file)}`);
  if (rows.length) console.log(`  by kind: ${Object.entries(byKind).map(([k, n]) => `${k} ${n}`).join(', ')}`);
}

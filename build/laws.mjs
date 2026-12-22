#!/usr/bin/env node
/**
 * The laws part: legal acts from e-qanun.az (the Ministry of Justice's database) as plain text.
 *
 * Reads data/eqanun/acts.jsonl and the texts in data/eqanun/texts/<id>.html or .html.gz (see
 * collectors/eqanun.mjs) and writes data/release/laws/laws.jsonl, one row per act, in the text the
 * database serves today (amended acts as amended).
 *
 * The texts are Word documents saved as HTML, in whatever code page they were typed in
 * (windows-1251, -1252, -1254 or UTF-8, as each file declares); each is decoded by its own
 * declaration, its paragraphs kept one per line and tables dropped to their cell text.
 *
 * A few texts were typed in one code page and saved as another, so their letters come out as
 * symbols (£, º, Ø, ð, ý, þ); those rows keep `needs_review: true`.
 *
 * Left out: pardon decrees and decrees of awards and honorary titles. They are lists of private
 * people's names with a line of law around them, which a text corpus has no use for and which
 * Azad Bilik does not republish.
 *
 *   node build/laws.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DATA = path.resolve(import.meta.dirname, '../data');
const SRC = path.join(DATA, 'eqanun');
const OUT = path.join(DATA, 'release/laws');

/** Titles of acts that are lists of people: pardons, awards, honorary titles */
export const PEOPLE_LISTS = /əfv edilməsi|əfv olunması|əfv haqqında|təltif edilməsi|təltif olunması|fəxri ad(ı|ların)? verilməsi|fəxri adlarının verilməsi/iu;

const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', bdquo: '„', lsquo: '‘', rsquo: '’', sbquo: '‚', ndash: '–', mdash: '—', hellip: '…', shy: '', bull: '•', middot: '·', deg: '°', sect: '§', copy: '©', reg: '®', times: '×', divide: '÷', plusmn: '±', frac12: '½', frac14: '¼', frac34: '¾', sup2: '²', sup3: '³', micro: 'µ', para: '¶', euro: '€', trade: '™', szlig: 'ß' };
/** Latin-1 letters by entity name: &uuml; ü, &Ccedil; Ç, &ouml; ö and the rest */
const MARKS = { uml: '\u0308', acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', cedil: '\u0327', ring: '\u030a' };
const unescape = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  if (e in ENTITIES || e.toLowerCase() in ENTITIES) return ENTITIES[e] ?? ENTITIES[e.toLowerCase()];
  const l = e.match(/^([A-Za-z])(uml|acute|grave|circ|tilde|cedil|ring)$/);
  return l ? (l[1] + MARKS[l[2]]).normalize('NFC') : m;
});

/** The bytes of one text, decoded by the code page it declares */
export function decode(buf) {
  const head = buf.subarray(0, 4096).toString('latin1');
  const cs = (head.match(/charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8').toLowerCase();
  try {
    return new TextDecoder(cs).decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}

/** Word HTML → paragraphs, one per line */
export function htmlToText(html) {
  let t = html;
  const body = t.search(/<body[\s>]/i);
  if (body >= 0) t = t.slice(body);
  // White space in the source (Word wraps its lines) is a space; paragraphs come from the tags
  t = t
    .replace(/\s+/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(style|script|xml)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|h\d|li|tr|table|title)>|<br\s*\/?>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return unescape(t)
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((l) => l.replace(/[ \t\r\f\v]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .normalize('NFC');
}

/** Signs of a text decoded in the wrong code page */
export const GARBLED = /&[A-Za-z]+;|[£ºØðþýÐÞÝ¢¥]/u;

function readText(id) {
  for (const [ext, unzip] of [['.html', false], ['.html.gz', true]]) {
    const f = path.join(SRC, 'texts', `${id}${ext}`);
    if (fs.existsSync(f)) {
      const raw = fs.readFileSync(f);
      return htmlToText(decode(unzip ? zlib.gunzipSync(raw) : raw));
    }
  }
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const acts = fs.readFileSync(path.join(SRC, 'acts.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  fs.mkdirSync(OUT, { recursive: true });
  const out = fs.createWriteStream(path.join(OUT, 'laws.jsonl'));
  const stats = { acts: acts.length, rows: 0, words: 0, noText: 0, peopleLists: 0, empty: 0, byType: {} };
  const collected = new Date().toISOString().slice(0, 10);
  for (const a of acts) {
    if (PEOPLE_LISTS.test(a.title ?? '')) { stats.peopleLists++; continue; }
    const text = readText(a.id);
    if (text === null) { stats.noText++; continue; }
    const words = text.split(/\s+/).filter(Boolean).length;
    if (words < 10) { stats.empty++; continue; }
    out.write(JSON.stringify({
      id: `eqanun-${a.id}`,
      title: a.title,
      type: a.type,
      number: a.number,
      status: a.status,
      accepted: a.accepted,
      effective: a.effective,
      text,
      words,
      url: a.url,
      source: 'e-qanun',
      license: 'public-domain-official-text',
      transcription: 'web-text',
      needs_review: GARBLED.test(text),
      collected,
    }) + '\n');
    stats.rows++;
    stats.words += words;
    stats.byType[a.type] = (stats.byType[a.type] ?? 0) + 1;
  }
  out.end();
  fs.writeFileSync(path.join(OUT, 'laws.stats.json'), JSON.stringify(stats, null, 2));
  console.log(`laws: ${stats.rows} acts, ${stats.words.toLocaleString('en-US')} words; left out ${stats.peopleLists} lists of people, ${stats.noText} without text, ${stats.empty} empty`);
}

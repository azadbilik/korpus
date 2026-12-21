/**
 * Turns `pdftotext` output into running text: one paragraph per line, page numbers and page
 * breaks gone, hard-wrapped lines joined, words broken over a line joined, and words printed
 * letter-spaced («Q A N U N U») closed up. Tables of figures (vote counts) lose their numbers;
 * the corpus is for language, not for the figures, which stay in the source PDF.
 */

const TERMINAL = /[.!?:;»”")]$/;
const STARTS_ITEM = /^(?:Maddə\s+\d|\d+(?:\.\d+)*[.)]\s|[-–—•]\s|[«“"]|[IVX]+\.\s|\(\w\)\s|[A-ZƏÖÜĞİŞÇ][A-ZƏÖÜĞİŞÇ.\s]{2,}\.\s)/u;
const UPPER_START = /^[\p{Lu}\d«“"(–—-]/u;

/** «Q A N U N U» → «QANUNU»: runs of four or more single letters split by single spaces */
export function closeLetterSpacing(line) {
  return line
    .replace(/(?<!\S)(?:\p{L} ){3,}\p{L}(?!\S)/gu, (m) => m.replace(/ /g, ''))
    // One spaced run can hold two words; this one opens nearly every law
    .replace(/\b(Q|q)əraraalır\b/g, '$1ərara alır');
}

export function clean(raw) {
  const lines = raw
    .replace(/\r\n?/g, '\n')
    .replace(/\f/g, '\n\n')
    .split('\n')
    .map((l) => closeLetterSpacing(l.replace(/\s+/g, ' ').trim()));

  const paragraphs = [];
  let cur = '';
  // A blank line or a line of figures (page number, table cell) since the last text line
  let gap = false;
  const flush = () => {
    if (cur) paragraphs.push(cur);
    cur = '';
  };

  for (const line of lines) {
    if (!line || /^[\d\s.,%–-]+$/.test(line)) {
      gap = true;
      continue;
    }
    if (gap) {
      gap = false;
      // A page break inside a sentence: the paragraph goes on if the text before it had not
      // ended and the text after it starts in lower case
      if (!(cur && !TERMINAL.test(cur) && /^\p{Ll}/u.test(line))) flush();
    }
    if (!cur) {
      cur = line;
    } else if (/\p{L}-$/u.test(cur) && /^\p{Ll}/u.test(line)) {
      // A word broken over the line: «dəyişik-» + «liklər»
      cur = cur.slice(0, -1) + line;
    } else if (STARTS_ITEM.test(line) || (TERMINAL.test(cur) && UPPER_START.test(line))) {
      flush();
      cur = line;
    } else {
      cur += ' ' + line;
    }
  }
  flush();
  return paragraphs.join('\n');
}

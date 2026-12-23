/**
 * The Azad Bilik diacritics restorer in plain JavaScript: no libraries, runs in a browser, a
 * browser extension, a web worker or Node. It puts ə ı ö ü ş ç ğ (and capitals) back into text
 * typed without them. Only e i o u s c g (E I O U S C G) can change; everything else passes through.
 *
 *   import { loadRestorer } from './restorer.js';
 *   const r = await loadRestorer('./model/');   // restorer.json + restorer.bin from export-web.py
 *   r.restore('Seher seherinde');                // 'Səhər şəhərində'
 *
 * The model is the same small transformer as tools/restorer/model.py (MLX), with float16 weights.
 */

const MARK = { e: 'ə', i: 'ı', o: 'ö', u: 'ü', s: 'ş', c: 'ç', g: 'ğ', E: 'Ə', I: 'İ', O: 'Ö', U: 'Ü', S: 'Ş', C: 'Ç', G: 'Ğ' };
const UNMARK = Object.fromEntries(Object.entries(MARK).map(([k, v]) => [v, k]));
const UNK = 1;

/** Text with the Azerbaijani letters taken out, as the model expects it */
export const strip = (text) => text.replace(/[əıöüşçğƏİÖÜŞÇĞ]/g, (c) => UNMARK[c]);

function halfToFloat(h) {
  const s = (h & 0x8000) >> 15, e = (h & 0x7c00) >> 10, f = h & 0x03ff;
  if (e === 0) return (s ? -1 : 1) * 2 ** -14 * (f / 1024);
  if (e === 31) return f ? NaN : (s ? -1 : 1) * Infinity;
  return (s ? -1 : 1) * 2 ** (e - 15) * (1 + f / 1024);
}

function decode(meta, buffer) {
  const half = new Uint16Array(buffer);
  const out = {};
  for (const t of meta.tensors) {
    const n = t.shape.reduce((a, b) => a * b, 1);
    const a = new Float32Array(n);
    const start = t.offset / 2;
    for (let i = 0; i < n; i++) a[i] = halfToFloat(half[start + i]);
    out[t.name] = a;
  }
  return out;
}

/** y (rows × O) = x (rows × I) · Wᵀ + b, with W stored (O × I) as in MLX; four rows at a time */
function linear(x, rows, I, W, O, b) {
  const y = new Float32Array(rows * O);
  let t = 0;
  for (; t + 3 < rows; t += 4) {
    const x0 = t * I, x1 = x0 + I, x2 = x1 + I, x3 = x2 + I;
    for (let o = 0; o < O; o++) {
      const wo = o * I;
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
      for (let i = 0; i < I; i++) {
        const w = W[wo + i];
        s0 += x[x0 + i] * w;
        s1 += x[x1 + i] * w;
        s2 += x[x2 + i] * w;
        s3 += x[x3 + i] * w;
      }
      const bo = b ? b[o] : 0;
      y[t * O + o] = s0 + bo;
      y[(t + 1) * O + o] = s1 + bo;
      y[(t + 2) * O + o] = s2 + bo;
      y[(t + 3) * O + o] = s3 + bo;
    }
  }
  for (; t < rows; t++) {
    const xo = t * I;
    for (let o = 0; o < O; o++) {
      const wo = o * I;
      let s = 0;
      for (let i = 0; i < I; i++) s += x[xo + i] * W[wo + i];
      y[t * O + o] = s + (b ? b[o] : 0);
    }
  }
  return y;
}

function layerNorm(x, rows, D, g, b) {
  const y = new Float32Array(rows * D);
  for (let t = 0; t < rows; t++) {
    const o = t * D;
    let mean = 0;
    for (let j = 0; j < D; j++) mean += x[o + j];
    mean /= D;
    let v = 0;
    for (let j = 0; j < D; j++) v += (x[o + j] - mean) ** 2;
    const inv = 1 / Math.sqrt(v / D + 1e-5);
    for (let j = 0; j < D; j++) y[o + j] = (x[o + j] - mean) * inv * g[j] + b[j];
  }
  return y;
}

function attention(q, k, v, L, D, H) {
  const hd = D / H, scale = 1 / Math.sqrt(hd);
  const out = new Float32Array(L * D);
  const scores = new Float32Array(L);
  for (let h = 0; h < H; h++) {
    const ho = h * hd;
    for (let t = 0; t < L; t++) {
      let max = -Infinity;
      for (let u = 0; u < L; u++) {
        let s = 0;
        for (let d = 0; d < hd; d++) s += q[t * D + ho + d] * k[u * D + ho + d];
        s *= scale;
        scores[u] = s;
        if (s > max) max = s;
      }
      let sum = 0;
      for (let u = 0; u < L; u++) sum += (scores[u] = Math.exp(scores[u] - max));
      for (let u = 0; u < L; u++) {
        const p = scores[u] / sum;
        for (let d = 0; d < hd; d++) out[t * D + ho + d] += p * v[u * D + ho + d];
      }
    }
  }
  return out;
}

export function createRestorer(meta, buffer) {
  const W = decode(meta, buffer);
  const { dims: D, layers, heads: H, max_len: MAX } = meta.config;
  const F = W['encoder.layers.0.linear1.bias'].length;
  const index = new Map(meta.vocab.map((c, i) => [c, i + 2]));
  const pos = new Float32Array(MAX * D);
  for (let t = 0; t < MAX; t++) {
    for (let i = 0; i < D / 2; i++) {
      const a = t / 10000 ** ((2 * i) / D);
      pos[t * D + i] = Math.sin(a);
      pos[t * D + D / 2 + i] = Math.cos(a);
    }
  }

  /** One logit per character of a stripped piece (at most max_len characters) */
  function logits(chars) {
    const L = chars.length;
    let x = new Float32Array(L * D);
    const E = W['embed.weight'], scale = Math.sqrt(D);
    for (let t = 0; t < L; t++) {
      const id = index.get(chars[t]) ?? UNK;
      for (let j = 0; j < D; j++) x[t * D + j] = E[id * D + j] * scale + pos[t * D + j];
    }
    for (let l = 0; l < layers; l++) {
      const p = `encoder.layers.${l}.`;
      let y = layerNorm(x, L, D, W[p + 'ln1.weight'], W[p + 'ln1.bias']);
      const q = linear(y, L, D, W[p + 'attention.query_proj.weight'], D);
      const k = linear(y, L, D, W[p + 'attention.key_proj.weight'], D);
      const v = linear(y, L, D, W[p + 'attention.value_proj.weight'], D);
      y = linear(attention(q, k, v, L, D, H), L, D, W[p + 'attention.out_proj.weight'], D);
      for (let i = 0; i < x.length; i++) x[i] += y[i];
      y = layerNorm(x, L, D, W[p + 'ln2.weight'], W[p + 'ln2.bias']);
      y = linear(y, L, D, W[p + 'linear1.weight'], F, W[p + 'linear1.bias']);
      for (let i = 0; i < y.length; i++) if (y[i] < 0) y[i] = 0;
      y = linear(y, L, F, W[p + 'linear2.weight'], D, W[p + 'linear2.bias']);
      for (let i = 0; i < x.length; i++) x[i] += y[i];
    }
    x = layerNorm(x, L, D, W['encoder.ln.weight'], W['encoder.ln.bias']);
    return linear(x, L, D, W['out.weight'], 1, W['out.bias']);
  }

  /** Cuts text into pieces the model can take: whole lines, long lines at a space */
  function pieces(text) {
    const out = [];
    for (const line of text.split(/(?<=\n)/)) {
      let rest = line;
      while (rest.length > MAX) {
        let cut = rest.lastIndexOf(' ', MAX);
        if (cut < MAX / 2) cut = MAX;
        out.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      out.push(rest);
    }
    return out;
  }

  function restorePiece(piece) {
    const chars = [...piece];
    if (!chars.some((c) => c in MARK)) return piece;
    const z = logits(chars);
    return chars.map((c, i) => (c in MARK && z[i] > 0 ? MARK[c] : c)).join('');
  }

  return {
    config: meta.config,
    /** Puts the letters back; text already partly marked is stripped first and redone */
    restore: (text) => pieces(strip(text)).map(restorePiece).join(''),
  };
}

/** Loads restorer.json and restorer.bin from a folder URL (browser) */
export async function loadRestorer(base = './') {
  const url = (f) => new URL(f, new URL(base, globalThis.location?.href ?? 'file:///')).href;
  const [meta, buffer] = await Promise.all([
    fetch(url('restorer.json')).then((r) => r.json()),
    fetch(url('restorer.bin')).then((r) => r.arrayBuffer()),
  ]);
  return createRestorer(meta, buffer);
}

"""The diacritics restorer: a small character-level transformer (MLX).

Input is text typed without Azerbaijani letters. For every e i o u s c g (and E I O U S C G) it
gives the chance that the letter should carry its mark: e→ə, i→ı, o→ö, u→ü, s→ş, c→ç, g→ğ,
E→Ə, I→İ, O→Ö, U→Ü, S→Ş, C→Ç, G→Ğ. Every other character passes through unchanged, so the output
always keeps the input's length and everything but those letters.
"""
import json
import math

import mlx.core as mx
import mlx.nn as nn

MARK = dict(zip("eiouscgEIOUSCG", "əıöüşçğƏİÖÜŞÇĞ"))
UNMARK = {v: k for k, v in MARK.items()}
PAD, UNK = 0, 1


def strip(text):
    return "".join(UNMARK.get(c, c) for c in text)


class Vocab:
    def __init__(self, chars):
        self.chars = list(chars)
        self.index = {c: i + 2 for i, c in enumerate(self.chars)}

    def __len__(self):
        return len(self.chars) + 2

    def encode(self, text):
        return [self.index.get(c, UNK) for c in text]

    def save(self, path):
        path.write_text(json.dumps(self.chars, ensure_ascii=False), encoding="utf-8")

    @classmethod
    def load(cls, path):
        return cls(json.loads(path.read_text(encoding="utf-8")))


def sinusoids(length, dims):
    pos = mx.arange(length, dtype=mx.float32)[:, None]
    i = mx.arange(dims // 2, dtype=mx.float32)[None, :]
    angle = pos / mx.power(10000.0, 2 * i / dims)
    return mx.concatenate([mx.sin(angle), mx.cos(angle)], axis=1)


class Restorer(nn.Module):
    def __init__(self, vocab_size, dims=256, layers=4, heads=4, max_len=512, dropout=0.1):
        super().__init__()
        self.config = dict(vocab_size=vocab_size, dims=dims, layers=layers, heads=heads, max_len=max_len, dropout=dropout)
        self.embed = nn.Embedding(vocab_size, dims)
        self._pos = sinusoids(max_len, dims)
        self.encoder = nn.TransformerEncoder(layers, dims, heads, mlp_dims=4 * dims, dropout=dropout)
        self.out = nn.Linear(dims, 1)
        self.scale = math.sqrt(dims)

    def __call__(self, ids):
        """ids (B, L) → logits (B, L): whether each letter takes its mark"""
        length = ids.shape[1]
        x = self.embed(ids) * self.scale + self._pos[:length]
        keep = ids != PAD
        mask = mx.where(keep[:, None, None, :], 0.0, -1e9).astype(x.dtype)
        return self.out(self.encoder(x, mask)).squeeze(-1)


def restore(model, vocab, texts, batch=64):
    """Put the letters back in each text (texts longer than the model's window go in pieces)"""
    limit = model.config["max_len"]
    pieces, owners = [], []
    for n, t in enumerate(texts):
        s = strip(t)
        for k in range(0, max(len(s), 1), limit):
            pieces.append(s[k:k + limit])
            owners.append(n)
    out = [""] * len(texts)
    order = sorted(range(len(pieces)), key=lambda i: len(pieces[i]))
    done = {}
    for b in range(0, len(order), batch):
        idx = order[b:b + batch]
        width = max(1, max(len(pieces[i]) for i in idx))
        ids = [vocab.encode(pieces[i]) + [PAD] * (width - len(pieces[i])) for i in idx]
        p = (mx.sigmoid(model(mx.array(ids))) > 0.5).tolist()
        for r, i in enumerate(idx):
            done[i] = "".join(MARK[c] if c in MARK and p[r][j] else c for j, c in enumerate(pieces[i]))
    for i, n in enumerate(owners):
        out[n] += done[i]
    return out

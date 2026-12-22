#!/usr/bin/env python3
"""Trains the diacritics restorer on data/restorer/train.txt (tools/restorer/prepare.py).

Each line is stripped of its marks; the loss is binary cross-entropy on the letters that could take
one. Checks the validation lines every --eval steps and keeps the best weights in
data/restorer/model/ (weights.safetensors, config.json, vocab.json). Needs MLX (Apple silicon).

    python3 tools/restorer/train.py [--steps 12000] [--batch 64] [--dims 256] [--layers 4] [--lr 1e-3] [--out data/restorer/model]
"""
import argparse
import array
import json
import random
import sys
import time
from collections import Counter
from pathlib import Path

import mlx.core as mx
import mlx.nn as nn
import mlx.optimizers as optim
from mlx.utils import tree_flatten

sys.path.insert(0, str(Path(__file__).resolve().parent))
from model import MARK, PAD, Restorer, Vocab, strip  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "restorer"
OUT = DATA / "model"
MARKED = set(MARK.values())


STRIP_TABLE = str.maketrans({v: k for k, v in MARK.items()})


class Encoder:
    """Lines → padded (ids, labels, weights) arrays, by lookup tables over code points"""

    def __init__(self, vocab):
        ids = [1] * 65536  # UNK
        ids[0] = PAD
        for c, i in vocab.index.items():
            if ord(c) < 65536:
                ids[ord(c)] = i
        self.ids = mx.array(ids, dtype=mx.int32)
        cand = [0.0] * 65536
        for c in MARK:
            cand[ord(c)] = 1.0
        self.cand = mx.array(cand)

    def codes(self, texts, width):
        buf = array.array("I")
        buf.frombytes("".join(s.ljust(width, "\0")[:width] for s in texts).encode("utf-32-le"))
        return mx.minimum(mx.array(buf, dtype=mx.uint32), 65535).astype(mx.int32).reshape(len(texts), width)

    def __call__(self, lines):
        width = max(len(l) for l in lines)
        target = self.codes(lines, width)
        stripped = self.codes([l.translate(STRIP_TABLE) for l in lines], width)
        return self.ids[stripped], (target != stripped).astype(mx.float32), self.cand[stripped]


def batches(lines, enc, size, rnd):
    while True:
        rnd.shuffle(lines)
        for b in range(0, len(lines) - size, size):
            yield enc(lines[b:b + size])


def loss_fn(model, ids, lab, wt):
    logits = model(ids)
    loss = nn.losses.binary_cross_entropy(logits, lab, with_logits=True, reduction="none")
    return (loss * wt).sum() / mx.maximum(wt.sum(), 1)


def evaluate(model, enc, lines):
    model.eval()
    right = total = sent_right = 0
    for b in range(0, len(lines), 64):
        ids, lab, wt = enc(lines[b:b + 64])
        p = mx.sigmoid(model(ids)) > 0.5
        ok = (p == (lab > 0.5)) | (wt == 0)
        right += (ok & (wt > 0)).sum().item()
        total += (wt > 0).sum().item()
        sent_right += ok.all(axis=1).sum().item()
    model.train()
    return right / max(total, 1), sent_right / max(len(lines), 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", type=int, default=12000)
    ap.add_argument("--batch", type=int, default=64)
    ap.add_argument("--dims", type=int, default=256)
    ap.add_argument("--layers", type=int, default=4)
    ap.add_argument("--heads", type=int, default=4)
    ap.add_argument("--lr", type=float, default=1e-3)
    ap.add_argument("--eval", type=int, default=1000)
    ap.add_argument("--limit", type=int, default=0, help="use only this many training lines (smoke test)")
    ap.add_argument("--out", default=str(OUT), help="where to write the model (default data/restorer/model)")
    args = ap.parse_args()

    lines = (DATA / "train.txt").read_text(encoding="utf-8").split("\n")
    lines = [l for l in lines if l]
    if args.limit:
        lines = lines[: args.limit]
    valid = [l for l in (DATA / "valid.txt").read_text(encoding="utf-8").split("\n") if l]
    counts = Counter()
    for l in lines[:200_000]:
        counts.update(strip(l))
    vocab = Vocab([c for c, n in counts.most_common() if n >= 5])
    print(f"{len(lines):,} lines, vocab {len(vocab)}", flush=True)

    enc = Encoder(vocab)
    mx.random.seed(1)
    model = Restorer(len(vocab), dims=args.dims, layers=args.layers, heads=args.heads)
    n_params = sum(v.size for _, v in tree_flatten(model.parameters()))
    print(f"{n_params / 1e6:.1f}M parameters", flush=True)
    warmup = min(500, args.steps // 10)
    schedule = optim.join_schedules([optim.linear_schedule(1e-6, args.lr, warmup), optim.cosine_decay(args.lr, args.steps - warmup, 1e-5)], [warmup])
    opt = optim.AdamW(learning_rate=schedule, weight_decay=0.01)
    step_fn = nn.value_and_grad(model, loss_fn)

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    vocab.save(out / "vocab.json")
    (out / "config.json").write_text(json.dumps(model.config), encoding="utf-8")
    best = -1.0
    rnd = random.Random(1)
    started, seen, running = time.time(), 0, None
    for step, (ids, lab, wt) in enumerate(batches(lines, enc, args.batch, rnd), 1):
        loss, grads = step_fn(model, ids, lab, wt)
        opt.update(model, grads)
        mx.eval(model.parameters(), opt.state, loss)
        seen += ids.size
        running = loss.item() if running is None else 0.98 * running + 0.02 * loss.item()
        if step % 100 == 0:
            print(f"step {step} loss {running:.4f} {seen / (time.time() - started):,.0f} chars/s", flush=True)
        if step % args.eval == 0 or step == args.steps:
            letters, sentences = evaluate(model, enc, valid)
            print(f"step {step} valid: letters {100 * letters:.2f}% sentences {100 * sentences:.1f}%", flush=True)
            if letters > best:
                best = letters
                model.save_weights(str(out / "weights.safetensors"))
        if step >= args.steps:
            break
    print(f"best valid letters {100 * best:.2f}%")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Training text for a LoRA adapter on the korpus, for mlx-lm (`{"text": ...}` lines).

From the release's train split only (the benchmark comes from the test split), Azerbaijani in
Latin script, `needs_review` false. Each document is cut at paragraph ends into consecutive pieces
of at most --chars characters, so the model reads running text. The mix is half literature, a
quarter parliament and a quarter laws, by pieces; literature repeats if it runs short. Whole
documents go to validation by a hash of their id (1 in 200).

    python3 tools/lora/prepare.py [--chars 2000] [--train 40000]

Writes data/lora/{train,valid}.jsonl.
"""
import argparse
import hashlib
import json
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "restorer"))
from prepare import REL, rows, usable  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "lora"
SHARE = {"literature": 0.5, "parliament": 0.25, "laws": 0.25}


def pieces(text, chars):
    buf = ""
    for para in (p.strip() for p in text.split("\n")):
        if not para:
            continue
        while len(para) > chars:  # a paragraph longer than a piece: cut it at a space
            cut = para.rfind(" ", 0, chars)
            cut = cut if cut > chars // 2 else chars
            if buf:
                yield buf
                buf = ""
            yield para[:cut]
            para = para[cut:].lstrip()
        if buf and len(buf) + 1 + len(para) > chars:
            yield buf
            buf = ""
        buf = f"{buf}\n{para}" if buf else para
    if buf:
        yield buf


def held_out(doc_id):
    h = hashlib.sha1(f"lora-valid:{doc_id}".encode()).digest()
    return int.from_bytes(h[:2], "big") % 200 == 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chars", type=int, default=2000)
    ap.add_argument("--train", type=int, default=40000)
    args = ap.parse_args()
    rnd = random.Random(1)
    train = {k: [] for k in SHARE}
    valid = []
    for part in SHARE:
        for r in rows(REL / part / "train.jsonl"):
            if usable(r):
                ps = [p for p in pieces(r["text"], args.chars) if len(p) >= 200]
                (valid if held_out(r["id"]) else train[part]).extend(ps)
    out = []
    for part, share in SHARE.items():
        want = int(args.train * share)
        xs = train[part]
        rnd.shuffle(xs)
        take = (xs * (want // max(len(xs), 1) + 1))[:want]
        print(f"{part:10} {len(xs):>8,} pieces available, {len(take):,} used")
        out.extend(take)
    rnd.shuffle(out)
    rnd.shuffle(valid)
    valid = valid[:400]
    OUT.mkdir(parents=True, exist_ok=True)
    for name, xs in (("train", out), ("valid", valid)):
        with open(OUT / f"{name}.jsonl", "w", encoding="utf-8") as f:
            for x in xs:
                f.write(json.dumps({"text": x}, ensure_ascii=False) + "\n")
        print(f"{name} {len(xs):,} pieces, {sum(len(x) for x in xs):,} chars")


if __name__ == "__main__":
    main()

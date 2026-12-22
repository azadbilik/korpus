#!/usr/bin/env python3
"""Training text for the diacritics restorer, from the release's train split.

Azerbaijani in today's Latin spelling only (`language` aze, `script` Latn, not Ergin's editions,
`needs_review` false): literature and parliament in full, laws sampled to about as many characters
as parliament so legal text does not swamp the rest, and literature repeated (--literature-repeat,
default 4) since it is the smallest part and the hardest. The laws' own test rows (1% by the same hash as
build/finish.mjs) are left out. Each document is cut into chunks of at most --chunk characters at
spaces; chunks with fewer than three letters that could take a mark are dropped.

Writes data/restorer/{train,valid}.txt, one chunk per line (the text as written: the trainer strips
it). Python 3.9+, no dependencies.

    python3 tools/restorer/prepare.py [--chunk 384] [--valid 2000] [--literature-repeat 4]
"""
import argparse
import hashlib
import json
import random
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REL = ROOT / "data" / "release"
OUT = ROOT / "data" / "restorer"
MARKED = re.compile(r"[əıöüşçğƏİÖÜŞÇĞ]")
CANDIDATE = re.compile(r"[eiouscgEIOUSCGəıöüşçğƏİÖÜŞÇĞ]")


def rows(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.strip():
                yield json.loads(line)


def usable(r):
    return (r.get("language") or "aze") == "aze" and (r.get("script") or "Latn") == "Latn" \
        and r.get("source") != "ergin" and r.get("needs_review") is False


def is_test(r, group, percent=1):
    """build/finish.mjs's rule: clean, 50 words or more, group hash in the lowest `percent`"""
    if r.get("needs_review") is not False or (r.get("words") or 0) < 50:
        return False
    h = hashlib.sha1(f"test:{group}".encode()).digest()
    return int.from_bytes(h[:2], "big") % 100 < percent


def chunks(text, size):
    for para in text.split("\n"):
        para = para.strip()
        while para:
            if len(para) <= size:
                piece, para = para, ""
            else:
                cut = para.rfind(" ", 0, size)
                cut = cut if cut > size // 2 else size
                piece, para = para[:cut], para[cut:].lstrip()
            if len(MARKED.findall(piece)) + len(CANDIDATE.findall(piece)) >= 6 and MARKED.search(piece):
                yield piece


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chunk", type=int, default=384)
    ap.add_argument("--valid", type=int, default=2000)
    ap.add_argument("--literature-repeat", type=int, default=4)
    args = ap.parse_args()
    rnd = random.Random(1)
    out = {"literature": [], "parliament": [], "laws": []}
    for part in ("literature", "parliament"):
        for r in rows(REL / part / "train.jsonl"):
            if usable(r):
                out[part].extend(chunks(r["text"], args.chunk))
    laws = REL / "laws" / "laws.jsonl"
    if laws.exists():
        for r in rows(laws):
            if usable(r) and not is_test(r, r["id"]):
                out["laws"].extend(chunks(r["text"], args.chunk))
    size = lambda xs: sum(len(x) for x in xs)
    budget = size(out["parliament"])
    rnd.shuffle(out["laws"])
    kept, n = [], 0
    for c in out["laws"]:
        if n >= budget:
            break
        kept.append(c)
        n += len(c)
    out["laws"] = kept
    every = [(k, c) for k, xs in out.items() for c in xs]
    rnd.shuffle(every)
    valid, train = every[: args.valid], every[args.valid:]
    train = [c for k, c in train for _ in range(args.literature_repeat if k == "literature" else 1)]
    rnd.shuffle(train)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "valid.txt").write_text("\n".join(c for _, c in valid) + "\n", encoding="utf-8")
    (OUT / "train.txt").write_text("\n".join(train) + "\n", encoding="utf-8")
    for k, xs in out.items():
        print(f"{k:10} {len(xs):>8,} chunks {size(xs):>12,} chars")
    print(f"train {len(train):,} chunks ({size(train):,} chars, literature x{args.literature_repeat}), valid {len(valid):,}")


if __name__ == "__main__":
    main()

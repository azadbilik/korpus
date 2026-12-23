#!/usr/bin/env python3
"""Training lines that hold a benchmark sentence, so that train.py can leave them out.

The benchmark is cut from the test split, but a sentence can also stand in a train document: a law
the parliament passed is in the laws part too, legal formulas repeat from act to act, and a poem
can sit in two editions. Looks for every diacritics benchmark sentence (both sets) in
data/restorer/{train,hard,literature}.txt and writes the lines that hold one to
data/restorer/benchmark-lines.txt. train.py drops those lines when the file is there.

    python3 tools/restorer/benchmark_lines.py
"""
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "restorer"
BENCH = ROOT / "data" / "release" / "benchmark"

items = {}
for name in ("diacritics", "diacritics_hard"):
    for l in open(BENCH / f"{name}.jsonl", encoding="utf-8"):
        if l.strip():
            it = json.loads(l)
            items.setdefault(it["target"], (name, it["part"]))
out, found = set(), Counter()
for name in ("train.txt", "hard.txt", "literature.txt"):
    path = DATA / name
    if not path.exists():
        continue
    text = path.read_text(encoding="utf-8")
    for target, where in items.items():
        at = text.find(target)
        if at >= 0:
            found[where] += 1 if name == "train.txt" else 0
        while at >= 0:
            start = text.rfind("\n", 0, at) + 1
            end = text.find("\n", at)
            out.add(text[start:end if end >= 0 else len(text)])
            at = text.find(target, end if end >= 0 else len(text))
(DATA / "benchmark-lines.txt").write_text("\n".join(sorted(out)) + "\n", encoding="utf-8")
print(f"{len(out):,} lines hold a benchmark sentence")
for (name, part), n in sorted(found.items()):
    print(f"  {name} {part}: {n} sentences in train.txt")

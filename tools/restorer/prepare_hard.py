#!/usr/bin/env python3
"""Hard cases for the restorer: training lines (data/restorer/train.txt) with a word whose right
spelling is not the commonest for its letters («seher» that is *şəhər* in a sentence where *səhər*
is commoner overall), the benchmark's own rule (20+ uses and 5%+ of the form's). A model trained on
plain text leans to the commoner spelling; oversampling these teaches it to read the sentence.
Spellings come from data/hybrid/spellings.json (tools/hybrid/spellings.mjs, train split only).
Writes data/restorer/hard.txt and hard-valid.txt (1,000 held-out lines, for scoring).

    python3 tools/restorer/prepare_hard.py
"""
import json
import random
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "restorer"
STRIP = str.maketrans("əıöüşçğ", "eiouscg")
WORD = re.compile(r"[^\W\d_]+")

spell = json.loads((ROOT / "data" / "hybrid" / "spellings.json").read_text(encoding="utf-8"))
minority = set()
for form, ranked in spell.items():
    total = sum(n for _, n in ranked)
    minority.update(w for w, n in ranked[1:] if n >= 20 and n / total >= 0.05)


def lower(s):
    return s.replace("I", "ı").replace("İ", "i").lower()


hard = []
with open(DATA / "train.txt", encoding="utf-8") as f:
    for line in f:
        if any(lower(w) in minority for w in WORD.findall(line)):
            hard.append(line.rstrip("\n"))
random.Random(1).shuffle(hard)
(DATA / "hard-valid.txt").write_text("\n".join(hard[:1000]) + "\n", encoding="utf-8")
(DATA / "hard.txt").write_text("\n".join(hard[1000:]) + "\n", encoding="utf-8")
print(f"{len(minority):,} minority spellings, {len(hard):,} hard lines")

#!/usr/bin/env python3
"""Literature on its own, for the restorer: the literature chunks of the train split (the same rows
and cutting as tools/restorer/prepare.py), so that `train.py --literature 0.2` can give them a fixed
share of each batch. Literature is the smallest part and the one the restorer gets wrong most.
The chunks that prepare.py held out in valid.txt go to literature-valid.txt, for scoring; the rest
to literature.txt. Writes both in data/restorer/ and leaves train.txt and valid.txt as they are.

    python3 tools/restorer/prepare_literature.py
"""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from prepare import OUT, REL, chunks, rows, usable  # noqa: E402

valid = {l for l in (OUT / "valid.txt").read_text(encoding="utf-8").split("\n") if l}
seen, lit, held = set(), [], []
for r in rows(REL / "literature" / "train.jsonl"):
    if usable(r):
        for c in chunks(r["text"], 384):
            if c not in seen:
                seen.add(c)
                (held if c in valid else lit).append(c)
random.Random(1).shuffle(lit)
(OUT / "literature.txt").write_text("\n".join(lit) + "\n", encoding="utf-8")
(OUT / "literature-valid.txt").write_text("\n".join(held) + "\n", encoding="utf-8")
print(f"literature {len(lit):,} chunks ({sum(map(len, lit)):,} chars), held out {len(held):,}")

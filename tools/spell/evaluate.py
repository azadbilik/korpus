#!/usr/bin/env python3
"""Rough checks of the dictionary on the held-out test split, with Hunspell's acceptance rule for a
plain word list (a lower-case entry also takes a capital first letter; a name only as written):
  accepted   share of the test split's words the dictionary accepts (the rest would be underlined)
  unmarked   of test words with an Azerbaijani letter, the share still accepted with the marks
             taken off («gözəl» → «gozel»): typing without the letters that would go unnoticed
    python3 tools/spell/evaluate.py
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from build import REL, OUT, WORD, lower, rows  # noqa: E402

STRIP = str.maketrans("əıöüşçğƏİÖÜŞÇĞ", "eiouscgEIOUSCG")
dic = (OUT / "az_AZ.dic").read_text(encoding="utf-8").split("\n")[1:]
low = {w for w in dic if w and not w[0].isupper()}
names = {w for w in dic if w and w[0].isupper()}


def ok1(w):
    l = lower(w)
    if l in low or w in names:
        return True
    if w[:1].isupper() and (w[1:].islower() or len(w) == 1) and l in low:
        return True
    if w.isupper() and (l in low or (l[:1].replace("i", "İ").replace("ı", "I").upper() + l[1:]) in names):
        return True
    return False


def ok(w):
    """Hunspell's default BREAK: a hyphenated word is right if it is, or all its parts are"""
    return ok1(w) or ("-" in w and all(ok1(p) for p in w.split("-") if p))


res = {}
for part in ["parliament", "laws", "literature"]:
    tot = acc = marked = mark_ok = 0
    missed = Counter()
    for r in rows(part, "test"):
        for w in WORD.findall(r["text"]):
            if len(w) < 2:
                continue
            tot += 1
            if ok(w):
                acc += 1
            else:
                missed[w] += 1
            if re.search("[əıöüşçğƏİÖÜŞÇĞ]", w):
                marked += 1
                mark_ok += ok(w.translate(STRIP))
    res[part] = {"words": tot, "accepted": round(100 * acc / tot, 1), "unmarked_accepted": round(100 * mark_ok / marked, 1),
                 "top_missed": [w for w, _ in missed.most_common(15)]}
print(json.dumps(res, ensure_ascii=False, indent=1))

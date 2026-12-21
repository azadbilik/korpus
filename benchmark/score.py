#!/usr/bin/env python3
"""Scores predictions for the Azad Bilik Korpus benchmark. Python 3.8+, no dependencies.

    python score.py cloze cloze.jsonl predictions.jsonl
    python score.py diacritics diacritics.jsonl predictions.jsonl

Predictions are JSON lines with the item's `id` and, for cloze, `answer` (the option's index,
0-3, or its text); for diacritics, `output` (the sentence with its letters put back).
A missing prediction counts as wrong.

cloze       accuracy; chance is 25%.
diacritics  word accuracy over the ambiguous words: those whose stripped form has more than one
            real spelling («seher»: səhər or şəhər), listed in each item's `ambiguous_words`.
            A word list gets the others right; these need the sentence. Also over every word
            with an Azerbaijani letter (ə ı ö ü ş ç ğ), over all words, and whole sentences.
"""
import json
import re
import sys
from collections import defaultdict

AZ = set("əıöüşçğƏİÖÜŞÇĞ")


def read(path):
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def words(s):
    return re.findall(r"\S+", s)


def score_cloze(items, preds):
    by = defaultdict(lambda: [0, 0])
    for it in items:
        p = preds.get(it["id"], {}).get("answer")
        if isinstance(p, str) and not p.isdigit():
            p = it["options"].index(p) if p in it["options"] else None
        ok = p is not None and int(p) == it["answer"]
        for k in ("all", it["part"]):
            by[k][0] += ok
            by[k][1] += 1
    return {k: {"accuracy": round(100 * c / n, 1), "items": n} for k, (c, n) in by.items()}


def score_diacritics(items, preds):
    by = defaultdict(lambda: defaultdict(int))
    for it in items:
        out = preds.get(it["id"], {}).get("output") or ""
        tw, ow = words(it["target"]), words(out)
        iw = words(it["input"])
        for k in ("all", it["part"]):
            s = by[k]
            s["sentences"] += 1
            s["sentences_right"] += out.strip() == it["target"].strip()
            amb = set(it.get("ambiguous_words", []))
            for i, t in enumerate(tw):
                o = ow[i] if i < len(ow) else None
                if i in amb:
                    s["ambiguous"] += 1
                    s["ambiguous_right"] += o == t
                s["words"] += 1
                s["words_right"] += o == t
                if AZ & set(t) or (i < len(iw) and iw[i] != t):
                    s["marked"] += 1
                    s["marked_right"] += o == t
    pct = lambda a, b: round(100 * a / b, 1) if b else None
    return {
        k: {
            "ambiguous_word_accuracy": pct(s["ambiguous_right"], s["ambiguous"]),
            "ambiguous_words": s["ambiguous"],
            "marked_word_accuracy": pct(s["marked_right"], s["marked"]),
            "word_accuracy": pct(s["words_right"], s["words"]),
            "sentence_accuracy": pct(s["sentences_right"], s["sentences"]),
            "items": s["sentences"],
        }
        for k, s in by.items()
    }


def main(argv):
    if len(argv) != 4 or argv[1] not in ("cloze", "diacritics"):
        sys.exit(__doc__)
    items = read(argv[2])
    preds = {p["id"]: p for p in read(argv[3])}
    result = (score_cloze if argv[1] == "cloze" else score_diacritics)(items, preds)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main(sys.argv)

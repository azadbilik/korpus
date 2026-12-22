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
            The `constrained_` scores first hold the output to the task: each output word is
            matched to an input word (difflib, on the words with the letters stripped) and kept
            only if stripping it gives back that input word; anything else falls back to the
            input word as typed. That measures which spelling a model picks, not whether it
            changed other letters, dropped words or wandered into Cyrillic.
"""
import difflib
import json
import re
import sys
from collections import defaultdict

AZ = set("əıöüşçğƏİÖÜŞÇĞ")
STRIP = str.maketrans("əıöüşçğƏİÖÜŞÇĞ", "eiouscgEIOUSCG")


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


def constrain(inp, out):
    """The output held to the task: per input word, the output's word if it strips back to it"""
    iw, ow = words(inp), words(out)
    sm = difflib.SequenceMatcher(None, iw, [w.translate(STRIP) for w in ow], autojunk=False)
    res = list(iw)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            res[i1:i2] = ow[j1:j2]
        elif tag == "replace" and i2 - i1 == j2 - j1:
            for k in range(i2 - i1):
                if ow[j1 + k].translate(STRIP) == iw[i1 + k]:
                    res[i1 + k] = ow[j1 + k]
    return " ".join(res)


def score_diacritics(items, preds):
    by = defaultdict(lambda: defaultdict(int))
    for it in items:
        out = preds.get(it["id"], {}).get("output") or ""
        tw, ow = words(it["target"]), words(out)
        iw = words(it["input"])
        cw = words(constrain(it["input"], out))
        for k in ("all", it["part"]):
            s = by[k]
            s["sentences"] += 1
            s["sentences_right"] += out.strip() == it["target"].strip()
            s["c_sentences_right"] += cw == tw
            amb = set(it.get("ambiguous_words", []))
            for i, t in enumerate(tw):
                o = ow[i] if i < len(ow) else None
                if i in amb:
                    s["ambiguous"] += 1
                    s["ambiguous_right"] += o == t
                    s["c_ambiguous_right"] += (cw[i] if i < len(cw) else None) == t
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
            "constrained_ambiguous_word_accuracy": pct(s["c_ambiguous_right"], s["ambiguous"]),
            "constrained_sentence_accuracy": pct(s["c_sentences_right"], s["sentences"]),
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

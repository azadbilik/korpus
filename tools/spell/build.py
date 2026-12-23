#!/usr/bin/env python3
"""An Azerbaijani spell-checking dictionary for Hunspell (LibreOffice, Firefox, Thunderbird, most
Linux apps, macOS), built from the corpus's train split. Python 3.8+, no dependencies.

Azerbaijani adds suffix after suffix, so the dictionary is the word forms that occur, not stems
with rules: a form is in if today's text uses it (parliament, laws, sentences: 2+ times in 2+
documents) or the literature does (3+ times in 2+ works by authors born in 1880 or later, so the
older spellings of Sabir's and Mirzə Cəlil's day, «kibi» and «içün», stay out). Forms with «w»,
which Azerbaijani does not use, stay out too. Persian, Arabic-script and transcribed texts are skipped, and so are scan-typed
rows still to be proofread, except in the literature, where a misreading rarely repeats 3 times.
Text typed without the letters gets into any corpus («ve», «ucun»): a form used less than 1/50 as
often as the commonest spelling of the same letters is taken for such a slip and left out. A form written with a capital 90% of the time or more is a name and goes in
capitalised. The .aff tells Hunspell what to suggest: the marked letter for an unmarked one
(gozel → gözəl), the usual slips of Azerbaijani typing, and the letters next to each other on the
keyboard.

    python3 tools/spell/build.py            # → data/spell/az_AZ.{dic,aff} and stats.json
"""
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REL = ROOT / "data" / "release"
OUT = ROOT / "data" / "spell"
WORD = re.compile(r"[A-Za-zƏəÇçĞğİıÖöŞşÜüQqXx]+(?:-[A-Za-zƏəÇçĞğİıÖöŞşÜüQqXx]+)*")
MODERN_MIN, LIT_MIN, NAME_SHARE, SLIP_RATIO = 2, 3, 0.9, 50
STRIP = str.maketrans("əıöüşçğ", "eiouscg")
# Real words that the slip rule would drop, as their marked spelling is far commoner: «de» (say!)
KEEP = {"de"}
# Older spellings that today's texts still quote now and then
OLD = {"kibi", "içün", "degil", "degiləm", "şu", "şunu", "şunlar"}
TRANSCRIBED = {"ergin"}


def lower(w):
    return w.replace("I", "ı").replace("İ", "i").lower()


def rows(part, split="train"):
    with open(REL / part / f"{split}.jsonl", encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            if r.get("script", "Latn") != "Latn" or r.get("source") in TRANSCRIBED:
                continue
            if r.get("needs_review") and part != "literature":
                continue
            if part == "literature" and BORN.get(r.get("author"), 0) < 1880:
                continue
            if r.get("language", "aze") != "aze":
                continue
            yield r


BORN = {}
with open(REL / "literature" / "authors.jsonl", encoding="utf-8") as f:
    for line in f:
        a = json.loads(line)
        BORN[a["slug"]] = a.get("born_year") or 0


def count(parts):
    low, cap, docs = Counter(), Counter(), Counter()
    for part in parts:
        for r in rows(part):
            seen = set()
            for line in r["text"].split("\n"):
                toks = WORD.findall(line)
                for i, w in enumerate(toks):
                    l = lower(w)
                    if len(l) < 2 and l not in ("o", "ə", "i", "a", "u", "e"):
                        continue
                    low[l] += 1
                    if l not in seen:
                        seen.add(l)
                        docs[l] += 1
                    # A capital after a sentence end says nothing about names; the line's first word is skipped
                    if i and w[0].isupper() and not w.isupper():
                        cap[l] += 1
    return low, cap, docs


def main():
    modern, mcap, mdocs = count(["parliament", "laws", "sentences"])
    lit, lcap, ldocs = count(["literature"])
    # Below the bar a form does not count for its part at all
    for c, d, n in ((modern, mdocs, MODERN_MIN), (lit, ldocs, LIT_MIN)):
        for w in [w for w in c if c[w] < n or d[w] < 2 or "w" in w or w in OLD]:
            del c[w]
    total = Counter()
    for w in set(modern) | set(lit):
        total[w] = modern.get(w, 0) + lit.get(w, 0)
    top = Counter()
    for w, n in total.items():
        k = w.translate(STRIP)
        top[k] = max(top[k], n)
    words = {}
    for w in set(modern) | set(lit):
        if total[w] * SLIP_RATIO < top[w.translate(STRIP)] and w not in KEEP:
            continue
        m, l = modern.get(w, 0), lit.get(w, 0)
        if m < MODERN_MIN and l < LIT_MIN:
            continue
        n = m + l
        if n < 3:
            continue
        share = (mcap.get(w, 0) + lcap.get(w, 0)) / n
        form = w if share < NAME_SHARE else w[0].replace("i", "İ").replace("ı", "I").upper() + w[1:]
        words[form] = n
    OUT.mkdir(parents=True, exist_ok=True)
    ordered = sorted(words, key=lambda w: (-words[w], w))
    (OUT / "az_AZ.dic").write_text(f"{len(ordered)}\n" + "\n".join(ordered) + "\n", encoding="utf-8")
    (OUT / "az_AZ.aff").write_text(AFF, encoding="utf-8")
    (OUT / "wordlist.tsv").write_text("".join(f"{w}\t{words[w]}\n" for w in ordered), encoding="utf-8")
    stats = {"words": len(ordered), "names": sum(w[0].isupper() for w in ordered),
             "modern_tokens": sum(modern.values()), "literature_tokens": sum(lit.values())}
    (OUT / "stats.json").write_text(json.dumps(stats, indent=2), encoding="utf-8")
    print(stats)


AFF = """# Azerbaijani (az_AZ) for Hunspell, from the Azad Bilik Korpus (CC0). Built by tools/spell/build.py
SET UTF-8
LANG az_AZ
WORDCHARS -
TRY aeiınrldmksutbyqəüşzogcvçhxpföğjİAEMBSQKTRNHDVZXYGOFLPCÇŞÜÖƏĞJI
KEY qüertyuiopöğ|asdfghjklıə|zxcvbnmçş

# Marked and unmarked letters: «gozel» finds «gözəl», «sehər» finds «şəhər»
MAP 7
MAP eə
MAP iı
MAP oö
MAP uü
MAP sş
MAP cç
MAP gğ

# Common slips: Turkish and Russian habits, and typing without the Azerbaijani letters
REP 14
REP sh ş
REP ch ç
REP gh ğ
REP a ə
REP ə a
REP k q
REP q k
REP h x
REP x h
REP ı i
REP i ı
REP ö o
REP ü u
REP ğ g
"""

if __name__ == "__main__":
    main()

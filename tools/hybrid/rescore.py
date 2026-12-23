#!/usr/bin/env python3
"""Restorer + language model: the restorer puts the letters back, and a language model then
chooses between the real spellings of each ambiguous word (data/hybrid/spellings.json, from
tools/hybrid/spellings.mjs) by the likelihood of the whole sentence.

Words go left to right; each takes the spelling whose sentence scores highest, with the words
before it already decided and the ones after it as the restorer left them. The restorer's own
spelling is kept unless another one wins by more than --margin nats, so --margin trades how much
the model may overrule the restorer. Predictions for several margins are written in one run.

    python3 tools/hybrid/rescore.py --model mlx-community/gemma-3-12b-pt-4bit --adapter data/lora/gemma-3-12b
"""
import argparse
import json
import re
import sys
import time
from pathlib import Path

import mlx.core as mx
from mlx_lm import load

ROOT = Path(__file__).resolve().parents[2]
BENCH = ROOT / "data" / "release" / "benchmark"
sys.path.insert(0, str(ROOT / "benchmark"))
sys.path.insert(0, str(ROOT / "benchmark" / ".."))
from importlib.util import spec_from_file_location, module_from_spec  # noqa: E402

spec = spec_from_file_location("likelihood", ROOT / "benchmark" / "cloze-likelihood.py")
likelihood = module_from_spec(spec)
spec.loader.exec_module(likelihood)

STRIP = str.maketrans("əıöüşçğƏİÖÜŞÇĞ", "eiouscgEIOUSCG")
WORD = re.compile(r"[^\W\d_]+")


def lower(s):
    return s.replace("I", "ı").replace("İ", "i").lower()


def cased(spelling, like):
    """The spelling with the capitals of the word it replaces"""
    out = []
    for c, w in zip(spelling, like):
        if w.isupper():
            out.append("I" if c == "ı" else "İ" if c == "i" else c.upper())
        else:
            out.append(c)
    return "".join(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--adapter")
    ap.add_argument("--restorer", default="azadbilik-restorer", help="run folder with the restorer's predictions")
    ap.add_argument("--sets", default="diacritics,diacritics_hard")
    ap.add_argument("--margins", default="0,1,2,4")
    ap.add_argument("--name", default="azadbilik-restorer-gemma-3-12b-lora")
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()

    spellings = json.loads((ROOT / "data" / "hybrid" / "spellings.json").read_text(encoding="utf-8"))
    mx.set_cache_limit(1 << 30)
    model, tokenizer = load(args.model, adapter_path=args.adapter)
    margins = [float(m) for m in args.margins.split(",")]

    for s in args.sets.split(","):
        restored = {}
        for line in open(BENCH / "runs" / args.restorer / f"{s}.predictions.jsonl", encoding="utf-8"):
            p = json.loads(line)
            restored[p["id"]] = p["output"]
        items = [json.loads(l) for l in open(BENCH / f"{s}.jsonl", encoding="utf-8") if l.strip()]
        if args.limit:
            items = items[: args.limit]
        outs = {m: [] for m in margins}
        started, calls = time.time(), 0
        cache = {}
        for n, it in enumerate(items, 1):
            cache.clear()
            base = restored[it["id"]]
            tokens = re.split(r"(\s+)", base)
            current = {m: list(tokens) for m in margins}
            for i, tok in enumerate(tokens):
                mt = WORD.search(tok)
                if not mt:
                    continue
                word = mt.group(0)
                cands = spellings.get(lower(word).translate(STRIP))
                if not cands:
                    continue
                forms = [cased(c, word) for c, _ in cands if len(c) == len(word)]
                if word not in forms:
                    forms.append(word)
                if len(forms) < 2:
                    continue
                for m in margins:
                    toks = current[m]
                    texts = []
                    for f in forms:
                        t = list(toks)
                        t[i] = tok[: mt.start()] + f + tok[mt.end():]
                        texts.append("".join(t))
                    key = tuple(texts)
                    if key not in cache:
                        cache[key] = likelihood.sentence_logprobs(model, tokenizer, texts)[0]
                        calls += 1
                    total = cache[key]
                    keep = forms.index(word)
                    best = max(range(len(forms)), key=total.__getitem__)
                    if best != keep and total[best] - total[keep] > m:
                        toks[i] = tok[: mt.start()] + forms[best] + tok[mt.end():]
            for m in margins:
                outs[m].append({"id": it["id"], "output": "".join(current[m])})
            if n % 25 == 0:
                print(f"{s} {n}/{len(items)} {calls / (time.time() - started):.1f} passes/s", flush=True)
        for m in margins:
            out = BENCH / "runs" / f"{args.name}-m{m:g}"
            out.mkdir(parents=True, exist_ok=True)
            (out / f"{s}.predictions.jsonl").write_text(
                "".join(json.dumps(p, ensure_ascii=False) + "\n" for p in outs[m]), encoding="utf-8")
        print(f"{s} done in {time.time() - started:.0f}s", flush=True)


if __name__ == "__main__":
    sys.exit(main())

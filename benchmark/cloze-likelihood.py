#!/usr/bin/env python3
"""Fill-in-the-word by likelihood: no prompt, no answer to parse.

Each option is put into the blank, and the model scores the whole sentence; the option whose
sentence the model finds most likely wins. This measures what an open model knows about
Azerbaijani without its chat skills in the way. Two choices are scored: the total log-probability
of the sentence (`sum`, the predictions file) and the mean per token (`mean`, in the scores).

Needs mlx-lm (Apple silicon). Writes data/release/benchmark/runs/<model>-likelihood/<set>.predictions.jsonl
and .scores.json, in the same form as the other runs, for score.py.

    python3 benchmark/cloze-likelihood.py --model mlx-community/gemma-3-12b-pt-4bit [--sets cloze,cloze_hard] [--limit 20]
"""
import argparse
import json
import re
import sys
import time
from pathlib import Path

import mlx.core as mx
from mlx_lm import load

ROOT = Path(__file__).resolve().parents[1]
BENCH = ROOT / "data" / "release" / "benchmark"


def sentence_logprobs(model, tokenizer, texts):
    """Total and mean log-probability of each text (the first token is given, not scored)"""
    bos = [tokenizer.bos_token_id] if tokenizer.bos_token_id is not None else []
    seqs = [bos + tokenizer.encode(t, add_special_tokens=False) for t in texts]
    width = max(len(s) for s in seqs)
    ids = mx.array([s + [0] * (width - len(s)) for s in seqs])
    logits = model(ids[:, :-1]).astype(mx.float32)
    logp = logits - mx.logsumexp(logits, axis=-1, keepdims=True)
    target = ids[:, 1:]
    picked = mx.take_along_axis(logp, target[..., None], axis=-1).squeeze(-1)
    mask = mx.array([[1.0 if j + 1 < len(s) else 0.0 for j in range(width - 1)] for s in seqs])
    total = (picked * mask).sum(axis=1)
    count = mask.sum(axis=1)
    mx.eval(total, count)
    return total.tolist(), (total / count).tolist()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--sets", default="cloze,cloze_hard")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--adapter", help="a LoRA adapter folder (mlx-lm), e.g. data/lora/gemma-3-12b")
    ap.add_argument("--name", help="run folder name, default <model>-likelihood")
    ap.add_argument("--batch", type=int, default=1, help="items per forward pass")
    args = ap.parse_args()

    mx.set_cache_limit(1 << 30)  # freed buffers are otherwise kept, and a 262k vocabulary fills memory over a run
    model, tokenizer = load(args.model, adapter_path=args.adapter)
    name = args.name or re.sub(r"[/:]", "-", args.model.split("/")[-1]) + "-likelihood"
    out = BENCH / "runs" / name
    out.mkdir(parents=True, exist_ok=True)
    for s in args.sets.split(","):
        items = [json.loads(l) for l in open(BENCH / f"{s}.jsonl", encoding="utf-8") if l.strip()]
        if args.limit:
            items = items[: args.limit]
        preds, right_sum, right_mean, by_part = [], 0, 0, {}
        started = time.time()
        scored = []
        for b in range(0, len(items), args.batch):
            group = items[b:b + args.batch]
            texts = [it["sentence"].replace("___", o, 1) for it in group for o in it["options"]]
            total, mean = sentence_logprobs(model, tokenizer, texts)
            k = 0
            for it in group:
                n_opt = len(it["options"])
                scored.append((it, total[k:k + n_opt], mean[k:k + n_opt]))
                k += n_opt
            if len(scored) % 100 < args.batch:
                print(f"{s} {len(scored)}/{len(items)} {len(scored) / (time.time() - started):.1f}/s", flush=True)
        for it, total, mean in scored:
            a = max(range(len(total)), key=total.__getitem__)
            b = max(range(len(mean)), key=mean.__getitem__)
            preds.append({"id": it["id"], "answer": a, "logprobs": [round(x, 3) for x in total]})
            right_sum += a == it["answer"]
            right_mean += b == it["answer"]
            p = by_part.setdefault(it.get("part", "all"), [0, 0])
            p[0] += a == it["answer"]
            p[1] += 1
        (out / f"{s}.predictions.jsonl").write_text("".join(json.dumps(p, ensure_ascii=False) + "\n" for p in preds), encoding="utf-8")
        scores = {
            "model": args.model, "adapter": args.adapter, "method": "sentence log-probability, mlx-lm", "items": len(items),
            "accuracy_sum": round(100 * right_sum / len(items), 1),
            "accuracy_mean": round(100 * right_mean / len(items), 1),
            "by_part_sum": {k: round(100 * v[0] / v[1], 1) for k, v in by_part.items()},
        }
        (out / f"{s}.scores.json").write_text(json.dumps(scores, indent=2), encoding="utf-8")
        print(f"{args.model} {s}: {scores['accuracy_sum']}% (sum), {scores['accuracy_mean']}% (mean)", flush=True)


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Puts the Azerbaijani letters back with the trained restorer (data/restorer/model/).

    echo "Seher seherinde bir seher" | python3 tools/restorer/restore.py
    python3 tools/restorer/restore.py --bench data/release/benchmark/diacritics.jsonl > predictions.jsonl

With --bench it reads a benchmark file and writes predictions for benchmark/score.py.
"""
import argparse
import json
import sys
from pathlib import Path

import mlx.core as mx

sys.path.insert(0, str(Path(__file__).resolve().parent))
from model import Restorer, Vocab, restore  # noqa: E402

MODEL = Path(__file__).resolve().parents[2] / "data" / "restorer" / "model"


def load(path=MODEL):
    config = json.loads((path / "config.json").read_text(encoding="utf-8"))
    model = Restorer(**config)
    model.load_weights(str(path / "weights.safetensors"))
    model.eval()
    mx.eval(model.parameters())
    return model, Vocab.load(path / "vocab.json")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bench")
    ap.add_argument("--model", default=str(MODEL))
    args = ap.parse_args()
    model, vocab = load(Path(args.model))
    if args.bench:
        items = [json.loads(l) for l in open(args.bench, encoding="utf-8") if l.strip()]
        for it, out in zip(items, restore(model, vocab, [it["input"] for it in items])):
            print(json.dumps({"id": it["id"], "output": out}, ensure_ascii=False))
    else:
        lines = sys.stdin.read().split("\n")
        print("\n".join(restore(model, vocab, lines)))


if __name__ == "__main__":
    main()

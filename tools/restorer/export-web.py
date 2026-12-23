#!/usr/bin/env python3
"""Exports a trained restorer for the browser: tools/restorer/web/restorer.js runs it in plain
JavaScript, no libraries. Writes <out>/restorer.bin (every tensor as float16, back to back) and
<out>/restorer.json (config, vocabulary, and each tensor's name, shape and offset).

    python3 tools/restorer/export-web.py [--model data/restorer/model] [--out data/restorer/web]
"""
import argparse
import json
from pathlib import Path

import mlx.core as mx

ROOT = Path(__file__).resolve().parents[2]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default=str(ROOT / "data" / "restorer" / "model"))
    ap.add_argument("--out", default=str(ROOT / "data" / "restorer" / "web"))
    args = ap.parse_args()
    src, out = Path(args.model), Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    weights = mx.load(str(src / "weights.safetensors"))
    tensors, offset, chunks = [], 0, []
    for name in sorted(weights):
        a = weights[name].astype(mx.float16)
        mx.eval(a)
        b = bytes(memoryview(a))
        tensors.append({"name": name, "shape": list(a.shape), "offset": offset})
        chunks.append(b)
        offset += len(b)
    (out / "restorer.bin").write_bytes(b"".join(chunks))
    meta = {
        "config": json.loads((src / "config.json").read_text()),
        "vocab": json.loads((src / "vocab.json").read_text(encoding="utf-8")),
        "dtype": "float16",
        "tensors": tensors,
    }
    (out / "restorer.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    print(f"{offset / 1e6:.1f} MB, {len(tensors)} tensors")


if __name__ == "__main__":
    main()

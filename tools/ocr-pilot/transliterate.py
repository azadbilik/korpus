"""OCR pilot, step two: Arabic-script Azerbaijani (from read.py) into today's Latin alphabet, by a
local text model (mlx-lm), paragraph by paragraph. Then a rough quality reading with no ground
truth: the share of output words that occur in the corpus's train split (data/ocr-pilot/vocab.txt,
built on first run). Real words can still be wrong ones, so this is a ceiling, not an accuracy.

    python transliterate.py <model> <images dir> <tag>     # <page>.<tag>.txt → <page>.<tag>.latn.txt
"""
import glob
import json
import os
import re
import sys
from pathlib import Path

from mlx_lm import generate, load
from mlx_lm.sample_utils import make_sampler

ROOT = Path(__file__).resolve().parents[2]
VOCAB = ROOT / "data" / "ocr-pilot" / "vocab.txt"
WORD = re.compile(r"[^\W\d_]+")

PROMPT = (
    "Below is a paragraph of Azerbaijani from a 1926 magazine, in the Arabic script as an OCR "
    "program read it (it may have misread letters). Write it in today's Azerbaijani Latin alphabet "
    "(ə ı ö ü ş ç ğ q x), word for word: keep every word and its order, do not translate, explain or "
    "summarise. Where the OCR plainly misread a letter, write the word that was printed. Output only "
    "the Latin text.\n\n{text}"
)


def lower(s):
    return s.replace("I", "ı").replace("İ", "i").lower()


def vocab():
    if VOCAB.exists():
        return set(VOCAB.read_text(encoding="utf-8").split())
    words = set()
    for part in ("literature", "parliament", "laws"):
        with open(ROOT / "data" / "release" / part / "train.jsonl", encoding="utf-8") as f:
            for line in f:
                r = json.loads(line)
                if r.get("script", "Latn") != "Latn":
                    continue
                words.update(lower(w) for w in WORD.findall(r["text"]))
    VOCAB.write_text("\n".join(sorted(words)), encoding="utf-8")
    return words


def main():
    model_id, folder, tag = sys.argv[1:4]
    model, tok = load(model_id)
    known = vocab()
    sampler = make_sampler(temp=0.0)
    total = hits = 0
    for path in sorted(glob.glob(os.path.join(folder, f"*.{tag}.txt"))):
        out = []
        for para in [p.strip() for p in Path(path).read_text(encoding="utf-8").split("\n") if p.strip()]:
            msgs = [{"role": "user", "content": PROMPT.format(text=para)}]
            prompt = tok.apply_chat_template(msgs, add_generation_prompt=True, tokenize=False)
            out.append(generate(model, tok, prompt=prompt, max_tokens=2 * len(para) + 50, sampler=sampler).strip())
        text = "\n".join(out)
        Path(path[:-4] + ".latn.txt").write_text(text + "\n", encoding="utf-8")
        ws = [lower(w) for w in WORD.findall(text)]
        h = sum(w in known for w in ws)
        total, hits = total + len(ws), hits + h
        print(f"{os.path.basename(path)}: {len(ws)} words, {100 * h / max(1, len(ws)):.1f}% in the corpus", flush=True)
    print(f"{tag}: {total} words, {100 * hits / max(1, total):.1f}% in the corpus")


if __name__ == "__main__":
    main()

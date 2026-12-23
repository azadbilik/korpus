# OCR pilot: Arabic-script periodicals

A test of reading pre-1956 Azerbaijani periodicals into the corpus, on six pages of «Şərq qadını» 1926 No. 1 from ULB Halle (Public Domain Mark; IIIF images, 1800 px wide). Pages and outputs are in `data/ocr-pilot/` (git-ignored).

| Way | Result |
|---|---|
| Qwen3-VL-30B-A3B (local, mlx-vlm), image → Latin | Fails: loops on one word |
| Qwen3-VL-30B-A3B, image → Arabic script (`read.py`) | Readable, ~35 s a page; misreads letters, some words lost |
| then Qwen3-30B-A3B (local, mlx-lm), Arabic → Latin (`transliterate.py`) | Poor: guesses words, falls into loops |
| Claude (a Claude Code subagent), image → Latin, from 2× crops | Clean: ~460 words with 3 marked doubts, its own estimate 3–5 errors in 100; ~2 minutes a page. Checked by eye on the first paragraphs |

So, for now, only a frontier model reads these pages well enough to proofread rather than retype. Old forms (ediyordum, bən, içün, kibi) were kept as printed; the corpus needs one rule for that before any volume goes in.

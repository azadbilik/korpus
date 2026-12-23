"""OCR pilot: reads scanned pages of an Arabic-script Azerbaijani periodical with a local vision
model (mlx-vlm), twice per page: as printed (Arabic script) and straight into today's Latin
Azerbaijani. Writes <dir>/<page>.arab.txt and <page>.latn.txt next to each <page>.jpg.

    python read.py <model> <images dir>
"""
import glob
import os
import sys
import time

from PIL import Image
from mlx_vlm import generate, load
from mlx_vlm.prompt_utils import apply_chat_template
from mlx_vlm.utils import load_config

PROMPTS = {
    "arab": "This is a page of an Azerbaijani magazine from 1926, printed in the Arabic script. "
            "Transcribe all of its text exactly as printed, in the Arabic script, column by column "
            "(the right column first), keeping each paragraph on its own line. Leave out the page header. "
            "Output only the text.",
    "latn": "This is a page of an Azerbaijani magazine from 1926, printed in the Arabic script. "
            "Read all of its text and write it in today's Azerbaijani Latin alphabet (ə, ı, ö, ü, ş, ç, ğ, q, x), "
            "column by column (the right column first), one paragraph per line, word for word: "
            "do not translate, summarise or modernise words, only change the script. Leave out the page header. "
            "Output only the text.",
}

model_id, folder, tag = sys.argv[1:4]
kinds = sys.argv[4:] or ["arab"]
model, processor = load(model_id)
config = load_config(model_id)
for path in sorted(glob.glob(os.path.join(folder, "*.jpg"))):
    if path.endswith(".page.jpg"):
        continue
    im = Image.open(path).convert("RGB")
    im = im.resize((round(im.width * 1800 / im.height), 1800), Image.Resampling.LANCZOS)
    tmp = path[:-4] + ".page.jpg"
    im.save(tmp, quality=92)
    for kind in kinds:
        text = PROMPTS[kind]
        out = f"{path[:-4]}.{tag}.txt"
        if os.path.exists(out):
            continue
        prompt = apply_chat_template(processor, config, text, num_images=1)
        t = time.time()
        r = generate(model, processor, prompt, [tmp], max_tokens=3000, temperature=0.0, repetition_penalty=1.05, verbose=False)
        open(out, "w", encoding="utf-8").write(r.text.strip() + "\n")
        print(f"{os.path.basename(path)} {kind}: {len(r.text.split())} words, {time.time() - t:.0f}s", flush=True)
    os.remove(tmp)

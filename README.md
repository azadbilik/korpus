# Azad Bilik · Korpus

An open corpus of Azerbaijani text for language work: training and testing language models, spell-checkers, script converters and search. This repository holds the collectors, the permissions register and the build. The data itself is published on Hugging Face, not here: [azadbilik/korpus](https://huggingface.co/datasets/azadbilik/korpus) (CC0).

**Releases:** 2026-12-21, the first: 37,455 documents, 25.5M words (literature and parliament). Same day, second: train and test splits (268 held-out documents), 82 duplicates dropped, text normalised; 37,373 documents. 2026-12-22, third: literature test split 5% and a hard benchmark set. Same day, fourth: laws from e-qanun.az (57,522 acts, 68.4M words); 94,895 documents, 93.9M words. Fifth: everyday sentences from Tatoeba and Common Voice; 201,466 rows, 94.6M words. 2026-12-25, sixth: 24 authors newly found to be in the public domain (529 works) and kitabxana's additions since 2026-12-23; 204,145 documents, 95.1M words. Same day, seventh: the poets known only from Salman Mümtaz's «El şairləri» (404 works, `permissions/anthology-poets.md`); 204,670 documents, 95.3M words.

## Sources

| Part | Source | Rights | State |
|---|---|---|---|
| Literature | [kitabxana.az](https://kitabxana.az), through `pnpm parse export-dataset` in [azadbilik/kitabxana](https://github.com/azadbilik/kitabxana) | Public domain (life + 70) | Released: 33,967 works, 9.6M words |
| Permitted works | Living authors and their families, kitabxana.az texts | The open licence each granted, from [`permissions/register.csv`](permissions/register.csv) | Register empty: needs entries |
| Laws | [e-qanun.az](https://e-qanun.az), the Ministry of Justice's database of legal acts (`collectors/eqanun.mjs`) | Official acts, not protected by copyright | 57,530 acts with text, 68.4M words (built by `build/laws.mjs`; pardons and award decrees left out). Full texts load only from an Azerbaijani connection |
| Parliament | [meclis.gov.az](https://meclis.gov.az): laws, resolutions, session transcripts (2005 on), current bills with each reading (`collectors/meclis.mjs`) | Official documents | Released: 6,365 documents, 16.2M words |
| News and articles | Outlets that granted an open licence, from the register | As granted | Not started |
| Donated text | People's own writing, given under CC0 through [azadbilik.org/bagisla](https://azadbilik.org/bagisla/), once an editor accepts it in kitabxana's admin (`collectors/donations.mjs`) | CC0, with consent | Collecting |
| Everyday sentences | [Tatoeba](https://tatoeba.org) (CC BY 2.0 FR, each row credits its author) and [Mozilla Common Voice](https://github.com/common-voice/common-voice)'s Azerbaijani sentences (CC0), via `collectors/sentences.mjs` | CC BY 2.0 FR and CC0 | 106,571 sentences, 0.76M words (2026-12-22) |

## Rules

- **Only text we may give away.** Every row carries its licence. Nothing goes in on "it's online anyway".
- **No collecting individuals.** Social media posts, comments and classified ads stay out: they are personal data and the platforms forbid it. Informal language comes from people who donate their own text.
- **Organisations, not people**, for any official source: no profiles built from court cases or registers.
- **Provenance on every row**: source, URL, date collected, and how the text was made.

## Collecting

Node 22 or newer, no dependencies.

```bash
npm run eqanun -- acts            # details of every act → data/eqanun/acts.jsonl (one request a second; ~18 h for all)
npm run eqanun -- acts --from 60000
npm run eqanun -- texts           # full texts → data/eqanun/texts/ (needs an Azerbaijani connection)
npm run meclis -- list            # parliament listings → data/meclis/<section>.jsonl
npm run meclis -- fetch           # PDFs and bill pages, and their text (needs poppler's pdftotext)
KITABXANA_TOKEN=… npm run donations   # accepted donations → data/donations/donations.jsonl
node collectors/sentences.mjs     # Tatoeba + Common Voice sentences → data/sentences/sentences.jsonl
```

The parliament texts come out as `pdftotext` gives them: hard-wrapped lines, page numbers, headers. Joining lines and dropping page furniture is a build step, not the collector's job. Old bills are not kept: the site shows only the current ones.

Donations need an editor's token: sign in at kitabxana.az/admin and copy `token` from the browser's local storage (it lasts 8 hours; never commit it). Each run rewrites the file, so a donation an editor later rejects drops out. The rows carry no email, editor's note or exact time.

`data/` is ignored by git. Collectors resume where they stopped.

## Building a release

```bash
pnpm parse export-dataset --out ~/WebstormProjects/azadbilik-korpus/data/release/literature \
  --permissions ~/WebstormProjects/azadbilik-korpus/permissions/register.csv   # in kitabxana
npm run build:parliament    # data/meclis → data/release/parliament/, cleaned
node build/laws.mjs         # data/eqanun → data/release/laws/laws.jsonl, Word HTML to plain text
npm run build:release       # normalise, drop duplicates, hold out the test split (build/finish.mjs), write the card;
                            # also the benchmark and its baselines; data/release/upload.txt lists what goes up
npm test                    # the cleaning rules
```

The benchmark is made from the test split in two sets. The first (635 fill-in-the-word items, 626 diacritics items) is frozen as published on 2026-12-22: the build needs its two files in `data/release/benchmark/` and no longer makes them (its generator is at commit 18e15c3). `build/benchmark.mjs` makes the hard set: 781 fill-in-the-word items whose wrong options share four letters with the answer and fit after the word before the blank, with items word-pair counts get right dropped; and 304 diacritics items, each with a word whose right spelling is not its most common one. Two in three come from literature, which is why its test split is 5% (`build/finish.mjs`). Cloze items with more than one fitting option (flagged by Claude Opus 5.5, checked by a native speaker) are listed in `benchmark/review.jsonl` and left out; add to it to drop more. `benchmark/known-issues.csv` lists the 38 frozen items whose source text kitabxana corrected after the freeze (a dotless capital I or a stray İ, an e for ə, a few reworded sentences): the item's id, the words as the item has them and as the source has them now. The items stay in the sets, so scores stay comparable; the file goes up with them. `benchmark/score.py` scores predictions; `build/baselines.mjs` gives the floor. Claude Opus 5.6 scores 98.4% on the first set's cloze and 98.8% of its ambiguous diacritics words; on the hard set, 96.2% cloze and 78.6% of diacritics sentences whole.

The parliament build joins hard-wrapped lines into paragraphs, drops page numbers and table figures, joins words broken over a line and closes up letter-spaced headings (`build/clean.mjs`). The card is `build/card.md`; every number in it comes from the data. Its release date is the day the data files last changed, not the day of the build: `data/release/release.json` keeps the date with a hash of the files, so a rebuild that only changes the card keeps the date.

Upload to the Hugging Face dataset `azadbilik/korpus` (CC0, with Tatoeba's sentences CC BY):

```bash
hf upload azadbilik/korpus data/release . --repo-type dataset \
  --include README.md --include 'literature/README.md' --include 'literature/train.jsonl' \
  --include 'literature/test.jsonl' --include 'literature/translations.jsonl' --include 'literature/authors.jsonl' \
  --include 'parliament/train.jsonl' --include 'parliament/test.jsonl' --include 'laws/train.jsonl' \
  --include 'laws/test.jsonl' --include 'donations/*.jsonl' --include 'sentences/train.jsonl' \
  --include 'benchmark/cloze.jsonl' --include 'benchmark/diacritics.jsonl' --include 'benchmark/cloze_hard.jsonl' \
  --include 'benchmark/diacritics_hard.jsonl' --include 'benchmark/score.py' --include 'benchmark/known-issues.csv' \
  --delete 'literature/works.jsonl' --delete 'parliament/parliament.jsonl' --delete 'laws/laws.jsonl'
```

## Scoring models

**Spell-checking:** `tools/spell/` builds an Azerbaijani Hunspell dictionary from the train split (187,600 word forms, CC0) and packages it for LibreOffice, Firefox and Thunderbird; see `tools/spell/README.md`.

`node build/leaderboard.mjs` builds the leaderboard Space [azadbilik/leaderboard](https://huggingface.co/spaces/azadbilik/leaderboard) from the score files (`hf upload azadbilik/leaderboard data/release/leaderboard . --repo-type space`).

`benchmark/run-ollama.mjs --model <name>` runs a local model (ollama) on all four benchmark files: one chat request per item, temperature 0, answers held to JSON. Predictions and scores go to `data/release/benchmark/runs/<model>/`. `benchmark/score.py` also gives `constrained_` diacritics scores, which count only the spelling a model picks for each input word.

`benchmark/cloze-likelihood.py --model <mlx-community repo>` scores fill-in-the-word without a chat prompt: each option goes into the blank and the model's most likely sentence is its answer (needs `mlx-lm`, e.g. in a venv: `python3 -m venv --system-site-packages data/venv && data/venv/bin/pip install mlx-lm`). Base models score 16 to 25 points higher this way than in chat: Gemma 3 12B 91.0% on the first set, against 67.2%.

`tools/lora/prepare.py` cuts the train split into pieces for a LoRA fine-tune (`data/lora/{train,valid}.jsonl`); train with `mlx_lm lora --model mlx-community/gemma-3-12b-pt-4bit --train --data data/lora --adapter-path data/lora/gemma-3-12b --iters 1000 --batch-size 2 --max-seq-length 1024 --num-layers 16 --learning-rate 5e-5 --grad-checkpoint` and score with `cloze-likelihood.py --adapter data/lora/gemma-3-12b`. That run took Gemma 3 12B from 91.0% to 93.7% on the first set and from 81.8% to 83.4% on the hard one.

`run-ollama.mjs --think` turns thinking on (output goes to `runs/<model>-think/`). With `--limit`, rescore on the same subset: the script's own scores count missing items as wrong.

## Diacritics restorer

`tools/restorer/` trains a small character-level transformer (MLX, Apple silicon) that puts ə ı ö ü ş ç ğ back into text typed without them. It can only add marks to e i o u s c g, so nothing else in the text changes.

```bash
python3 tools/restorer/prepare.py       # train split → data/restorer/{train,valid}.txt
python3 tools/restorer/train.py         # → data/restorer/model/ (about 50 minutes on an M4 Pro)
echo "Seher seherinde" | python3 tools/restorer/restore.py
python3 tools/restorer/restore.py --bench data/release/benchmark/diacritics.jsonl > predictions.jsonl
```

Two models are on Hugging Face as [azadbilik/diacritics-restorer](https://huggingface.co/azadbilik/diacritics-restorer), ready to download and run: a 10.7M-parameter one (third version, 2026-12-24) and, in `small/`, the 3.2M-parameter one that the browser page and the extension use. The small one restores 93.4% of the ambiguous words on the first diacritics set (Claude Opus 5.6 98.8%, the best open model tried 69.8%, a word list 83.1%) and 74.5% on the hard set. That second version (2026-12-23) went on from the first with hard cases: `python3 tools/restorer/prepare_hard.py` picks the train lines with a word whose right spelling is not the commoner one, and `train.py --init data/restorer/model-v1 --hard 0.3 --steps 8000 --lr 3e-4` mixes them into 30% of each batch (about an hour). It took the hard set from 58.8% to 74.5% of ambiguous words and 25.3% to 46.1% of sentences, close to the restorer with Gemma below, with no language model.

`python3 tools/restorer/prepare_literature.py` writes the literature chunks on their own, and `train.py --literature 0.2` gives them a fifth of each batch beside the hard cases: literature is the smallest part and the one the restorer gets wrong most. `python3 tools/restorer/benchmark_lines.py` lists the training lines that hold a benchmark sentence, and `train.py` then leaves them out. There are some: a law the parliament passed is in the laws part too, and legal formulas repeat from act to act, so 253 of the first diacritics set's 626 sentences (251 of them parliament) also stand in the train split, and 5 of the hard set's 304; of the cloze sets, 184 of 635 and 62 of 781. The restorer's own training text, which samples the laws, held 164 and 3. The two published models were trained before this check, so their parliament scores on the first set are flattered; literature and the hard diacritics set are the cleaner measure. The dataset card, the model card and the leaderboard say so.

The third version is the 10.7M model (`train.py --dims 384 --layers 6 --heads 6 --steps 20000`), taken further in two runs with the benchmark lines left out: `--hard 0.3 --literature 0.2 --steps 24000 --lr 3e-4`, then `--hard 0.15 --literature 0.3 --steps 10000 --lr 1.5e-4`. The first of the two chose the less common spelling too often where the common one was right; the second won those back. It gets 92.6% of the ambiguous words on the first set and 76.9% on the hard set (whole sentences 89.5% and 50.0%, against the small model's 89.3% and 46.1%); on the 373 first-set sentences that stand nowhere in the train split the two are level on words (90.5%) and it is ahead on sentences (83.4% against 82.0%). The first set has only 117 ambiguous words in literature, too few to steer by, so `data/restorer/eval/` holds a larger test cut from the test split's literature (4,849 passages, 7,228 ambiguous words): 82.3% against the small model's 78.3%. In the browser build it is 21 MB and about three times slower (`export-web.py --model data/restorer/model-v4 --out data/restorer/web-v4`), which is why the page and the extension keep the small one.

`tools/restorer/web/restorer.js` runs the same model in plain JavaScript, with no libraries: in a browser, a web worker, a browser extension or Node. `python3 tools/restorer/export-web.py` writes its weights (`restorer.bin`, float16, 6.4 MB, and `restorer.json`); `node tools/restorer/web/compare.mjs [web dir] [set] [run]` checks it against the MLX model (all 930 sentences of both sets identical). It does about 200 characters a second on one CPU core. It runs the page [azadbilik.org/herfler](https://azadbilik.org/herfler/).

`extension/` is a browser extension (Chrome, Edge, Firefox) built on it: right-click or Alt+Shift+A in any text field puts the letters back, offline. See `extension/README.md`.

`tools/hybrid/` adds a language model for the words the restorer can't settle: `node tools/hybrid/spellings.mjs` lists the word forms with more than one real spelling in the train split, and `tools/hybrid/rescore.py` lets the fine-tuned Gemma 3 12B (see Scoring models) choose between them by sentence likelihood. On the hard diacritics set that takes ambiguous words from 58.8% to 80.3% and whole sentences from 25.3% to 48.0%, with the first set unchanged (93.4%).

## Licence

The code is under the [MIT licence](LICENSE). The corpus data carries the licence of each row: public domain, CC0, or the open licence its rights holder granted.

## Permissions

See [`permissions/README.md`](permissions/README.md). The register says who granted what. The signed letters and emails are kept privately, outside this repository.

---
pretty_name: Azad Bilik Korpus — open Azerbaijani text
license:
- cc0-1.0
- cc-by-2.0
language:
- az
- fa
- ar
- ru
- en
task_categories:
- text-generation
- fill-mask
- translation
tags:
- azerbaijani
- low-resource
- public-domain
- literature
- legal
- parliament
size_categories:
- {{sizeCategory}}
configs:
- config_name: literature
  default: true
  data_files:
  - split: train
    path: literature/train.jsonl
  - split: test
    path: literature/test.jsonl
- config_name: translations
  data_files:
  - split: train
    path: literature/translations.jsonl
- config_name: authors
  data_files:
  - split: train
    path: literature/authors.jsonl
- config_name: benchmark_cloze
  data_files:
  - split: test
    path: benchmark/cloze.jsonl
- config_name: benchmark_diacritics
  data_files:
  - split: test
    path: benchmark/diacritics.jsonl
- config_name: benchmark_cloze_hard
  data_files:
  - split: test
    path: benchmark/cloze_hard.jsonl
- config_name: benchmark_diacritics_hard
  data_files:
  - split: test
    path: benchmark/diacritics_hard.jsonl
- config_name: parliament
  data_files:
  - split: train
    path: parliament/train.jsonl
  - split: test
    path: parliament/test.jsonl
{{lawsConfig}}{{donationsConfig}}{{sentencesConfig}}---

# Azad Bilik Korpus: Open Azerbaijani Text

Azerbaijani text that anyone may use for any purpose, language model training included: {{totalWords}} words in {{totalRows}} documents. Built by the [Azad Bilik project](https://azadbilik.org) from texts that are in the public domain or were given under CC0. Release {{date}}.

Azerbaijani has little clean, openly licensed text, and language tools handle it badly. This corpus is meant for training and testing models, spell-checkers, script converters and search. The collectors and the build are open at [azadbilik/korpus](https://github.com/azadbilik/korpus).

## Parts

| Config | What | Documents | Words | Rights |
|---|---|---:|---:|---|
| `literature` | Literature from [kitabxana.az](https://kitabxana.az), 11th to mid-20th century | {{litRows}} | {{litWords}} | Public domain (author died more than 70 years ago) |
| `translations` | Translations of those works, aligned to their originals | {{trRows}} | {{trWords}} | Public domain (translator too) |
| `authors` | The library's authors: names in three languages, dates, rights status | {{authorRows}} | — | Facts |
| `parliament` | [Milli Məclis](https://meclis.gov.az): laws, resolutions, session transcripts from 2005, bills with each reading | {{parlRows}} | {{parlWords}} | Official texts, not protected by copyright (Azerbaijani Law on Copyright and Related Rights, art. 7) |
{{lawsRow}}{{donationsRow}}{{sentencesRow}}
Persian makes up {{faShare}} of the literature words: classical poets of Azerbaijan who wrote in it, Saib Təbrizi, Nizami Gəncəvi and Xaqani Şirvani among them. For Azerbaijani only, keep `language` = `aze`. Details of the literature part, its fields and how its texts were made are in [literature/README.md](literature/README.md).

## Parliament

{{parlTable}}

Each row is one law, resolution or session transcript, or one reading of a bill. Fields: `id`, `section`, `title`, `date`, `number` (the act's number), `reading` (bills only), `text`, `words`, `url`, `source`, `license`, `transcription`, `needs_review`, `collected`.

The texts come from the PDFs' text layer (`text-layer`) or from the site's pages (`web-text`). The build joins hard-wrapped lines into paragraphs (one per line), drops page numbers, joins words broken over a line and closes up letter-spaced headings. Figures in tables (vote counts) are dropped: they are in the source PDF. Transcripts are the parliament's own official record of its sessions, published as such; the speeches in them are part of that record.

{{lawsSection}}{{donationsSection}}{{sentencesSection}}## Splits and quality

`literature`, `parliament`, `laws` and `donations` each have a `train` and a `test` split. The test split, {{testRows}} documents and {{testWords}} words, holds about 1% of the clean rows (`needs_review: false`, 50 words or more) of parliament, laws and donations and 5% of literature's, chosen by a hash of the row's id (for bills, the bill's, so all its readings sit on one side). Use it to measure how well a model knows Azerbaijani (in `literature`, keep `language` = `aze`); it does not change between releases unless its rows do. Literature's share went from 1% to 5% on 2026-12-22, for the hard benchmark; every row that was in test then still is.

The build puts every text in Unicode NFC, replaces the Cyrillic «ә» with the Latin «ə» in Latin-script text ({{normalized}} rows changed), and drops exact duplicates ({{dupes}} rows).

## Benchmark

Two tasks for measuring how well a model knows Azerbaijani, made from the test split, so no model trained on this corpus has seen them, in two sets: the first (2026-12-22, frozen so scores on it stay comparable) and a hard one. Azerbaijani in today's Latin spelling; items come from both literature and parliament.

### First set

| Config | Task | Items | Score |
|---|---|---:|---|
| `benchmark_cloze` | A sentence with one word blanked (`___`) and four options. The three wrong ones end in the same three letters as the right one (the same suffix) and are about as common, so neither grammar nor word frequency alone decides. | {{clozeItems}} | Accuracy |
| `benchmark_diacritics` | A sentence typed without Azerbaijani letters (ə→e, ı→i, ö→o, ü→u, ş→s, ç→c, ğ→g), as people type without an Azerbaijani keyboard. Put the letters back. | {{diacItems}} | Accuracy on the {{ambiguousWords}} ambiguous words (`ambiguous_words`), whose stripped form has more than one real spelling: «seher» is *səhər* (morning) or *şəhər* (city) |

Baselines, from `benchmark/score.py`:

| Baseline | Cloze | Diacritics: ambiguous words | Diacritics: all words with ə ı ö ü ş ç ğ |
|---|---:|---:|---:|
| Random option / input left as it is | {{clozeRandom}}% | {{diacUnchangedAmb}}% | {{diacUnchangedMarked}}% |
| Most common option / most common spelling in the train split | {{clozeFrequency}}% | {{diacDictAmb}}% | {{diacDictMarked}}% |
| Option that fits best between its two neighbours, by word-pair counts in the train split | {{clozePairs}}% | — | — |

A word list already restores most words; the ambiguous ones need the sentence, which is where a model has to show it understands it. The word-pair line shows the first set's cloze is easier than it looks: the words next to the blank often settle it.

### Hard set

Made because the first set is close to solved. Two items in three come from literature where the texts allow.

| Config | Task | Items | Score |
|---|---|---:|---|
| `benchmark_cloze_hard` | As above, but the three wrong options end in the same four letters as the right one, are within a factor of three of its frequency, and each is seen in the train split right after the word before the blank, so each fits where it stands. Items that word-pair counts on both sides of the blank get right were dropped, and so were items a reviewer found more than one option fitting (`benchmark/review.jsonl` in the GitHub repo). {{hClozeLit}} literature. | {{hClozeItems}} | Accuracy |
| `benchmark_diacritics_hard` | As above, but only sentences with at least one word whose right spelling is not its most common one (*şəhər* where *səhər* is commoner, *yəni* where *yeni* is), listed in `against_dictionary`: {{hAgainstWords}} of them. No more than eight sentences for one such word. {{hDiacLit}} literature, much of it classical. | {{hDiacItems}} | Accuracy on the {{hAmbiguousWords}} ambiguous words, as above |

| | Cloze | Diacritics: ambiguous words | Diacritics: all words with ə ı ö ü ş ç ğ | Diacritics: whole sentence right |
|---|---:|---:|---:|---:|
| Random option / input left as it is | {{hClozeRandom}}% | {{hDiacUnchangedAmb}}% | {{hDiacUnchangedMarked}}% | 0% |
| Most common option / most common spelling in the train split | {{hClozeFrequency}}% | {{hDiacDictAmb}}% | {{hDiacDictMarked}}% | {{hDiacDictSentences}}% |

The word-pair baseline scores 0% on the hard cloze by construction, so it is not listed.

### Models

Scored on 2026-12-22; Claude Opus 5.6, Sonnet 5.6 and Haiku 5.5 on 2026-12-24. Diacritics columns: ambiguous words / whole sentences right.

| Model | Cloze | Diacritics | Cloze (hard) | Diacritics (hard) |
|---|---:|---:|---:|---:|
| Claude Opus 5.6 | 98.4% | 98.8% / 93.5% | 96.2% | 93.1% / 78.6% |
| Claude Sonnet 5.6 | 98.3% | 98.3% / 91.5% | 93.7% | 90.7% / 66.8% |
| Claude Opus 5.5 | 97.2% | 97.1% / 91.9% | 94.9% | 90.7% / 71.4% |
| Claude Haiku 5.5 | 93.7% | 89.3% / 69.6% | 83.0% | 68.7% / 28.6% |
| Azad Bilik diacritics restorer, third version (10.7M parameters, trained on this train split) | — | 92.6% / 89.5% | — | 76.9% / 50.0% |
| The same restorer at 3.2M parameters, second version | — | 93.4% / 89.3% | — | 74.5% / 46.1% |
| The same restorer at 3.2M parameters, first version | — | 93.4% / 86.7% | — | 58.8% / 25.3% |
| The same restorer at 10.7M parameters, first run | — | 90.5% / 84.0% | — | 59.0% / 26.3% |
| Restorer + Gemma 3 12B (LoRA) choosing between spellings | — | 93.4% / 86.9% | — | 80.3% / 48.0% |
| gemma3:27b | 74.6% | 69.8% / 25.1% | 68.8% | 48.4% / 3.9% |
| qwen3:14b | 71.0% | 64.0% / 3.4% | 68.1% | 37.4% / 1.6% |
| gemma3:12b | 67.2% | 62.0% / 13.6% | 65.0% | 41.9% / 1.6% |
| llama3.1:8b | 56.7% | 54.1% / 2.1% | 54.5% | 29.1% / 1.6% |
| Word list (most common spelling) | — | 83.1% / — | — | 33.9% / 0% |

- **Claude** was run through Claude Code subagents that saw only the items, not through the API with a fixed prompt, so take it as a rough reading. Opus 5.5 flagged the hard cloze items where more than one option fits; a native speaker then checked the flags and put back the items where only the original fits. Parliament is close to solved for it; literature is where it slips, mostly by turning older spellings into today's («yürəgi» → «ürəyi»).
- **The open models** ran locally (ollama, `benchmark/run-ollama.mjs` in the GitHub repo): one chat request per item, temperature 0, the answer held to JSON, thinking off. All of them restore diacritics worse than a word list: they change other letters, rewrite words and slip into Cyrillic. Scoring only the spelling they pick for each word (`constrained_ambiguous_word_accuracy` in `score.py`) lifts them by 1 to 10 points and leaves the order the same.
- **The restorer** is a small character-level transformer trained in about an hour and a half on a laptop, on this dataset's train split with the letters stripped (`tools/restorer/` in the GitHub repo; the model itself is [azadbilik/diacritics-restorer](https://huggingface.co/azadbilik/diacritics-restorer)). It can only add marks to e i o u s c g, so it never changes anything else. On the first set it beats every open model and the word list, with parliament nearly solved (98.4% of ambiguous words) and literature behind (88.0%). On the hard set, whose words are chosen so the commoner spelling is wrong, the first version leaned to the commoner spelling. A version three times the size (6 layers, 384 wide, 20,000 steps, about four and a half hours) got 99.5% of the letters right on held-out training text but scored worse on the first set and the same on the hard one, so the small model stays the published one. The second version (2026-12-23) is the first trained on for 8,000 more steps with 30% of each batch from train lines that hold a word whose right spelling is not the commoner one for its letters (308k lines). That is the rule the hard set's sentences are chosen by, in other documents, so the training aims at the kind of word the hard set tests; the first set's whole sentences and held-out training text improved too (99.72% of letters, from 99.63%). Parliament's ambiguous words went to 100% and literature's from 88.0% to 86.3%. The third version (2026-12-24) is the 10.7M model trained on in two more runs, with the hard lines at 30% and then 15% of each batch, literature at 20% and then 30%, and every train line that holds a benchmark sentence left out. It is the model on Hugging Face now, with the 3.2M one beside it in `small/`. Its parliament score on the first set is lower than the second version's because that one had seen 162 of those sentences in training; on the first-set sentences that stand nowhere in the train split the two are level on ambiguous words (90.5%). The first set has only 117 ambiguous words in literature, so the gap there is a word or two either way; on a larger test cut the same way from the test split's literature (7,228 ambiguous words) the third version gets 82.3% and the second 78.3%.
- **Restorer + Gemma:** the restorer puts the letters back, then the fine-tuned Gemma 3 12B from the likelihood table below chooses between the real spellings of each ambiguous word (two or more spellings in the train split, as the benchmark defines them) by the likelihood of the whole sentence, left to right (`tools/hybrid/` in the GitHub repo). The restorer's spelling stays unless another wins by more than 2 nats. That margin was picked from 0, 1, 2 and 4 on these same sets, so the row flatters it a little; with no margin it scores 91.3% / 86.1% and 80.3% / 49.3%. It lifts the hard set by 21 points and leaves the first set where it was: the restorer knows the common words, the language model knows the sentence. 0.3 to 1.2 seconds a sentence on a laptop.
- **Thinking on:** qwen3:14b with thinking on, scored on the first 100 items of each set against the same 100 with thinking off: cloze 81% against 75%, hard cloze 76% against 70%; diacritics 20.0% against 73.3% of ambiguous words, hard diacritics 21.3% against 40.4%. Thinking helps it pick the word and hurts restoring it: on 21 of 100 diacritics items it thought until the 8,192-token budget ran out and gave no answer, and its answers rewrote more of the sentence.

#### Cloze by likelihood

Asking a model in chat measures its chat skills as well as its Azerbaijani. Scoring by likelihood takes the chat out: each option is put into the blank, the model gives the probability of the whole sentence, and the most likely sentence is its answer (`benchmark/cloze-likelihood.py` in the GitHub repo, MLX, 4-bit weights from mlx-community). Base models where one exists; Qwen3-14B only as the chat model.

| Model | Cloze: likelihood / chat | Cloze (hard): likelihood / chat |
|---|---:|---:|
| Gemma 3 27B (base) | 90.7% / 74.6% | 83.5% / 68.8% |
| Gemma 3 12B (base) | 91.0% / 67.2% | 81.8% / 65.0% |
| Llama 3.1 8B (base) | 81.3% / 56.7% | 70.6% / 54.5% |
| Qwen3-14B (chat model) | 75.7% / 71.0% | 62.9% / 68.1% |
| Gemma 3 12B (base) + LoRA on this train split | 93.7% / — | 83.4% / — |

The base models know far more Azerbaijani than their chat answers show: 16 to 25 points more. The gap to Claude narrows but stays, widest on the hard set and in literature. The chat-tuned Qwen3 gains little, and on the hard set loses.

The last row is Gemma 3 12B after a short fine-tune on this dataset's train split (LoRA on 16 layers, 1,000 steps of 2 pieces of up to 1,024 tokens, about 1.3M tokens of literature, parliament and laws, four hours on a laptop; `tools/lora/prepare.py` in the GitHub repo). It gains 2.7 points on the first set and 1.6 on the hard one, and passes the untuned 27B model on both.

#### Benchmark sentences that are also in the train split

The benchmark is cut from test documents, but a sentence can stand in a train document as well: a law the parliament passed is also in the laws part, and legal formulas repeat from act to act. Counted word for word on 2026-12-23:

| Set | Also in the train split | Parliament items | Literature items |
|---|---:|---:|---:|
| Cloze | 184 of 635 | 179 of 424 | 5 of 211 |
| Diacritics | 253 of 626 | 251 of 419 | 2 of 207 |
| Cloze (hard) | 62 of 781 | 60 of 211 | 2 of 570 |
| Diacritics (hard) | 5 of 304 | 2 of 16 | 3 of 288 |

This touches only what was trained or counted on the train split: the restorer, the LoRA fine-tune and the word-pair baseline. Their parliament scores on the first set are flattered; by how much has not been measured. Models that never saw this dataset's train split are scored as before. Literature and the hard diacritics set are nearly clean, so that is where to compare trained models. If you train on this dataset and report a score, leave out the train text that holds a benchmark sentence (`tools/restorer/benchmark_lines.py` in the GitHub repo finds it for the restorer).

### Scoring

To score a model, write one JSON line per item with its `id` and, for cloze, `answer` (the option's index, 0–3), or for diacritics, `output` (the restored sentence), then run:

```bash
python benchmark/score.py cloze benchmark/cloze.jsonl predictions.jsonl
python benchmark/score.py diacritics benchmark/diacritics.jsonl predictions.jsonl
python benchmark/score.py cloze benchmark/cloze_hard.jsonl predictions.jsonl
python benchmark/score.py diacritics benchmark/diacritics_hard.jsonl predictions.jsonl
```

Scores come overall and per part (literature, parliament). The script has no dependencies. Do not train on the test split if you report these scores.

The sets are frozen, mistakes included. `benchmark/known-issues.csv` lists 38 literature items whose source text was corrected after the freeze (8 cloze, 15 hard cloze, 12 diacritics, 3 hard diacritics): mostly a dotless capital I or a stray İ («Iki» for «İki», «söhbətİ»), or an e for ə («ermeni»). In the diacritics items the reference sentence itself is misspelt, so a model that writes the word correctly loses the sentence. Scored without the 38, every row above moves by 0.8 points or less, except whole sentences in the first diacritics set, where the stronger models gain about 1.5 points (Claude Opus 5.6: 93.5% to 95.1%). The order of the rows holds, apart from two pairs a tenth or two apart that draw level.

All the scores above, and a way to add a model, are on the [leaderboard](https://huggingface.co/spaces/azadbilik/leaderboard).

## Every row says where it came from

Each row carries its source, URL, licence, how the text was made (`transcription`) and `needs_review`. `needs_review: true` marks text taken from scans and not yet proofread, or text with characters the source served broken. For a clean test set, keep `needs_review: false`.

## Known gaps

- {{erginWorks}} literature works from Muharrem Ergin's editions give old Turkic texts in Turkish scholarly transcription (â, and k for q), not today's Azerbaijani spelling; drop `source` = `ergin` if that matters. The benchmark leaves them out.
- {{anthologyWorks}} literature works are by poets known only from Salman Mümtaz's anthology «El şairləri» (1927–28), with no death year of their own. They are taken as public domain by inference: every poet in it who can be dated died before 1940, most of them in the 19th century or earlier. The poems printed without an author are public domain because that term runs from publication. To leave them out, drop rows whose `id` starts with `halle-33543` or `halle-35518` and whose `author_died_year` is empty.
- Literature by authors still under copyright is left out ({{excludedWorks}} works on kitabxana.az), and so are folk literature and translations whose translator's dates are not checked.
- Session transcripts start in December 2005, and the site keeps only the current bills.
- {{pendingNote}}

## Licence

Azad Bilik dedicates this compilation to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The texts in it are public domain or CC0 themselves, except Tatoeba's sentences in `sentences`, which are CC BY 2.0 FR: credit their authors (each row's `author` and `url`) when you reuse them. Each row's `license` says which. Something here that should not be? Write to hello@azadbilik.org and it comes out of the next release.

Some of the literature may count as folklore under Azerbaijani law: ashug and folk poetry, which is roughly the {{folkFormWorks}} works in the forms qoşma, gəraylı and bayatı (`form` = `QOSMA`, `GERAYLI`, `BAYATI`) and the «El şairləri» poems noted above. Copyright has run out on them, but Azerbaijan's law on folklore expressions (No. 460-IIQ of 2003) protects folklore without limit of time. It asks that the source and the place or community of origin be named, and that the text not be distorted or passed off as one's own or another country's; since 2011 it also asks foreign persons to get a state body's permission, and pay a fee, for commercial use outside Azerbaijan. Whether that law reaches poems by named poets is not settled, and this is not legal advice. Drop these rows if it matters for your use.

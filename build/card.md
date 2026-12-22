---
pretty_name: Azad Bilik Korpus — open Azerbaijani text
license: cc0-1.0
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
- config_name: parliament
  data_files:
  - split: train
    path: parliament/train.jsonl
  - split: test
    path: parliament/test.jsonl
{{donationsConfig}}---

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
{{donationsRow}}
Persian makes up {{faShare}} of the literature words: classical poets of Azerbaijan who wrote in it, Saib Təbrizi, Nizami Gəncəvi and Xaqani Şirvani among them. For Azerbaijani only, keep `language` = `aze`. Details of the literature part, its fields and how its texts were made are in [literature/README.md](literature/README.md).

## Parliament

{{parlTable}}

Each row is one law, resolution or session transcript, or one reading of a bill. Fields: `id`, `section`, `title`, `date`, `number` (the act's number), `reading` (bills only), `text`, `words`, `url`, `source`, `license`, `transcription`, `needs_review`, `collected`.

The texts come from the PDFs' text layer (`text-layer`) or from the site's pages (`web-text`). The build joins hard-wrapped lines into paragraphs (one per line), drops page numbers, joins words broken over a line and closes up letter-spaced headings. Figures in tables (vote counts) are dropped: they are in the source PDF. Transcripts are the parliament's own official record of its sessions, published as such; the speeches in them are part of that record.

{{donationsSection}}## Splits and quality

`literature`, `parliament` and `donations` each have a `train` and a `test` split. The test split, {{testRows}} documents and {{testWords}} words, holds about 1% of the clean rows (`needs_review: false`, 50 words or more), chosen by a hash of the row's id (for bills, the bill's, so all its readings sit on one side). Use it to measure how well a model knows Azerbaijani (in `literature`, keep `language` = `aze`); it does not change between releases unless its rows do.

The build puts every text in Unicode NFC, replaces the Cyrillic «ә» with the Latin «ə» in Latin-script text ({{normalized}} rows changed), and drops exact duplicates ({{dupes}} rows).

## Benchmark

Two tasks for measuring how well a model knows Azerbaijani, made from the test split, so no model trained on this corpus has seen them. Azerbaijani in today's Latin spelling; items come from both literature and parliament, at most 60 from one text.

| Config | Task | Items | Score |
|---|---|---:|---|
| `benchmark_cloze` | A sentence with one word blanked (`___`) and four options. The three wrong ones end in the same three letters as the right one (the same suffix) and are about as common, so neither grammar nor word frequency alone decides. | {{clozeItems}} | Accuracy |
| `benchmark_diacritics` | A sentence typed without Azerbaijani letters (ə→e, ı→i, ö→o, ü→u, ş→s, ç→c, ğ→g), as people type without an Azerbaijani keyboard. Put the letters back. | {{diacItems}} | Accuracy on the {{ambiguousWords}} ambiguous words (`ambiguous_words`), whose stripped form has more than one real spelling: «seher» is *səhər* (morning) or *şəhər* (city) |

Baselines, from `benchmark/score.py`:

| Baseline | Cloze | Diacritics: ambiguous words | Diacritics: all words with ə ı ö ü ş ç ğ |
|---|---:|---:|---:|
| Random option / input left as it is | {{clozeRandom}}% | {{diacUnchangedAmb}}% | {{diacUnchangedMarked}}% |
| Most common option / most common spelling in the train split | {{clozeFrequency}}% | {{diacDictAmb}}% | {{diacDictMarked}}% |

A word list already restores most words; the ambiguous ones need the sentence, which is where a model has to show it understands it.

One model so far, scored on 2026-12-22:

| Model | Cloze | Diacritics: ambiguous words | Diacritics: all words with ə ı ö ü ş ç ğ | Diacritics: whole sentence right |
|---|---:|---:|---:|---:|
| Claude Opus 5.5 | 97.2% | 97.1% | 99.3% | 91.9% |

Parliament is close to solved (cloze 99.1%, ambiguous words 99.2%); literature is where the room is (cloze 93.4%, ambiguous words 94.9%, whole sentences 76.8%), mostly because the model turns older spellings into today's («yürəgi» → «ürəyi»). It was run through Claude Code subagents that saw only the items, not through the API with a fixed prompt, so take it as a rough reading.

To score a model, write one JSON line per item with its `id` and, for cloze, `answer` (the option's index, 0–3), or for diacritics, `output` (the restored sentence), then run:

```bash
python benchmark/score.py cloze benchmark/cloze.jsonl predictions.jsonl
python benchmark/score.py diacritics benchmark/diacritics.jsonl predictions.jsonl
```

Scores come overall and per part (literature, parliament). The script has no dependencies. Do not train on the test split if you report these scores.

## Every row says where it came from

Each row carries its source, URL, licence, how the text was made (`transcription`) and `needs_review`. `needs_review: true` marks text taken from scans and not yet proofread, or text with characters the source served broken. For a clean test set, keep `needs_review: false`.

## Known gaps

- {{erginWorks}} literature works from Muharrem Ergin's editions give old Turkic texts in Turkish scholarly transcription (â, and k for q), not today's Azerbaijani spelling; drop `source` = `ergin` if that matters. The benchmark leaves them out.
- Literature by authors still under copyright is left out ({{excludedWorks}} works on kitabxana.az), and so are folk literature and translations whose translator's dates are not checked.
- Session transcripts start in December 2005, and the site keeps only the current bills.
- {{pendingNote}}
- Laws as amended, from e-qanun.az (the Ministry of Justice's database of legal acts), are not in yet: the texts are reachable only from Azerbaijan.

## Licence

Azad Bilik dedicates this compilation to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The texts in it are public domain or CC0 themselves; each row's `license` says which. Something here that should not be? Write to hello@azadbilik.org and it comes out of the next release.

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

## Every row says where it came from

Each row carries its source, URL, licence, how the text was made (`transcription`) and `needs_review`. `needs_review: true` marks text taken from scans and not yet proofread, or text with characters the source served broken. For a clean test set, keep `needs_review: false`.

## Known gaps

- Literature by authors still under copyright is left out ({{excludedWorks}} works on kitabxana.az), and so are folk literature and translations whose translator's dates are not checked.
- Session transcripts start in December 2005, and the site keeps only the current bills.
- {{pendingNote}}
- Laws as amended, from e-qanun.az (the Ministry of Justice's database of legal acts), are not in yet: the texts are reachable only from Azerbaijan.

## Licence

Azad Bilik dedicates this compilation to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The texts in it are public domain or CC0 themselves; each row's `license` says which. Something here that should not be? Write to hello@azadbilik.org and it comes out of the next release.

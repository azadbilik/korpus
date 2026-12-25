# Permissions Register

`register.csv` lists everyone who has let Azad Bilik release their texts under an open licence. A text under copyright goes into the corpus only if a row here covers it.

| Column | Meaning |
|---|---|
| `id` | Short stable key, e.g. `author-rasul-rza`, `outlet-example-az` |
| `kind` | `author` (a living author, or the family that holds the rights) or `outlet` (a news site, magazine or publisher) |
| `party` | Who granted it: the author, the heir, or the outlet's name. No phone numbers or emails |
| `covers` | What it covers: a kitabxana.az author slug for `author`, a domain for `outlet` |
| `license` | `CC0-1.0` or `CC-BY-4.0`. Nothing narrower: a licence that forbids commercial use or AI training can't go in |
| `attribution` | For CC BY, the credit line to print, e.g. «Rəsul Rza, irsçilərin icazəsi ilə» |
| `granted_on` | ISO date of the written consent |
| `scope` | Limits, if any: "all works", "works up to 1990", "articles from 2015" |
| `proof` | Where the written consent is kept, e.g. "signed letter, private archive, 2026-11-03". Never the document itself |

A row needs written consent that names the open licence. A permission to show texts on kitabxana.az is not enough: the open licence lets anyone copy, sell and train on the text, and it can't be taken back once released.

To withdraw a party, set `license` to `withdrawn`. The next build leaves their texts out, though copies already downloaded stay valid under the licence they came with.

## Working files

`candidates.csv` lists the kitabxana.az authors whose texts are not provably in the public domain: those who died in 1956 or later, and those with no death year on file. It has the register's columns, empty until a consent arrives, and `name`, `born`, `died`, `rights_with` and `works` (how many of their texts kitabxana.az holds). Five files help work through it. None changes what the build does: only `register.csv` lets a text in.

### `dates-found.csv`

What was found (2026-12-24) for the candidates with no death year on file. An author who died before 1956 is in the public domain and needs no permission.

| Column | Meaning |
|---|---|
| `id`, `name`, `works` | As in `candidates.csv` |
| `finding` | `public domain` (died before 1956, or accepted as such: the «El şairləri» poets, see `anthology-poets.md`), `in copyright` (died in 1956 or later, was alive after it, or is living: the source then starts with «living:»), `undetermined`, or `undetermined: 1927–28 anthology` for folk poets known only from Salman Mümtaz's «El şairləri», with no dates anywhere |
| `died` | The year, or as near as the source goes («19th century», «1941–1945», «before 1956»). Empty when not known |
| `confidence` | `high`: the source states it for this person. `medium`: matched by name and circumstances, or the source gives a period and no death year. `low`: nothing to decide on |
| `source` | Where it comes from: Wikidata, Wikipedia, the biography on the author's kitabxana.az page, or a book or article found on the web |

A candidate with no death year and no row here is one for whom no source gave anything: most were born between 1901 and 1928 and are known only from one anthology. Check a `medium` row before treating the author as public domain: a birth year alone is not enough (Mircəlal, born 1865, has 1967 on his gravestone).

### `outreach.csv`

Who to ask first: the candidates left after the public-domain and undetermined rows of `dates-found.csv` are set aside, ordered by `works`.

| Column | Meaning |
|---|---|
| `rank` | Place by number of works |
| `id`, `name`, `born`, `died`, `works` | As in `candidates.csv`; `died` also takes a year from `dates-found.csv` |
| `contact` | `heirs` (a death year is known); `heirs: died, year not found`; `author: living, checked 2026` (a dated 2026 source shows the author active, see `dates-found.csv`); `author: living in 2019, check`; or `author or heirs: check` (nothing found either way) |
| `cumulative_share` | Share of all works in this list held by this author and those above |

### `public-domain-found.csv`

The `public domain` rows of `dates-found.csv` as a list for kitabxana: the author's `slug` there, `name`, `died`, `confidence`, `works`, `accepted` and `source`. `accepted` is the day the project decided to treat the author as public domain on this evidence; `confidence` still says how strong the evidence is. Nothing is applied by this file: setting an author's death year in kitabxana is what puts their texts into the next export.

### `anthology-poets.md`

The case for and against treating the poets known only from Salman Mümtaz's «El şairləri» (1927–28) as public domain, and the decision.

### `consent-letter.md`

The letter that asks for an open licence and the consent to sign, in Azerbaijani, with its own notes on use. Letters filled in for particular people are kept outside the repository, like the consents.

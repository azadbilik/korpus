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

`candidates.csv` lists the kitabxana.az authors whose texts are not provably in the public domain: those who died in 1956 or later, and those with no death year on file. It has the register's columns, empty until a consent arrives, and `name`, `born`, `died`, `rights_with` and `works` (how many of their texts kitabxana.az holds). Two files help work through it. Neither changes what the build does: only `register.csv` lets a text in.

### `dates-found.csv`

What was found (2026-12-24) for the candidates with no death year on file. An author who died before 1956 is in the public domain and needs no permission.

| Column | Meaning |
|---|---|
| `id`, `name`, `works` | As in `candidates.csv` |
| `finding` | `public domain` (died before 1956), `in copyright` (died in 1956 or later, or was alive after it), `undetermined`, or `undetermined: 1927–28 anthology` for folk poets known only from Salman Mümtaz's «El şairləri», with no dates anywhere |
| `died` | The year, or as near as the source goes («19th century», «1941–1945», «before 1956»). Empty when not known |
| `confidence` | `high`: the source states it for this person. `medium`: matched by name and circumstances, or the source gives a period and no death year. `low`: nothing to decide on |
| `source` | Where it comes from: Wikidata, Wikipedia, or the biography on the author's kitabxana.az page |

A candidate with no death year and no row here is a modern author taken to be living, or one born between 1901 and 1928 for whom no source gave a year. Check a `medium` row before treating the author as public domain: a birth year alone is not enough (Mircəlal, born 1865, has 1967 on his gravestone).

### `outreach.csv`

Who to ask first: the candidates left after the public-domain and undetermined rows of `dates-found.csv` are set aside, ordered by `works`.

| Column | Meaning |
|---|---|
| `rank` | Place by number of works |
| `id`, `name`, `born`, `died`, `works` | As in `candidates.csv`; `died` also takes a year from `dates-found.csv` |
| `contact` | `heirs` (a death year is known), `author, believed living` (born 1930 or later and no death date found: not checked person by person), or `author or heirs: check` |
| `cumulative_share` | Share of all works in this list held by this author and those above |

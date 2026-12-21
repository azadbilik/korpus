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

# The poets known only from «El şairləri»: public domain or not?

Written 2026-12-25 for a decision. Not legal advice. Of the two points of law below, the first was confirmed by Alex on 2026-12-25; the second has not been checked.

## Decision

Alex, 2026-12-25: all 185 named poets are treated as public domain, and the 83 anonymous poems are taken in too. Mümtaz's prefaces and the folklore law remain unchecked. Applied as `diedBefore: 1956` on the 186 author files in kitabxana.

## The question

186 authors on kitabxana.az (404 works) are known only from Salman Mümtaz's anthology «El şairləri», two volumes, Baku, 1927 and 1928. No source gives any of them a birth or death year. The corpus takes a text only if its author died before 1956. Should these count?

They split in two:

| Group | Authors | Works |
|---|---:|---:|
| Named poets, most with one poem (128 have one, 30 have two) | 185 | 321 |
| «Adsız el şairləri»: poems Mümtaz printed without an author | 1 entry | 83 |

## Recommendation

Treat the 185 named poets as public domain, as a class, and record it as `diedBefore: 1956` with the anthology as the reason. The 83 anonymous poems are out of copyright on their own ground (published 1927–28 without an author); whether the corpus takes them is now only a question of its folk-literature policy, which today leaves them out.

One check should come first, because it is the only thing likely to overturn this: read Mümtaz's prefaces to the two volumes and see whether he says he included living poets. The prefaces are not transcribed in kitabxana.

## The case for

- **Everything was written before 1928.** For a poet here to be protected in 2026, they must have lived at least 28 years after the book came out.
- **Everyone in the book who can be dated was already dead.** The two volumes hold 204 poets. 19 can be dated in some way: 11 by a death year, the others by a birth year or a century. None of the 19 is placed later than the 19th century, except one who died in 1912. Among the 11 death years the median is 1847 and the earliest is 1550.
- **The hints inside the 186 point the same way.** Ten biographies carry something datable from Mümtaz's notes: a poem on the fall of Gəncə (1804), one on Ağa Məhəmməd şah's sack of Tiflis (1795), poems first written down in 1852 and 1856, one first printed in Germany in 1867. None describes a poet as living.
- **The book's kind.** It is a collector's anthology of earlier folk poets, taken from manuscript miscellanies and earlier prints, with notes on variant readings. It is not a selection of contemporaries.
- **The term for a work published without a name, or under a pen-name, runs from publication.** These were published in 1927 and 1928, so that term ended decades ago whether it is counted as 50 or 70 years. It settles the anonymous poems, and it covers every poet here who is known only by a pen-name.
- **Being wrong costs little.** A mistaken entry is one or two short poems, the texts are already readable on the site, and a rightholder who appears can have them removed from the next release.

## The case against

- **There is no evidence for any one poet.** For 176 of the 186 the record is a name and a poem. The argument is about the group, and the project's rule so far has asked for something about the person: a death year, a birth year of 1845 or earlier, or a century.
- **Mümtaz may have included people he knew.** He collected in the 1910s and 1920s. A poet who was 30 in 1927 could have died in the 1970s. Nothing shows he did this, but nothing rules it out until the prefaces are read.
- **Many names are bare pen-names** (Zabit, Həmrah, Zaman). They can never be checked against another source, and the same pen-name may belong to a different, later poet elsewhere in the library. For copyright this now helps (see the term for pen-name works); for getting the attribution right it still hurts.
- **An open licence cannot be recalled.** Texts go out as public domain; copies already downloaded stay that way even if an entry is later withdrawn.
- **It loosens the rule.** If a class argument is accepted here, the same argument will be made for the next anthology, where the evidence may be thinner. The 1980s anthology «Deyilən söz yadigardır» is the obvious case, and there it fails: many of its poets were alive when it was compiled.

## Two points of law

- **Term for anonymous and pen-name works: confirmed.** It is counted from publication, not from a death (confirmed by Alex, 2026-12-25; Articles 25 and 26 of the Law on Copyright and Related Rights). What remains a judgement is which of the 185 count as pen-name authors: «Zabit» or «Həmrah» plainly do, «Şəkili Molla Qasım Zakir» gives a real name and falls back on the argument about the group.
- **The folklore law: not checked.** Law 460-IIQ of 16 May 2003 protects "expressions of Azerbaijani folklore" without limit of time, as a kind of right separate from copyright, with a duty to name the source. Whether poems by named village poets count as folklore under it is unclear. If they do, a public-domain or CC0 label may not be the right one even where copyright has run out.

## If accepted

- Set `diedBefore: 1956` in the 185 author files in kitabxana, and add the rows to `dates-found.csv` and `public-domain-found.csv` with confidence `low` and the anthology as source.
- Leave «Adsız el şairləri» as it is until the folk-literature question is settled.
- Say in the dataset card that these 321 works are public domain by inference from the anthology, so a user can drop them (`source` beginning `halle-33543` or `halle-35518`).

## Sources

- Counts: `permissions/dates-found.csv` and kitabxana's author and work files, read on 2026-12-25.
- [Law on Copyright and Related Rights, WIPO Lex](https://www.wipo.int/wipolex/en/legislation/details/9165)
- [Law on Legal Protection of Azerbaijani Folklore Expressions, WIPO Lex](https://www.wipo.int/wipolex/en/legislation/details/5438)

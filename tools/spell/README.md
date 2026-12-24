# Spell-checking dictionary

An Azerbaijani (az_AZ) dictionary for Hunspell, the spell-checker in LibreOffice, Firefox,
Thunderbird and most Linux apps. Built from the corpus's train split; CC0.

```bash
python3 tools/spell/build.py      # → data/spell/az_AZ.dic, az_AZ.aff, wordlist.tsv, stats.json
python3 tools/spell/evaluate.py   # scores it on the test split
python3 tools/spell/package.py    # → data/spell/dist/: .oxt (LibreOffice), .xpi (Firefox, Thunderbird), .zip
```

Azerbaijani adds suffix after suffix, so the dictionary lists the word forms that occur (187,600),
not stems with rules. A form gets in if today's texts use it (parliament, laws, sentences: twice
or more, in two documents or more) or the literature does (three times, in two works, by authors
born in 1880 or later). Older spellings such as «kibi» and «içün» stay out, and so does text typed
without the Azerbaijani letters («ve», «ucun»): a form used less than 1/50 as often as the
commonest spelling of the same letters is left out. Names (a capital 90% of the time) go in
capitalised.

The `.aff` makes the suggestions: the marked letter for an unmarked one («gozel» → «gözəl»), the
usual slips (sh → ş, k ↔ q, h ↔ x, a ↔ ə) and the neighbouring keys of the Azerbaijani keyboard.
`LANG az_AZ` gives Hunspell the Turkic casing of i/İ and ı/I.

On the test split it accepts 99.3% of the words in parliament transcripts, 98.8% in laws and 89.9%
in the literature, which keeps older and poetic forms. Of words with an Azerbaijani letter,
2–7% would still pass typed without it: mostly real words either way («yeni» / «yəni»).

Installing:

- **LibreOffice:** Tools → Extension Manager → Add → the `.oxt`; then set the text language to
  Azerbaijani.
- **Firefox, Thunderbird:** open the `.xpi`; then right-click a text field → Languages → Azerbaijani.
  Firefox only installs it once Mozilla has signed it: submit the `.xpi` at addons.mozilla.org's Developer
  Hub as an add-on distributed «on your own» and publish the signed file it gives back (the one on
  azadbilik.org/orfoqrafiya is signed). Thunderbird takes either.
- **macOS:** the system spell checker does not read it. On macOS 26.6.2 the two files in
  `~/Library/Spelling` are not offered as a language, even after the spelling service restarts. On a
  Mac use Firefox, Thunderbird or LibreOffice.
- **Linux:** copy both into `/usr/share/hunspell`.

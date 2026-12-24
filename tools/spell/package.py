#!/usr/bin/env python3
"""Packages data/spell/az_AZ.{dic,aff} (from build.py) for the places people spell-check:
  az_AZ-azadbilik-<v>.oxt       LibreOffice: Tools → Extension Manager → Add
  az-dictionary-<v>.xpi         Firefox and Thunderbird dictionary add-on
  az_AZ-azadbilik-<v>.zip       the two files with a README, for anything else that reads Hunspell
                                (macOS: copy both into ~/Library/Spelling; Linux: /usr/share/hunspell)
Writes data/spell/dist/.

    python3 tools/spell/package.py [--version 2026.12.23]
"""
import argparse
import datetime
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPELL = ROOT / "data" / "spell"
DIST = SPELL / "dist"

README = """Azerbaijani spelling dictionary (az_AZ) for Hunspell, version {v}
From Azad Bilik: built from the Azad Bilik Korpus (https://huggingface.co/datasets/azadbilik/korpus),
{words} word forms that today's texts and the literature use. It also suggests the marked letter for an
unmarked one: «gozel» → «gözəl».

Licence: CC0 1.0 (public domain dedication). https://creativecommons.org/publicdomain/zero/1.0/
Source and build: https://github.com/azadbilik/korpus/tree/main/tools/spell
Mistakes, missing words: hello@azadbilik.org
"""

DESCRIPTION = """<?xml version="1.0" encoding="UTF-8"?>
<description xmlns="http://openoffice.org/extensions/description/2006" xmlns:d="http://openoffice.org/extensions/description/2006" xmlns:xlink="http://www.w3.org/1999/xlink">
  <identifier value="org.azadbilik.dictionary.az"/>
  <version value="{v}"/>
  <display-name>
    <name lang="az">Azərbaycan dilinin orfoqrafiya lüğəti (Azad Bilik)</name>
    <name lang="en">Azerbaijani spelling dictionary (Azad Bilik)</name>
  </display-name>
  <publisher><name xlink:href="https://azadbilik.org" lang="en">Azad Bilik</name></publisher>
  <platform value="all"/>
  <dependencies><OpenOffice.org-minimal-version value="3.0" d:name="OpenOffice.org 3.0"/></dependencies>
</description>
"""

XCU = """<?xml version="1.0" encoding="UTF-8"?>
<oor:component-data xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" oor:name="Linguistic" oor:package="org.openoffice.Office">
  <node oor:name="ServiceManager">
    <node oor:name="Dictionaries">
      <node oor:name="HunSpellDic_az_AZ_azadbilik" oor:op="fuse">
        <prop oor:name="Locations" oor:type="oor:string-list"><value>%origin%/az_AZ.aff %origin%/az_AZ.dic</value></prop>
        <prop oor:name="Format" oor:type="xs:string"><value>DICT_SPELL</value></prop>
        <prop oor:name="Locales" oor:type="oor:string-list"><value>az-AZ az-Latn-AZ</value></prop>
      </node>
    </node>
  </node>
</oor:component-data>
"""

MANIFEST_XML = """<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="http://openoffice.org/2001/manifest">
  <manifest:file-entry manifest:media-type="application/vnd.sun.star.configuration-data" manifest:full-path="dictionaries.xcu"/>
</manifest:manifest>
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", default=datetime.date.today().strftime("%Y.%m.%d").replace(".0", "."))
    v = ap.parse_args().version
    dic, aff = (SPELL / "az_AZ.dic").read_bytes(), (SPELL / "az_AZ.aff").read_bytes()
    words = json.loads((SPELL / "stats.json").read_text())["words"]
    readme = README.format(v=v, words=f"{words:,}")
    DIST.mkdir(parents=True, exist_ok=True)

    def pack(name, files):
        with zipfile.ZipFile(DIST / name, "w", zipfile.ZIP_DEFLATED) as z:
            for path, data in files.items():
                z.writestr(path, data)
        print(f"{name}: {(DIST / name).stat().st_size / 1e6:.1f} MB")

    pack(f"az_AZ-azadbilik-{v}.oxt", {
        "META-INF/manifest.xml": MANIFEST_XML, "description.xml": DESCRIPTION.format(v=v),
        "dictionaries.xcu": XCU, "az_AZ.dic": dic, "az_AZ.aff": aff, "README.txt": readme,
    })
    gecko = {
        "manifest_version": 2,
        "name": "Azerbaijani spelling dictionary (Azad Bilik)",
        "description": "Azərbaycan dilinin orfoqrafiya lüğəti: built from the open Azad Bilik Korpus; suggests «gözəl» for «gozel».",
        "version": v,
        "homepage_url": "https://github.com/azadbilik/korpus/tree/main/tools/spell",
        "dictionaries": {"az": "dictionaries/az.dic"},
        "browser_specific_settings": {"gecko": {"id": "az-dictionary@azadbilik.org", "strict_min_version": "91.0"}},
    }
    pack(f"az-dictionary-{v}.xpi", {
        "manifest.json": json.dumps(gecko, ensure_ascii=False, indent=2),
        "dictionaries/az.dic": dic, "dictionaries/az.aff": aff, "README.txt": readme,
    })
    pack(f"az_AZ-azadbilik-{v}.zip", {"az_AZ.dic": dic, "az_AZ.aff": aff, "README.txt": readme})


if __name__ == "__main__":
    main()

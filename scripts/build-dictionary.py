"""Builds src-tauri/resources/dictionary-fr.zip, the French dictionary of the Dictionary tab, from the data of Grammalecte (https://grammalecte.net/).

Run by hand when the data is updated (the program itself never touches the network):

    python scripts/build-dictionary.py <folder of the sources>

The folder holds the two archives of grammalecte.net, extracted: `lexique/lexique-grammalecte-fr-v7.7.txt` (Lexique des formes fléchies, MPL 2.0) and
`thesaurus/thes_fr.json` (Dictionnaire des synonymes myThes de Frédéric Labbé, LGPL 2.1 or later). The result is a zip with:

  forms.tsv     one line per form: form, lemma, tags, index of frequency (0 to 9), variant of the spelling ("" for all, "R" the rectified spelling of 1990, ...)
  synonyms.tsv  one line per group of synonyms: word, category, the synonyms separated by "|"
  LICENSES.txt  the credits and licences of the two sources
"""

import json
import sys
import zipfile
from pathlib import Path

LICENSES = """The French dictionary of PersonalVision is made of data of the Grammalecte project (https://grammalecte.net/):

- Lexique des formes fléchies du français (Dicollecte), version 7.7, by Olivier R. -- licence MPL 2.0 (https://www.mozilla.org/MPL/2.0/).
  The lines of forms.tsv are taken from it (the columns kept are the form, the lemma, the tags, the index of frequency and the variant of the spelling).
- Dictionnaire des synonymes myThes, version 3.0 of the thesaurus, by Frédéric Labbé, completed by Laurent Godard (Indesko) and by Dicollecte --
  licence LGPL 2.1 or later (https://www.gnu.org/licenses/lgpl-2.1.html). synonyms.tsv is a conversion of it, which stays under that licence.
"""


def forms(path: Path) -> list[str]:
    seen: set[str] = set()
    rows: list[tuple[str, str, str, str, str]] = []
    header = None
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.startswith("id\tfid"):
                header = line.rstrip("\n").split("\t")
                continue
            if header is None:
                continue
            p = line.rstrip("\n").split("\t")
            if len(p) < len(header) - 1 or not p[0].isdigit():
                continue
            form, lemma, tags, sub, index = p[2], p[3], p[4], p[10], p[-1]
            words = tags.split()
            if "err" in words or not form or not lemma:
                continue  # (an elision that is not finished: "qu", "jusqu")
            if words and words[0].startswith("v") and "_" in words[0]:
                words[0] = words[0][:2]  # (the group of the verb: v1, v2, v3)
            tags = " ".join(w.rstrip("!") for w in words)
            variant = "" if sub.startswith("*") else sub.split("/")[0]
            row = (form, lemma, tags, index, variant)
            key = "\t".join(row)
            if key in seen:
                continue
            seen.add(key)
            rows.append(row)
    rows.sort(key=lambda r: (r[1], r[2], r[0]))
    return ["\t".join(r) for r in rows]


def synonyms(path: Path) -> list[str]:
    data = json.loads(path.read_text(encoding="utf-8"))
    lines = []
    for word in sorted(data):
        for category, words in data[word]:
            category = category.strip("()").strip()
            lines.append(f"{word}\t{category}\t{'|'.join(words)}")
    return lines


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sources = Path(sys.argv[1])
    out = Path(__file__).resolve().parent.parent / "src-tauri" / "resources" / "dictionary-fr.zip"
    out.parent.mkdir(parents=True, exist_ok=True)
    f_lines = forms(sources / "lexique" / "lexique-grammalecte-fr-v7.7.txt")
    s_lines = synonyms(sources / "thesaurus" / "thes_fr.json")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        z.writestr("forms.tsv", "\n".join(f_lines) + "\n")
        z.writestr("synonyms.tsv", "\n".join(s_lines) + "\n")
        z.writestr("LICENSES.txt", LICENSES)
    print(f"{len(f_lines)} forms, {len(s_lines)} groups of synonyms, {out.stat().st_size / 1e6:.1f} MB: {out}")


if __name__ == "__main__":
    main()

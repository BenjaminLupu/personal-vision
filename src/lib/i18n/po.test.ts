import { describe, expect, it } from "vitest";
import { parsePo } from "./po";

const PO = `# a comment
msgid ""
msgstr ""
"Language: en\n"

msgid "Fermer"
msgstr "Close"

#, fuzzy
msgid "Ouvrir"
msgstr "Open (to check)"

msgid "Une longue phrase "
"sur deux lignes."
msgstr "A long sentence "
"on two lines."

msgid "{n} modification"
msgid_plural "{n} modifications"
msgstr[0] "{n} change"
msgstr[1] "{n} changes"

msgid "Avec \\"guillemets\\" et\\nretour"
msgstr "With \\"quotes\\" and\\nbreak"

msgid "Pas traduit"
msgstr ""
`;

describe("the catalog of a language", () => {
  const catalog = parsePo(PO);

  it("reads texts, plurals, continued lines and escapes", () => {
    expect(catalog.get("Fermer")?.forms).toEqual(["Close"]);
    expect(catalog.get("Une longue phrase sur deux lignes.")?.forms).toEqual(["A long sentence on two lines."]);
    expect(catalog.get("{n} modification")).toEqual({ plural: "{n} modifications", forms: ["{n} change", "{n} changes"] });
    expect(catalog.get('Avec "guillemets" et\nretour')?.forms).toEqual(['With "quotes" and\nbreak']);
  });

  it("leaves out the header, what is marked fuzzy and what is not translated", () => {
    expect(catalog.has("")).toBe(false);
    expect(catalog.has("Ouvrir")).toBe(false);
    expect(catalog.has("Pas traduit")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { parseChapter } from "$lib/project/markdown";
import { DEFAULT_NUMBERING } from "$lib/project/styles";
import { buildImport, tidyRuns, type DocxModel, type DocxPara } from "./docx";

const run = (text: string, em = false) => ({ text, em, strong: false });
const call = (note: string) => ({ text: "", em: false, strong: false, note });
const model = (paragraphs: DocxPara[], notes: DocxModel["notes"]): DocxModel => ({
  language: "fr-FR",
  paragraphs,
  notes,
  styles: [],
  ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: 0, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 }
});

describe("the notes of a Word document", () => {
  const book = model(
    [
      { styles: ["heading 1"], runs: [run("Un chapitre")] },
      { styles: ["heading 2"], runs: [run("Une scène")] },
      { styles: [], runs: [run("Il partit"), call("2"), run(" sans un mot"), call("3"), run(".")] },
      { styles: [], runs: [call("e1"), run(" Fin.")] },
      { styles: [], runs: [run("Une note perdue"), call("9"), run(".")] } // its note is not in the document
    ],
    {
      "2": [{ styles: [], runs: [run(" Voir "), run("ailleurs", true)] }, { styles: [], runs: [run("Second paragraphe.")] }],
      "3": [{ styles: [], runs: [run("Une autre.")] }],
      e1: [{ styles: [], runs: [run(" Note de fin.")] }]
    }
  );
  const r = buildImport(book, { interfaceLanguage: "fr" })!;
  const parsed = parseChapter(r.files[0].text, DEFAULT_NUMBERING);

  it("are calls in the text and notes at the end of the scene, the endnotes too", () => {
    expect(parsed.scenes[0].paragraphs).toEqual(["Il partit[^n2] sans un mot[^n3].", "[^ne1] Fin.", "Une note perdue."]);
    expect(parsed.scenes[0].notes).toEqual([
      { label: "n2", paragraphs: ["Voir *ailleurs*", "Second paragraphe."] },
      { label: "n3", paragraphs: ["Une autre."] },
      { label: "ne1", paragraphs: ["Note de fin."] }
    ]);
    expect(r.counts.notes).toBe(3);
  });

  it("keep their call, wherever the text is: in a raw text, before the first chapter", () => {
    const lead = buildImport(
      model(
        [
          { styles: [], runs: [run("Avant."), call("1")] },
          { styles: ["heading 1"], runs: [run("Chapitre")] },
          { styles: [], runs: [run("Dedans."), call("2")] }
        ],
        { "1": [{ styles: [], runs: [run("Première.")] }], "2": [{ styles: [], runs: [run("Seconde.")] }] }
      ),
      { interfaceLanguage: "fr" }
    )!;
    const first = parseChapter(lead.files[0].text, DEFAULT_NUMBERING);
    expect(first.raw).toBe(true);
    expect(first.scenes[0].notes).toEqual([{ label: "n1", paragraphs: ["Première."] }]);
    const second = parseChapter(lead.files[1].text, DEFAULT_NUMBERING);
    expect(second.scenes[0].kind).toBe("raw"); // (the text of a chapter before its first scene)
    expect(second.scenes[0].notes).toEqual([{ label: "n2", paragraphs: ["Seconde."] }]);
  });

  it("do not disturb the spaces around a call", () => {
    expect(tidyRuns([run("mot "), call("1"), run("  suite  ")]).map((x) => x.note ?? x.text)).toEqual(["mot ", "1", " suite"]); // (the space after the call stays, doubled spaces and the end go)
  });
});

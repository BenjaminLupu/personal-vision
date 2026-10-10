import { describe, expect, it } from "vitest";
import { parseChapter } from "$lib/project/markdown";
import { DEFAULT_NUMBERING } from "$lib/project/styles";
import { buildImport, type DocxModel, type DocxPara } from "./docx";
import { parseStyleMap } from "./styleMap";
import { reportMarkdown, type ImportReport } from "./report";

const run = (text: string) => ({ text, em: false, strong: false });
const para = (styles: string[], text: string): DocxPara => ({ styles, runs: text ? [run(text)] : [] });
const model = (paragraphs: DocxPara[]): DocxModel => ({
  language: "fr-FR",
  paragraphs,
  notes: {},
  styles: [],
  ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: 0, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 }
});

// the convention of the template of the author: a numbered chapter paragraph that is empty ("Chapitre", based on "Titre 1"),
// then, when the chapter has a title, a line "Titre 1" with it
const book = () =>
  model([
    para(["Title"], "Mon roman"),
    para(["Chapitre", "Titre1", "Normal"], ""),
    para(["Scene", "Titre2", "Normal"], "La nuit"),
    para(["Normal"], "Il dit non."),
    para(["Chapitre", "Titre1", "Normal"], ""),
    para(["Titre1", "Normal"], "Le grand départ"),
    para(["Scene", "Titre2", "Normal"], "Le quai"),
    para(["Normal"], "Elle partit."),
    para(["Chapitre", "Titre1", "Normal"], ""),
    para(["Scene", "Titre2", "Normal"], "Sans titre de chapitre"),
    para(["Normal"], "Fin.")
  ]);

describe("the title of a chapter on a line of its own", () => {
  const names = (r: NonNullable<ReturnType<typeof buildImport>>) => r.files.map((f) => parseChapter(f.text, DEFAULT_NUMBERING).name);

  it("is the title of the empty chapter paragraph that comes just before it (no styles named: Word's headings)", () => {
    const r = buildImport(book(), { interfaceLanguage: "fr" })!;
    expect(r.counts.chapters).toBe(3);
    expect(names(r)).toEqual(["…", "Le grand départ", "…"]);
    expect(r.report.titlesJoined).toBe(1);
  });

  it("is the text of the chapter paragraph itself, as the export writes it with a template (the style gives the number)", () => {
    const b = model([para(["Title"], "Mon roman"), para(["Chapitre", "Titre1", "Normal"], "Le port"), para(["Scene", "Titre2", "Normal"], "La nuit"), para(["Normal"], "Il dit non.")]);
    const r = buildImport(b, { interfaceLanguage: "fr" })!;
    expect(names(r)).toEqual(["Le port"]);
    expect(r.report.titlesJoined).toBe(0);
  });

  it("is named by the file of correspondence: that style is a title of a chapter, and in no other place it is text", () => {
    const { map } = parseStyleMap(`chapter: ["Chapitre"]\nchapter-title: ["Titre 1"]\nscene: ["Scène"]\n`);
    expect(map.chapterTitle).toEqual(["Titre 1"]);
    const b = book();
    b.paragraphs[5].styles = ["Titre1"]; // (the title line)
    b.paragraphs[2].styles = ["Scène"];
    b.paragraphs[6].styles = ["Scène"];
    b.paragraphs[9].styles = ["Scène"];
    // a title line that is not after an empty chapter is text
    b.paragraphs.splice(3, 0, para(["Titre1"], "Une ligne perdue"));
    const r = buildImport(b, { interfaceLanguage: "fr", styleMap: map })!;
    expect(names(r)).toEqual(["…", "Le grand départ", "…"]);
    const first = parseChapter(r.files[0].text, DEFAULT_NUMBERING);
    expect(first.scenes[0].paragraphs).toContain("Une ligne perdue");
  });

  it("is told in the report of the import", () => {
    const r = buildImport(book(), { interfaceLanguage: "fr" })!;
    const report: ImportReport = { ...r.report, source: "x.docx", styleMapFile: null, problems: [] };
    expect(reportMarkdown(report)).toMatch(/1 (chapter title|titre de chapitre)/);
  });
});

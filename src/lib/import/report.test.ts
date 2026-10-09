import { describe, expect, it } from "vitest";
import { buildImport, type DocxModel, type DocxPara } from "./docx";
import { reportMarkdown, reportSummary, type ImportReport } from "./report";
import { parseStyleMap } from "./styleMap";

const run = (text: string) => ({ text, em: false, strong: false });
const call = (note: string) => ({ text: "", em: false, strong: false, note });
const para = (text: string, ...styles: string[]): DocxPara => ({ styles, runs: text ? [run(text)] : [] });

const model: DocxModel = {
  language: "fr-FR",
  paragraphs: [
    para("Le livre", "Title"),
    para("Chapitre 1 – Le port", "heading 1"),
    para("Un titre de scène", "heading 2"),
    { styles: [], runs: [run("Texte"), call("2"), call("9")] }, // the note 9 is not in the document
    para("", "Séparateur"),
    para("Une réplique mal stylée", "Séparateur"),
    para("Un intertitre", "heading 3"),
    { styles: ["Titre avec note", "heading 1"], runs: [run("Un autre chapitre"), call("2")] }
  ],
  notes: { "2": [{ styles: [], runs: [run("La note.")] }] },
  styles: [],
  ignored: { images: 1, tables: 2, list_paragraphs: 3, toc_paragraphs: 0, comments: 182, footnotes: 2, endnotes: 0, insertions: 637, deletions: 311, headers_and_footers: 6 }
};

describe("the report of an import", () => {
  const { map } = parseStyleMap('asterism: ["Séparateur"]\nscene: ["heading 2", "Titre 4"]');
  const result = buildImport(model, { interfaceLanguage: "fr", styleMap: map })!;
  const report: ImportReport = { ...result.report, source: "livre.docx", styleMapFile: "styles.yaml", problems: ["“chapters” is not a role"] };

  it("counts what was made, and what was met on the way", () => {
    expect(report.counts).toMatchObject({ chapters: 2, scenes: 2, asterisms: 1, notes: 1 }); // (what follows an asterism is a scene)
    expect(report.asterismsWithText).toBe(1);
    expect(report.numbersRemoved).toBe(1);
    expect(report.notesLost).toBe(2); // the call without note, and the one in a title
    expect(report.notFound).toEqual(["Titre 4"]);
    expect(report.styles.find((s) => s.name === "heading 3")).toEqual({ name: "heading 3", count: 1, role: "text" });
    expect(report.styles.find((s) => s.name === "Séparateur")).toEqual({ name: "Séparateur", count: 2, role: "asterism" });
    expect(report.styles.find((s) => s.name === "Title")?.role).toBe("title");
  });

  it("is told in a window: short, with what was left aside and what to look at", () => {
    const text = reportSummary(report);
    expect(text).toContain("« livre.docx » est maintenant un nouveau projet : 2 chapitres, 2 scènes, 1 astérisme, 1 note de bas de page.");
    expect(text).not.toContain("0 texte brut");
    expect(text).toContain("Laissé de côté : 182 commentaires, 2 tableaux, 1 image ou dessin, 3 paragraphes de listes numérotées");
    expect(text).toContain("Les modifications suivies ont été acceptées");
    expect(text).toContain("• 1 paragraphe dans le style de l’astérisme a du texte");
    expect(text).toContain("• Styles du fichier de correspondance que le document n’a pas : “Titre 4”.");
    expect(text).toContain("Dans le fichier de correspondance : “chapters” is not a role");
    expect(text).toContain("resources/import.md");
  });

  it("is kept in the project, with the styles of the document", () => {
    const text = reportMarkdown(report);
    expect(text).toMatch(/^# Rapport d’import/);
    expect(text).toContain("Document : livre.docx");
    expect(text).toContain("Fichier de correspondance : styles.yaml");
    expect(text).toContain("## Styles du document");
    expect(text).toContain("| Séparateur | 2 | astérisme |");
    expect(text).toContain("| heading 3 | 1 | texte |");
    expect(text).toContain("637 insertions, 311 suppressions");
  });

  it("says nothing was left aside when it was not", () => {
    const quiet = buildImport({ ...model, ignored: { ...model.ignored, images: 0, tables: 0, list_paragraphs: 0, comments: 0, insertions: 0, deletions: 0, headers_and_footers: 0 } }, { interfaceLanguage: "fr" })!;
    const text = reportMarkdown({ ...quiet.report, source: "a.docx", styleMapFile: null, problems: [] });
    expect(text).toContain("## Laissé de côté\n\nRien.");
    expect(text).toContain("Pas de fichier de correspondance");
  });
});

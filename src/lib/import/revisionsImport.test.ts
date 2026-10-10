import { describe, expect, it } from "vitest";
import { parseChapter } from "$lib/project/markdown";
import { DEFAULT_NUMBERING } from "$lib/project/styles";
import { applyChange, locate } from "$lib/exchange/locate";
import { blockText } from "$lib/search/engine";
import { buildImportWithRevisions, hasRevisions, tidyRevisionRuns, withoutRevisions } from "./revisionsImport";
import type { DocxModel, DocxPara, DocxRun } from "./docx";
import type { ProjectChapter } from "./revisions";

const keep = (text: string, em = false): DocxRun => ({ text, em, strong: false });
const del = (text: string): DocxRun => ({ text, em: false, strong: false, rev: { kind: "del", author: "Marie", date: "2026-10-01T10:00:00Z" } });
const ins = (text: string, em = false): DocxRun => ({ text, em, strong: false, rev: { kind: "ins", author: "Paul", date: "2026-10-02T09:00:00Z" } });
const call = (note: string, rev?: "ins" | "del"): DocxRun => ({ text: "", em: false, strong: false, note, ...(rev ? { rev: { kind: rev, author: "Paul", date: "2026-10-02T09:00:00Z" } } : {}) });
const para = (styles: string[], runs: DocxRun[], mark_rev?: "ins" | "del"): DocxPara => ({ styles, runs, ...(mark_rev ? { mark_rev } : {}) });
const text = (...runs: DocxRun[]) => para(["Normal"], runs);
const model = (paragraphs: DocxPara[], notes: DocxModel["notes"] = {}): DocxModel => ({
  language: "fr-FR",
  paragraphs,
  notes,
  styles: [],
  ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: 0, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 }
});

/** The scenes of the imported project, as the search sees them. */
function projectOf(r: NonNullable<ReturnType<typeof buildImportWithRevisions>>): ProjectChapter[] {
  return r.result.files.map((f, i) => {
    const c = parseChapter(f.text, DEFAULT_NUMBERING);
    return { id: `c${i}`, name: c.name, filename: f.filename, unloaded: false as const, scenes: c.scenes.map((s, j) => ({ id: `c${i}s${j}`, title: s.title, kind: s.kind, paragraphs: [...s.paragraphs], notes: s.notes })) };
  });
}

/** What the scenes say once every proposal is accepted, one after the other (each found again in the text as it is then). */
function acceptAll(chapters: ProjectChapter[], changes: { id: string }[]): string[][] {
  let current = chapters;
  for (const change of changes as Parameters<typeof locate>[1][]) {
    const found = locate(current, change);
    expect(found.ok, found.ok ? "" : found.reason).toBe(true);
    if (!found.ok) continue;
    current = current.map((c) => ({ ...c, scenes: c.scenes.map((s) => (s.id === found.place.sceneId ? { ...s, paragraphs: applyChange(s.paragraphs, found.place, change) } : s)) }));
  }
  return current.flatMap((c) => c.scenes.map((s) => s.paragraphs.map((p) => blockText(p))));
}

describe("the document as it was before its tracked changes", () => {
  it("leaves out what was put in, takes back what was taken out, and runs a paragraph whose mark was added into the next", () => {
    const m = model([
      text(keep("Il dit "), del("non"), ins("oui"), keep(".")),
      text(keep("Début, ")), // (its mark was added: the break was not there)
      text(ins("neuf. "), keep("fin.")),
      text(ins("Un paragraphe entier."))
    ]);
    m.paragraphs[1].mark_rev = "ins";
    m.paragraphs[3].mark_rev = "ins";
    const before = withoutRevisions(m);
    expect(before.paragraphs.map((p) => p.runs.map((r) => r.text).join(""))).toEqual(["Il dit non.", "Début, fin."]);
    expect(before.paragraphs.every((p) => p.runs.every((r) => !r.rev))).toBe(true);
    expect(hasRevisions(m)).toBe(true);
    expect(hasRevisions(before)).toBe(false);
  });

  it("tidies the spaces as the text was, and gives a trailing space to the text that follows it", () => {
    const tidied = tidyRevisionRuns([keep(" Elle  sourit. "), ins("Puis rien.")]);
    expect(tidied.map((r) => r.text)).toEqual(["Elle sourit.", " Puis rien."]);
    expect(tidyRevisionRuns([keep("Fin. "), del("  vieux")]).map((r) => r.text)).toEqual(["Fin. ", "vieux"]);
  });
});

describe("a Word document with tracked changes, imported as a project", () => {
  const book = () =>
    model([
      para(["Title"], [keep("Mon roman")]),
      para(["Heading 1"], [keep("Chapitre 1 – "), del("Le port"), ins("Le grand port")]),
      para(["Heading 2"], [keep("La nuit")]),
      text(keep("Il dit "), del("non"), ins("oui"), keep(".")),
      text(keep("Elle  sourit. "), ins("Puis rien.")),
      text(keep("Le vent tourna.")),
      para(["Normal"], [del("Plus rien.")], "del"),
      text(keep("Fin de la nuit.")),
      para(["Normal"], [keep("Après.")], "ins"),
      text(ins("Un paragraphe de plus."))
    ]);

  it("makes the text of the project the text before the changes", () => {
    const made = buildImportWithRevisions(book(), { interfaceLanguage: "fr" })!;
    expect(made.result.projectTitle).toBe("Mon roman");
    const chapters = projectOf(made);
    expect(chapters[0].name).toBe("Le port");
    expect(chapters[0].scenes[0].paragraphs).toEqual(["Il dit non.", "Elle sourit.", "Le vent tourna.", "Plus rien.", "Fin de la nuit.", "Après."]);
  });

  it("makes a proposal of each change, from its author, with the title of the chapter among them", () => {
    const made = buildImportWithRevisions(book(), { interfaceLanguage: "fr" })!;
    const { changes, report } = made.revisions!;
    expect(report).toMatchObject({ ambiguous: 0, unmatched: 0, differs: 0 });
    const summary = changes.map((c) => (c.title ? `${c.title}: ${c.before} → ${c.after}` : c.paragraphs ? `¶ ${c.before || "∅"} → ${c.after || "∅"}` : `${c.before || "∅"} → ${c.after || "∅"}`));
    expect(summary).toEqual(expect.arrayContaining(["chapter: Le port → Le grand port", "non → oui", "∅ →  Puis rien.", "¶ Plus rien. → ∅", "¶ ∅ → Un paragraphe de plus."]));
    expect(changes.find((c) => c.before === "non")).toMatchObject({ by: "Marie", kind: "modification" });
    expect(changes.find((c) => c.after === " Puis rien.")).toMatchObject({ by: "Paul", kind: "addition" });
    expect(changes.every((c) => c.id.startsWith("w"))).toBe(true);
  });

  it("gives the text that the document had once every change is accepted", () => {
    const made = buildImportWithRevisions(book(), { interfaceLanguage: "fr" })!;
    const scenes = acceptAll(projectOf(made), made.revisions!.changes.filter((c) => !c.title));
    expect(scenes[0]).toEqual(["Il dit oui.", "Elle sourit. Puis rien.", "Le vent tourna.", "Fin de la nuit.", "Après.", "Un paragraphe de plus."]);
  });

  it("is the same project, and no proposal, for a document without changes", () => {
    const plain = model([para(["Heading 1"], [keep("Le port")]), para(["Heading 2"], [keep("La nuit")]), text(keep("Il dit non."))]);
    const made = buildImportWithRevisions(plain, { interfaceLanguage: "fr" })!;
    expect(made.revisions).toBeNull();
    expect(made.result.counts).toMatchObject({ chapters: 1, scenes: 1 });
  });

  it("has the changes of a footnote, found by its number in the document", () => {
    const m = model(
      [para(["Heading 1"], [keep("Le port")]), para(["Heading 2"], [keep("La nuit")]), text(keep("Il partit"), call("5"), keep(" sans un mot.")), text(keep("Ailleurs"), call("6"), keep("."))],
      {
        "5": [text(keep(" Voir "), del("ici"), ins("là"), keep("."))],
        "6": [text(keep(" Une autre."))]
      }
    );
    const made = buildImportWithRevisions(m, { interfaceLanguage: "fr" })!;
    const { changes } = made.revisions!;
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ before: "ici", after: "là", by: "Marie" });
    const found = locate(projectOf(made), changes[0]);
    expect(found.ok && found.place.note).toBe("n5");
  });

  it("has a note that the reader put in, with the text of its note", () => {
    const m = model(
      [para(["Heading 1"], [keep("Le port")]), para(["Heading 2"], [keep("La nuit")]), text(keep("Il partit"), call("7", "ins"), keep(" sans un mot."))],
      { "7": [text(ins(" Voir plus loin."))] }
    );
    const made = buildImportWithRevisions(m, { interfaceLanguage: "fr" })!;
    const { changes } = made.revisions!;
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ call: "add", after: "Voir plus loin.", by: "Paul" });
  });
});

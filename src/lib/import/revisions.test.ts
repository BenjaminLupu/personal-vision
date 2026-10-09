import { describe, expect, it } from "vitest";
import { alignParagraphs, buildRevisions, type ProjectChapter } from "./revisions";
import { buildExport } from "$lib/export/docx";
import { applyChange, locate } from "$lib/exchange/locate";
import { blockText } from "$lib/search/engine";
import { DEFAULT_NUMBERING } from "$lib/project/styles";
import type { DocxModel, DocxPara, DocxRun } from "./docx";

const MARIE = { author: "Marie", date: "2026-10-01T10:00:00Z" };
const keep = (text: string, em = false): DocxRun => ({ text, em, strong: false });
const del = (text: string): DocxRun => ({ text, em: false, strong: false, rev: { kind: "del", ...MARIE } });
const ins = (text: string, em = false): DocxRun => ({ text, em, strong: false, rev: { kind: "ins", author: "Paul", date: "2026-10-02T09:00:00Z" } });

/** A small novel: two chapters, three scenes. */
const project = (): ProjectChapter[] => [
  {
    id: "c0",
    name: "c0",
    filename: "01-a.md",
    unloaded: false,
    scenes: [
      { id: "s0", title: "Le port", paragraphs: ["Il dit non sans regarder la mer.", "Le vent tourna avant midi.", "Il dit non sans regarder la mer."] },
      { id: "s1", title: "La lettre", paragraphs: ["Elle lut la lettre deux fois, puis la brûla.", "Plus rien."] }
    ]
  },
  { id: "c1", name: "c1", filename: "02-b.md", unloaded: false, scenes: [{ id: "s2", title: "Le retour", paragraphs: ["Ils rentrèrent tard."] }] }
];

const exportOf = (chapters: ProjectChapter[]) =>
  buildExport({ projectTitle: "", numbering: DEFAULT_NUMBERING, chapterTitles: true, noChapters: false, chapters: chapters.map((c) => ({ name: c.id, scenes: c.scenes })) });

/** The document that comes back: the paragraphs of the export, with the runs of some of them replaced by tracked ones. */
function returned(chapters: ProjectChapter[], changed: Record<string, DocxRun[]>, extra: Partial<DocxPara>[] = []): DocxModel {
  const blocks = exportOf(chapters).blocks;
  const paragraphs: DocxPara[] = blocks.map((b) => {
    const text = b.runs.map((r) => r.text).join("");
    return { styles: [b.style], runs: changed[text] ?? b.runs.map((r) => keep(r.text)) };
  });
  return {
    language: "fr-FR",
    paragraphs: [...paragraphs, ...(extra as DocxPara[])],
    notes: {},
    styles: [],
    ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: 0, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 }
  };
}

/** The text of a paragraph once the changes are accepted. */
const accepted = (runs: DocxRun[]) => runs.filter((r) => r.rev?.kind !== "del").map((r) => r.text).join("");

describe("putting two lists of paragraphs side by side", () => {
  it("pairs the paragraphs that are the same, in order, and leaves out what is not in the other", () => {
    expect(alignParagraphs(["a", "b", "c"], ["a", "b", "c"])).toEqual([0, 1, 2]);
    expect(alignParagraphs(["a", "x", "c"], ["a", "b", "c"])).toEqual([0, -1, 2]);
    expect(alignParagraphs(["a", "b", "c", "d"], ["a", "c", "d"])).toEqual([0, -1, 1, 2]);
    expect(alignParagraphs(["a", "b"], ["a", "q", "r", "b"])).toEqual([0, 3]);
    expect(alignParagraphs([], ["a"])).toEqual([]);
  });

  it("pairs repeated paragraphs by their order", () => {
    expect(alignParagraphs(["", "a", "", "b"], ["", "a", "", "b"])).toEqual([0, 1, 2, 3]);
    expect(alignParagraphs(["x", "", "y", "", "z"], ["x", "", "y", "z"])).toEqual([0, 1, 2, -1, 3]);
  });
});

describe("the tracked changes of a Word document, as proposals", () => {
  it("makes a deletion, an addition and a modification, with who and when", () => {
    const chapters = project();
    const model = returned(chapters, {
      "Le vent tourna avant midi.": [keep("Le vent tourna "), del("avant midi"), keep(".")],
      "Plus rien.": [keep("Plus rien"), ins(" du tout"), keep(".")],
      "Ils rentrèrent tard.": [keep("Ils "), del("rentrèrent"), ins("revinrent"), keep(" tard.")]
    });
    const { changes, report } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes.map((c) => [c.kind, c.scene, c.before, c.after])).toEqual([
      ["deletion", "-1- Le port", "avant midi", ""],
      ["addition", "-2- La lettre", "", " du tout"],
      ["modification", "-3- Le retour", "rentrèrent", "revinrent"]
    ]);
    expect(changes[0]).toMatchObject({ file: "01-a.md", by: "Marie", at: "2026-10-01T10:00:00Z" });
    // the identity comes from what the change says: the same document read twice gives the same changes, and each has its own
    expect(changes[0].id).toMatch(/^w[0-9a-f]{16}$/);
    expect(new Set(changes.map((c) => c.id)).size).toBe(3);
    expect(buildRevisions(model, exportOf(chapters), chapters).changes.map((c) => c.id)).toEqual(changes.map((c) => c.id));
    expect(changes[1]).toMatchObject({ by: "Paul", at: "2026-10-02T09:00:00Z" });
    expect(report).toMatchObject({ deletions: 1, additions: 1, modifications: 1, ambiguous: 0, unmatched: 0, differs: 0 });
  });

  it("finds each proposal again in the project, exactly where the change was", () => {
    const chapters = project();
    const model = returned(chapters, { "Le vent tourna avant midi.": [keep("Le vent tourna "), del("avant midi"), keep(".")] });
    const { changes } = buildRevisions(model, exportOf(chapters), chapters);
    const found = locate(chapters, changes[0]);
    expect(found).toMatchObject({ ok: true, place: { sceneId: "s0", block: 1 } });
  });

  it("tells apart two paragraphs that are the same by the context it chooses", () => {
    const chapters = project(); // the first and the third paragraphs of the first scene are the same
    const model = returned(chapters, {});
    // the change is in the third one only: the changes are given with the paragraph they belong to (it is the third block)
    const blocks = exportOf(chapters).blocks;
    const third = model.paragraphs.findLastIndex((p) => p.runs.map((r) => r.text).join("") === "Il dit non sans regarder la mer.");
    expect(blocks[third].at).toEqual({ chapter: 0, scene: 0, paragraph: 2 });
    model.paragraphs[third].runs = [keep("Il dit "), del("non"), ins("oui"), keep(" sans regarder la mer.")];
    const { changes, report } = buildRevisions(model, exportOf(chapters), chapters);
    // the same words are at the start of the scene: only the whole paragraph cannot tell, so it is not guessed
    expect(changes.length + report.ambiguous).toBe(1);
  });

  it("keeps the changes of one paragraph apart: accepting one does not make the next obsolete", () => {
    const chapters = project();
    const runs = [keep("Elle "), del("lut"), ins("relut"), keep(" la lettre "), del("deux fois"), ins("trois fois"), keep(", puis "), del("la brûla"), keep(".")];
    const model = returned(chapters, { "Elle lut la lettre deux fois, puis la brûla.": runs });
    const { changes, report } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes).toHaveLength(3);
    expect(report.modifications + report.deletions).toBe(3);
    // accepting them one after the other, each found again, gives the text of the reader
    let paragraphs = [...chapters[0].scenes[1].paragraphs];
    for (const change of changes) {
      const scene = { ...chapters[0].scenes[1], paragraphs };
      const found = locate([{ ...chapters[0], scenes: [scene] }], change);
      expect(found.ok).toBe(true);
      if (found.ok) paragraphs = applyChange(paragraphs, found.place, change);
    }
    expect(blockText(paragraphs[0])).toBe(accepted(runs));
  });

  it("takes in the next change when a passage cannot be told from another one alone", () => {
    const chapters: ProjectChapter[] = [{ id: "c", filename: "01-a.md", unloaded: false, scenes: [{ id: "s", title: "Un", paragraphs: ["aa bb aa bb aa."] }] }];
    const runs = [del("aa"), ins("AA"), keep(" bb aa bb "), del("aa"), ins("ZZ"), keep(".")];
    const model = returned(chapters, { "aa bb aa bb aa.": runs });
    const { changes } = buildRevisions(model, exportOf(chapters), chapters);
    // each change taken alone is in several places; together, with the text between, the passage is found once
    expect(changes.length).toBeGreaterThan(0);
    for (const c of changes) expect(locate(chapters, c).ok).toBe(true);
  });

  it("keeps the emphasis of the inserted text, and writes the characters of the text that mean something in Markdown", () => {
    const chapters: ProjectChapter[] = [{ id: "c", filename: "01-a.md", unloaded: false, scenes: [{ id: "s", title: "Un", paragraphs: ["Il lut 2 * 3 dans le livre."] }] }];
    const model = returned(chapters, { "Il lut 2 * 3 dans le livre.": [keep("Il lut 2 * "), del("3"), ins("4"), keep(" dans le "), del("livre"), ins("Journal", true), keep(".")] });
    const { changes } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes.map((c) => [c.before, c.after])).toEqual([["3", "4"], ["livre", "*Journal*"]]);
    expect(changes[0].aroundBefore).toContain("\*"); // escaped: the file reads it as Markdown
    for (const c of changes) expect(locate(chapters, c).ok).toBe(true);
  });

  it("counts what it does not read: titles, paragraphs added or split, formatting, and a document that is not this project's", () => {
    const chapters = project();
    const model = returned(
      chapters,
      {
        "Chapitre 1 – c0": [del("Chapitre 1"), ins("Chapitre 9"), keep(" – c0")], // (the number of a chapter is the application's)
        "Ils rentrèrent tard.": [keep("Ils rentrèrent "), ins("très "), keep("tard.")]
      },
      [{ styles: ["Normal"], runs: [ins("Un paragraphe ajouté.")], mark_rev: "ins" }, { styles: ["Normal"], runs: [keep("Et celui-ci.")] }]
    );
    model.ignored.format_changes = 2;
    const { changes, report } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes.map((c) => c.after)).toEqual(["très ", "Un paragraphe ajouté."]);
    expect(report).toMatchObject({ inTitles: 1, structural: 0, formatting: 2, additions: 2 }); // (the paragraph added at the end of the last scene is an addition of whole paragraphs)
    // a paragraph the project does not have
    const stranger = returned(chapters, {});
    stranger.paragraphs.push({ styles: ["Normal"], runs: [keep("Autre "), ins("chose")] });
    expect(buildRevisions(stranger, exportOf(chapters), chapters).report.unmatched).toBe(1);
  });

  it("reads a change in a raw text, which is named `[raw n]` since it has no title", () => {
    const chapters: ProjectChapter[] = [{ id: "c", filename: "01-a.md", unloaded: false, scenes: [{ id: "s", title: "", kind: "raw", paragraphs: ["Un texte à ranger."] }, { id: "s2", title: "Une", paragraphs: ["Autre."] }, { id: "s3", title: "", kind: "raw", paragraphs: ["Un second texte."] }] }];
    const model = returned(chapters, { "Un texte à ranger.": [keep("Un texte "), del("à ranger"), ins("rangé"), keep(".")], "Un second texte.": [keep("Un second "), del("texte"), ins("bloc"), keep(".")] });
    const { changes, report } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes.map((c) => [c.scene, c.before, c.after])).toEqual([["[raw 1]", "à ranger", "rangé"], ["[raw 2]", "texte", "bloc"]]);
    expect(report.inRawTexts).toBe(0);
    for (const c of changes) expect(locate(chapters, c).ok).toBe(true);
  });
});

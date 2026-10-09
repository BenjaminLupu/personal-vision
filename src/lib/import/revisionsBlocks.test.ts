import { describe, expect, it } from "vitest";
import { buildRevisions, type ProjectChapter } from "./revisions";
import { buildExport } from "$lib/export/docx";
import { applyChange, blocksOf, locate } from "$lib/exchange/locate";
import { parseBatch, serializeBatch } from "$lib/exchange/format";
import { blockText } from "$lib/search/engine";
import { DEFAULT_NUMBERING } from "$lib/project/styles";
import type { DocxModel, DocxPara, DocxRun } from "./docx";

const keep = (text: string, em = false): DocxRun => ({ text, em, strong: false });
const del = (text: string): DocxRun => ({ text, em: false, strong: false, rev: { kind: "del", author: "Marie", date: "2026-10-01T10:00:00Z" } });
const ins = (text: string, em = false): DocxRun => ({ text, em, strong: false, rev: { kind: "ins", author: "Paul", date: "2026-10-02T09:00:00Z" } });
const para = (runs: DocxRun[], mark_rev?: "ins" | "del", extra: Partial<DocxPara> = {}): DocxPara => ({ styles: ["Normal"], runs, ...(mark_rev ? { mark_rev } : {}), ...extra });

const novel = (): ProjectChapter[] => [
  {
    id: "c0",
    filename: "01-a.md",
    unloaded: false,
    scenes: [
      { id: "s0", title: "Le port", paragraphs: ["Il dit non.", "Elle sourit.", "Le vent tourna.", "Plus rien."] },
      { id: "s1", title: "La lettre", paragraphs: ["Elle lut la lettre.", "Puis elle la brûla."] }
    ]
  }
];

const exportOf = (chapters: ProjectChapter[]) =>
  buildExport({ projectTitle: "", numbering: DEFAULT_NUMBERING, chapterTitles: true, noChapters: false, chapters: chapters.map((c) => ({ name: c.name ?? c.id, scenes: c.scenes })) });

/** The document that comes back: the paragraphs of the export, with some of them replaced by the paragraphs given (a paragraph of the text is named by its text). */
function returned(chapters: ProjectChapter[], changed: Record<string, DocxPara[]>): DocxModel {
  const paragraphs: DocxPara[] = [];
  for (const b of exportOf(chapters).blocks) {
    const text = b.runs.map((r) => r.text).join("");
    if (changed[text]) paragraphs.push(...changed[text]);
    else paragraphs.push(para(b.runs.map((r) => keep(r.text))));
  }
  return { language: "fr-FR", paragraphs, notes: {}, styles: [], ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: 0, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 } };
}

/** The scenes once every change is accepted, one after the other, each found again in the text as it is then. */
function acceptAll(chapters: ProjectChapter[], changes: ReturnType<typeof buildRevisions>["changes"]): string[][] {
  let current = chapters.map((c) => ({ ...c, scenes: c.scenes.map((s) => ({ ...s, paragraphs: [...s.paragraphs] })) }));
  for (const change of changes) {
    const found = locate(current, change);
    expect(found.ok, `${change.id}: ${found.ok ? "" : found.reason}`).toBe(true);
    if (!found.ok) continue;
    current = current.map((c) => ({
      ...c,
      scenes: c.scenes.map((s) => (s.id === found.place.sceneId ? { ...s, paragraphs: s.paragraphs.some(() => true) ? applyChange(s.paragraphs, found.place, change) : s.paragraphs } : s))
    }));
  }
  return current.flatMap((c) => c.scenes.map((s) => s.paragraphs.map((p) => blockText(p))));
}

describe("whole paragraphs, added or deleted by a reader", () => {
  it("reads a paragraph added after another (Enter at the end of a paragraph, then the new text)", () => {
    const chapters = novel();
    // in Word: the mark of "Elle sourit." was inserted, and the new paragraph holds the new text with the old mark
    const model = returned(chapters, { "Elle sourit.": [para([keep("Elle sourit.")], "ins"), para([ins("Il se tut, puis reprit.")])] });
    const { changes, report } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: "addition", paragraphs: true, before: "", after: "Il se tut, puis reprit.", scene: "-1- Le port", by: "Paul" });
    expect(report).toMatchObject({ additions: 1, structural: 0 });
    expect(acceptAll(chapters, changes)[0]).toEqual(["Il dit non.", "Elle sourit.", "Il se tut, puis reprit.", "Le vent tourna.", "Plus rien."]);
  });

  it("reads a paragraph added before another, at the start and at the end of a scene", () => {
    const chapters = novel();
    const model = returned(chapters, {
      "Il dit non.": [para([ins("Au commencement.")], "ins"), para([keep("Il dit non.")])],
      "Plus rien.": [para([keep("Plus rien.")], "ins"), para([ins("Fin.")])]
    });
    const { changes } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes.map((c) => c.after)).toEqual(["Au commencement.", "Fin."]);
    expect(acceptAll(chapters, changes)[0]).toEqual(["Au commencement.", "Il dit non.", "Elle sourit.", "Le vent tourna.", "Plus rien.", "Fin."]);
  });

  it("reads several paragraphs added together, with an empty one and an italic one", () => {
    const chapters = novel();
    const model = returned(chapters, {
      "Elle sourit.": [para([keep("Elle sourit.")], "ins"), para([ins("Premier.")], "ins"), para([], "ins"), para([ins("Troisième, ", true), ins("fin.")])]
    });
    const { changes } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes).toHaveLength(1);
    expect(blocksOf(changes[0].after)).toEqual(["Premier.", "", "*Troisième,* fin."]); // (an empty paragraph is `&nbsp;` in the file)
    expect(changes[0].after).toContain("&nbsp;");
    expect(acceptAll(chapters, changes)[0].slice(1, 6)).toEqual(["Elle sourit.", "Premier.", "", "Troisième, fin.", "Le vent tourna."]);
  });

  it("reads a paragraph deleted whole, and several deleted in a row", () => {
    const chapters = novel();
    const model = returned(chapters, {
      "Elle sourit.": [para([del("Elle sourit.")], "del")],
      "Le vent tourna.": [para([del("Le vent tourna.")], "del")]
    });
    const { changes, report } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes).toHaveLength(1); // (the two are one after the other)
    expect(changes[0]).toMatchObject({ kind: "deletion", paragraphs: true, after: "", by: "Marie" });
    expect(blocksOf(changes[0].before)).toEqual(["Elle sourit.", "Le vent tourna."]);
    expect(report.deletions).toBe(1);
    expect(acceptAll(chapters, changes)[0]).toEqual(["Il dit non.", "Plus rien."]);
  });

  it("reads a paragraph replaced by another as one modification (the paragraph deleted whole, the new one typed in its place)", () => {
    const chapters = novel();
    const model = returned(chapters, { "Elle sourit.": [para([del("Elle sourit.")], "del"), para([ins("Elle pleura.")], "ins")] });
    const { changes } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: "modification", before: "Elle sourit.", after: "Elle pleura.", paragraphs: true });
    expect(acceptAll(chapters, changes)[0]).toEqual(["Il dit non.", "Elle pleura.", "Le vent tourna.", "Plus rien."]);
  });

  it("reads the text of a paragraph replaced inside the paragraph as a modification of its words", () => {
    const chapters = novel();
    const model = returned(chapters, { "Elle sourit.": [para([del("Elle sourit."), ins("Elle pleura.")])] });
    const { changes } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: "modification", before: "Elle sourit.", after: "Elle pleura." });
    expect(changes[0].paragraphs).toBeUndefined();
    expect(acceptAll(chapters, changes)[0]).toEqual(["Il dit non.", "Elle pleura.", "Le vent tourna.", "Plus rien."]);
  });

  it("keeps the changes inside the paragraphs next to it, whichever one is accepted first", () => {
    const chapters = novel();
    const model = returned(chapters, {
      "Elle sourit.": [para([keep("Elle "), del("sourit"), ins("rit"), keep(".")], "ins"), para([ins("Et elle partit.")])],
      "Le vent tourna.": [para([keep("Le "), del("vent"), ins("ciel"), keep(" tourna.")])]
    });
    const { changes } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes).toHaveLength(3);
    expect(acceptAll(chapters, changes)[0]).toEqual(["Il dit non.", "Elle rit.", "Et elle partit.", "Le ciel tourna.", "Plus rien."]);
    expect(acceptAll(chapters, [...changes].reverse())[0]).toEqual(["Il dit non.", "Elle rit.", "Et elle partit.", "Le ciel tourna.", "Plus rien."]);
  });

  it("makes an item of a list of the paragraph added as one", () => {
    const chapters = novel();
    const model = returned(chapters, { "Elle sourit.": [para([keep("Elle sourit.")], "ins"), para([ins("Un point.")], undefined, { bullet: true })] });
    const { changes } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes[0].after).toBe("- Un point.");
    expect(acceptAll(chapters, changes)[0][2]).toBe("Un point.");
  });

  it("counts, and leaves alone, a paragraph that is split in two: both halves hold its text", () => {
    const chapters = novel();
    const model = returned(chapters, { "Le vent tourna.": [para([keep("Le vent")], "ins"), para([keep(" tourna.")])] });
    const { changes, report } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes).toEqual([]);
    expect(report.structural).toBe(1);
  });

  it("finds the gap again among repeated paragraphs, by the words above and below", () => {
    const chapters: ProjectChapter[] = [{ id: "c", filename: "01-a.md", unloaded: false, scenes: [{ id: "s", title: "Un", paragraphs: ["Oui.", "Non.", "Oui.", "Non.", "Oui."] }] }];
    const model = returned(chapters, {});
    // between the third and the fourth: the paragraphs around are the same as elsewhere, the words further out are not
    const blocks = exportOf(chapters).blocks;
    const third = blocks.findIndex((b) => b.at?.paragraph === 2);
    model.paragraphs.splice(third, 1, para([keep("Oui.")], "ins"), para([ins("Peut-être.")]));
    const { changes, report } = buildRevisions(model, exportOf(chapters), chapters);
    // (the paragraph above and the one below are the same in several places: it is told apart or it is left, never guessed)
    expect(changes.length + report.ambiguous).toBe(1);
    for (const c of changes) expect(locate(chapters, c).ok).toBe(true);
  });

  it("is written in a batch and read back, with its paragraphs", () => {
    const chapters = novel();
    const model = returned(chapters, { "Elle sourit.": [para([keep("Elle sourit.")], "ins"), para([ins("Un.")], "ins"), para([ins("Deux.")])] });
    const { changes } = buildRevisions(model, exportOf(chapters), chapters);
    const text = serializeBatch({ session: "word", by: "Word", source: "word", created: "2026-10-09T10:00:00Z", request: "r", changes });
    const back = parseBatch("lot.yaml", text);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.batch.changes[0]).toMatchObject({ paragraphs: true, after: "Un.\n\nDeux." });
    expect(acceptAll(chapters, back.batch.changes as never)[0]).toEqual(["Il dit non.", "Elle sourit.", "Un.", "Deux.", "Le vent tourna.", "Plus rien."]);
  });
});

describe("the text of footnotes", () => {
  const withNote = (): ProjectChapter[] => [
    {
      id: "c0",
      filename: "01-a.md",
      unloaded: false,
      scenes: [{ id: "s0", title: "Le port", paragraphs: ["Il dit non.[^a] Puis il partit.", "Fin."], notes: [{ label: "a", paragraphs: ["Voir le chapitre précédant.", "Et la suite."] }] }]
    }
  ];

  it("reads a change in the text of a note, and finds it in the note", () => {
    const chapters = withNote();
    const model = returned(chapters, {});
    // the note of the document: its number, a space, then the text; the second paragraph has none
    model.notes["1"] = [para([keep(" Voir le chapitre "), del("précédant"), ins("précédent"), keep(".")]), para([keep("Et la suite.")])];
    const { changes, report } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ scene: "-1- Le port", before: "précédant", after: "précédent", kind: "modification" });
    const found = locate(chapters, changes[0]);
    expect(found).toMatchObject({ ok: true, place: { note: "a", block: 0 } });
    expect(report.modifications).toBe(1);
  });

  it("reads a change in the second paragraph of a note", () => {
    const chapters = withNote();
    const model = returned(chapters, {});
    model.notes["1"] = [para([keep(" Voir le chapitre précédant.")]), para([keep("Et "), del("la suite"), ins("l'ensemble"), keep(".")])];
    const { changes } = buildRevisions(model, exportOf(chapters), chapters);
    expect(changes).toHaveLength(1);
    expect(locate(chapters, changes[0])).toMatchObject({ ok: true, place: { note: "a", block: 1 } });
  });

  it("does not take a note that is not the project's, nor paragraphs added to a note", () => {
    const chapters = withNote();
    const other = returned(chapters, {});
    other.notes["1"] = [para([keep(" Autre note "), ins("modifiée")]), para([keep("Et la suite.")])];
    expect(buildRevisions(other, exportOf(chapters), chapters).report.differs).toBe(1);
    const added = returned(chapters, {});
    added.notes["1"] = [para([keep(" Voir le chapitre précédant.")], "ins"), para([ins("Un de plus.")]), para([keep("Et la suite.")])];
    const result = buildRevisions(added, exportOf(chapters), chapters);
    expect(result.changes).toEqual([]);
    expect(result.report.structural).toBe(1);
  });
});


describe("the titles of chapters and scenes", () => {
  const titled = (): ProjectChapter[] => [
    {
      id: "c0",
      name: "L’arrivée",
      filename: "01-a.md",
      unloaded: false,
      scenes: [
        { id: "s0", title: "Le port", paragraphs: ["Il dit non."] },
        { id: "s1", title: "La lettre", paragraphs: ["Elle lut."] }
      ]
    }
  ];
  const exportTitled = (chapters: ProjectChapter[]) =>
    buildExport({ projectTitle: "", numbering: DEFAULT_NUMBERING, chapterTitles: true, noChapters: false, chapters: chapters.map((c) => ({ name: c.name ?? c.id, scenes: c.scenes })) });
  /** The document, with the heading `text` replaced by `runs`. */
  const withHeading = (chapters: ProjectChapter[], text: string, runs: DocxRun[]): DocxModel => {
    const model = returned(chapters, {});
    const at = model.paragraphs.findIndex((p) => p.runs.map((r) => r.text).join("") === text);
    expect(at).toBeGreaterThanOrEqual(0);
    model.paragraphs[at] = para(runs);
    return model;
  };

  it("reads a change in the title of a scene, and leaves its number alone", () => {
    const chapters = titled();
    const model = withHeading(chapters, "-1- Le port", [keep("-1- Le "), del("port"), ins("quai")]);
    const { changes } = buildRevisions(model, exportTitled(chapters), chapters);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ title: "scene", scene: "-1- Le port", before: "Le port", after: "Le quai", kind: "modification", by: "Marie" });
    expect(locate(chapters, changes[0])).toMatchObject({ ok: true, place: { sceneId: "s0", title: "scene" } });
  });

  it("reads a change in the title of a chapter", () => {
    const chapters = titled();
    const model = withHeading(chapters, "Chapitre 1 – L’arrivée", [keep("Chapitre 1 – "), del("L’arrivée"), ins("Le départ")]);
    const { changes } = buildRevisions(model, exportTitled(chapters), chapters);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ title: "chapter", scene: "[chapter]", before: "L’arrivée", after: "Le départ" });
    expect(locate(chapters, changes[0])).toMatchObject({ ok: true, place: { title: "chapter" } });
  });

  it("does not take a change of the number in front of a title, and counts it", () => {
    const chapters = titled();
    const model = withHeading(chapters, "-1- Le port", [del("-1-"), ins("-9-"), keep(" Le port")]);
    const { changes, report } = buildRevisions(model, exportTitled(chapters), chapters);
    expect(changes).toEqual([]);
    expect(report.inTitles).toBe(1);
  });

  it("still finds the scene by its number once a proposal has changed its title", () => {
    const chapters = titled();
    const model = withHeading(chapters, "-1- Le port", [keep("-1- Le "), del("port"), ins("quai")]);
    model.paragraphs[model.paragraphs.findIndex((p) => p.runs.map((r) => r.text).join("") === "Il dit non.")] = para([keep("Il dit "), del("non"), ins("oui"), keep(".")]);
    const { changes } = buildRevisions(model, exportTitled(chapters), chapters);
    expect(changes).toHaveLength(2);
    // the title first: the label of the other proposal is now of a scene that has another title
    const renamed = chapters.map((c) => ({ ...c, scenes: c.scenes.map((s) => (s.id === "s0" ? { ...s, title: "Le quai" } : s)) }));
    const text = changes.find((c) => !c.title)!;
    expect(locate(renamed, text)).toMatchObject({ ok: true, place: { sceneId: "s0" } });
    // and a passage that is not in that scene is not taken for it
    expect(locate(renamed, { ...text, aroundBefore: "Elle ", before: "lut", after: "x", aroundAfter: "." })).toMatchObject({ ok: false });
  });

  it("is written and read back in a batch, and applies to the title", () => {
    const chapters = titled();
    const model = withHeading(chapters, "-2- La lettre", [keep("-2- "), del("La lettre"), ins("Le billet")]);
    const { changes } = buildRevisions(model, exportTitled(chapters), chapters);
    const back = parseBatch("lot.yaml", serializeBatch({ session: "word", by: "Word", source: "word", created: "2026-10-09T10:00:00Z", request: "r", changes }));
    expect(back.ok && back.batch.changes[0]).toMatchObject({ title: "scene", before: "La lettre", after: "Le billet" });
  });
});

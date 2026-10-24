import { describe, expect, it } from "vitest";
import type { Chapter } from "$lib/stores/document.svelte";
import { DEFAULT_NUMBERING } from "./styles";
import { parseChapter } from "./markdown";
import { serializeChapter } from "./serialize";
import { countScenes } from "./scenes";
import { planStructure, type Plan } from "./plan";
import { signsOfScene } from "$lib/stores/document.svelte";
import { buildExport } from "$lib/export/docx";
import { buildImport, type DocxModel, type DocxPara } from "$lib/import/docx";

const FILE = ["# Chapitre 1 – Titre", "", "<!-- epigraph -->", "", "Une citation, courte.", "", "*Un auteur, Un livre*", "", "## -1- Une", "", "Texte une.", ""].join("\n");

describe("an epigraph in a chapter file", () => {
  it("starts at a line <!-- epigraph -->, has no title, and runs to the next scene", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(parsed.scenes.map((s) => [s.kind ?? "scene", s.title, s.paragraphs])).toEqual([
      ["epigraph", "", ["Une citation, courte.", "*Un auteur, Un livre*"]],
      ["scene", "Une", ["Texte une."]]
    ]);
    expect(parsed.raw).toBeUndefined();
  });

  it("is written back as it was read, and the scene numbers skip it", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 1, 1)).toBe(FILE);
    expect(countScenes(parsed.scenes)).toBe(1);
  });

  it("counts in the signs of the book like the rest of the text", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    const epigraph = { id: "e", ...parsed.scenes[0] } as Parameters<typeof signsOfScene>[0];
    expect(signsOfScene(epigraph)).toBe("Une citation, courte.".length + "Un auteur, Un livre".length);
  });

  it("alone in a file, with no chapter title, is the epigraph of the book", () => {
    const alone = "<!-- epigraph -->\n\nUne citation.\n";
    const parsed = parseChapter(alone, DEFAULT_NUMBERING);
    expect(parsed.raw).toBe(true);
    expect(parsed.scenes[0].kind).toBe("epigraph");
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 0, 1)).toBe(alone);
  });
});

const chapter = (id: string, file: string, scenes: Chapter["scenes"], raw = false): Chapter => ({
  id,
  filename: file,
  name: raw ? "…" : id.toUpperCase(),
  raw: raw || undefined,
  unloaded: false,
  mounted: false,
  savedText: "on disk",
  scenes
});
const ctx = { numbering: DEFAULT_NUMBERING, real: true, now: new Date(2026, 9, 24, 10, 0) };
const plan = (chapters: Chapter[], op: Parameters<typeof planStructure>[1]) => {
  const p = planStructure(chapters, op, ctx);
  if ("error" in p || "noop" in p) throw new Error(JSON.stringify(p));
  return p as Plan;
};
const novel = () => [
  chapter("c1", "01-a.md", [{ id: "s1", title: "Une", paragraphs: ["avant"] }]),
  chapter("c2", "02-b.md", [{ id: "s2", title: "Deux", paragraphs: ["fin"] }])
];

describe("making epigraphs", () => {
  it("puts one at the head of a chapter, before its first scene, and the numbers do not change", () => {
    const p = plan(novel(), { kind: "insert-epigraph", target: "c2" });
    expect(p.chapters[1].scenes.map((s) => s.kind ?? "scene")).toEqual(["epigraph", "scene"]);
    expect(p.focusId).toBe(p.chapters[1].scenes[0].id);
    expect(p.write[0].text).toBe("# Chapitre 2 – C2\n\n<!-- epigraph -->\n\n## -2- Deux\n\nfin\n");
  });

  it("refuses a second one at the head of a chapter that has one, and one in a file without a chapter", () => {
    const withOne = [chapter("c1", "01-a.md", [{ id: "e", kind: "epigraph", title: "", paragraphs: ["x"] }, { id: "s1", title: "Une", paragraphs: ["a"] }])];
    expect(planStructure(withOne, { kind: "insert-epigraph", target: "c1" }, ctx)).toHaveProperty("error");
    const rawFile = [chapter("c0", "01-raw.md", [{ id: "r", kind: "raw", title: "", paragraphs: ["x"] }], true)];
    expect(planStructure(rawFile, { kind: "insert-epigraph", target: "c0" }, ctx)).toHaveProperty("error");
  });

  it("puts the epigraph of the book in a file of its own before the first chapter: it takes a number but is not a chapter", () => {
    const p = plan(novel(), { kind: "insert-epigraph-chapter", target: "c1", where: "before" });
    expect(p.chapters.map((c) => [c.chapter.raw ? "epigraph" : "chapter", c.filename])).toEqual([
      ["epigraph", "01-untitled.md"],
      ["chapter", "02-a.md"],
      ["chapter", "03-b.md"]
    ]);
    expect(p.write.find((w) => w.filename === "01-untitled.md")!.text).toBe("<!-- epigraph -->\n");
    expect(p.write.find((w) => w.filename === "02-a.md")!.text).toContain("# Chapitre 1 – C1");
    // (not twice in a row)
    const again = [chapter("c0", "01-e.md", [{ id: "e", kind: "epigraph", title: "", paragraphs: ["x"] }], true), ...novel()];
    expect(planStructure(again, { kind: "insert-epigraph-chapter", target: "c1", where: "before" }, ctx)).toHaveProperty("error");
  });

  it("refuses an asterism inside an epigraph", () => {
    const withOne = [chapter("c1", "01-a.md", [{ id: "e", kind: "epigraph", title: "", paragraphs: ["x", "y"] }, { id: "s1", title: "Une", paragraphs: ["a"] }])];
    expect(planStructure(withOne, { kind: "insert-asterism", id: "e", before: ["x"], after: ["y"] }, ctx)).toHaveProperty("error");
  });

  it("is deleted and kept in little-darlings, without a heading, under the word 'epigraph'", () => {
    const withOne = [chapter("c1", "01-a.md", [{ id: "e", kind: "epigraph", title: "", paragraphs: ["alpha"] }, { id: "s1", title: "Une", paragraphs: ["a"] }])];
    const p = plan(withOne, { kind: "delete", id: "e" });
    expect(p.chapters[0].scenes.map((s) => s.kind ?? "scene")).toEqual(["scene"]);
    expect(p.archive[0].name).toContain("épigraphe");
    expect(p.archive[0].text).toBe("alpha\n");
  });

  it("moves with the drag of the navigation, like a scene, and is copied without a copy mark", () => {
    const withOne = [chapter("c1", "01-a.md", [{ id: "e", kind: "epigraph", title: "", paragraphs: ["x"] }, { id: "s1", title: "Une", paragraphs: ["a"] }]), ...novel().slice(1)];
    const moved = plan(withOne, { kind: "move-scene", id: "e", target: "s2", where: "before" });
    expect(moved.chapters.map((c) => c.scenes.map((s) => s.kind ?? "scene"))).toEqual([["scene"], ["epigraph", "scene"]]);
    const copied = plan(withOne, { kind: "copy-scene", id: "e", target: "e", where: "after" });
    expect(copied.chapters[0].scenes.map((s) => [s.kind ?? "scene", s.title])).toEqual([["epigraph", ""], ["epigraph", ""], ["scene", "Une"]]);
  });
});

describe("epigraphs in the Word export", () => {
  const input = {
    projectTitle: "",
    chapters: [
      { name: "…", raw: true, scenes: [{ kind: "epigraph", title: "", paragraphs: ["Pour le livre."] }] },
      { name: "A", scenes: [{ kind: "epigraph", title: "", paragraphs: ["Une citation.", "*Un auteur*"] }, { title: "Une", paragraphs: ["avant"] }] }
    ],
    numbering: DEFAULT_NUMBERING,
    chapterTitles: true,
    noChapters: false
  };

  it("are written in the style Epigraph, with no heading and no number", () => {
    const out = buildExport(input);
    expect(out.blocks.map((b) => `${b.style}:${b.runs.map((r) => r.text).join("")}`)).toEqual([
      "Epigraph:Pour le livre.",
      "Heading1:Chapitre 1 – A",
      "Epigraph:Une citation.",
      "Epigraph:Un auteur",
      "Heading2:-1- Une",
      "Normal:avant"
    ]);
    expect(out.blocks[3].runs[0].em).toBe(true); // (the emphasis of the author is kept)
  });

  it("take the style of the template when it has one", () => {
    const out = buildExport({ ...input, template: { text: "Corps", epigraph: "Epigraphe", bulletNumbered: false, footnoteText: "FootnoteText", footnoteReference: "FootnoteReference", chapterNumbered: false, sceneNumbered: false, headings: {} } });
    expect(out.blocks[0].style).toBe("Epigraphe");
    expect(out.blocks.find((b) => b.runs[0]?.text === "avant")!.style).toBe("Corps");
  });
});

const run = (text: string, em = false) => ({ text, em, strong: false });
const para = (text: string, ...styles: string[]): DocxPara => ({ styles, runs: text ? [run(text)] : [] });
const model = (paragraphs: DocxPara[]): DocxModel => ({
  language: "fr-FR",
  paragraphs,
  notes: {},
  styles: [],
  ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: 0, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 }
});

describe("epigraphs in the Word import", () => {
  const r = buildImport(
    model([
      para("Le livre", "Title"),
      para("Pour le livre.", "Epigraph"),
      para("Chapitre 1 – Le port", "heading 1"),
      para("Une citation.", "Épigraphe"),
      para("Un auteur, Un livre", "Epigraph"),
      para("-1- Arrivée", "heading 2"),
      para("Il arriva.")
    ]),
    { interfaceLanguage: "fr" }
  )!;

  it("makes the epigraph of the book a file of its own, and the one of a chapter an epigraph at its head", () => {
    expect(r.files.map((f) => f.filename)).toEqual(["01-epigraph.md", "02-le-port.md"]);
    const book = parseChapter(r.files[0].text, DEFAULT_NUMBERING);
    expect(book.raw).toBe(true);
    expect(book.scenes.map((s) => [s.kind, s.paragraphs])).toEqual([["epigraph", ["Pour le livre."]]]);
    const chapterOne = parseChapter(r.files[1].text, DEFAULT_NUMBERING);
    expect(chapterOne.scenes.map((s) => [s.kind ?? "scene", s.paragraphs])).toEqual([
      ["epigraph", ["Une citation.", "Un auteur, Un livre"]],
      ["scene", ["Il arriva."]]
    ]);
    expect(r.report.counts.epigraphs).toBe(2);
  });
});

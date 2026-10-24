import { describe, expect, it } from "vitest";
import type { Chapter } from "$lib/stores/document.svelte";
import { DEFAULT_NUMBERING } from "./styles";
import { parseChapter } from "./markdown";
import { serializeChapter } from "./serialize";
import { countScenes } from "./scenes";
import { planStructure, type Plan } from "./plan";
import { buildExport } from "$lib/export/docx";
import { buildImport, type DocxModel, type DocxPara } from "$lib/import/docx";
import { findScene, sceneLabelOf } from "$lib/exchange/locate";

const FILE = ["# Avant-propos", "", "<!-- sceneless -->", "", "Premier paragraphe.", "", "Second paragraphe.[^1]", "", "[^1]: Une note.", ""].join("\n");

describe("a text without scenes in a chapter file", () => {
  it("is an unnumbered chapter whose text is written under its title, in one block that is not a scene", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(parsed.sceneless).toBe(true);
    expect(parsed.unnumbered).toBe(true);
    expect(parsed.name).toBe("Avant-propos");
    expect(parsed.scenes).toHaveLength(1);
    expect(parsed.scenes[0]).toMatchObject({ kind: "body", title: "", paragraphs: ["Premier paragraphe.", "Second paragraphe.[^1]"] });
    expect(parsed.scenes[0].notes).toEqual([{ label: "1", paragraphs: ["Une note."] }]);
    expect(countScenes(parsed.scenes)).toBe(0);
  });

  it("is written back as it was read, whatever its place among the chapters", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 0, 1)).toBe(FILE);
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 5, 9)).toBe(FILE);
  });

  it("is a chapter with scenes after all when scenes were written under it by hand", () => {
    const parsed = parseChapter("# Titre\n\n<!-- sceneless -->\n\nDu texte.\n\n## -1- Une scène\n\nSuite.\n", DEFAULT_NUMBERING);
    expect(parsed.sceneless).toBeUndefined();
    expect(parsed.scenes.map((s) => [s.kind ?? "scene", s.title])).toEqual([["scene", "…"], ["scene", "Une scène"]]);
  });

  it("is told only right under the title", () => {
    expect(parseChapter("# Titre\n\n## -1- Une\n\nTexte.\n\n<!-- sceneless -->\n", DEFAULT_NUMBERING).sceneless).toBeUndefined();
  });

  it("has an empty block of text when it has no text yet", () => {
    const parsed = parseChapter("# Titre\n\n<!-- sceneless -->\n", DEFAULT_NUMBERING);
    expect(parsed.scenes.map((s) => [s.kind, s.paragraphs])).toEqual([["body", []]]);
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 0, 1)).toBe("# Titre\n\n<!-- sceneless -->\n");
  });
});

const chapter = (id: string, file: string, scenes: Chapter["scenes"], extra: Partial<Chapter> = {}): Chapter => ({
  id,
  filename: file,
  name: id.toUpperCase(),
  unloaded: false,
  mounted: false,
  savedText: "on disk",
  scenes,
  ...extra
});
const body = (id = "b") => ({ id, kind: "body" as const, title: "", paragraphs: ["Du texte."] });
const withText = () => [chapter("t", "01-t.md", [body()], { unnumbered: true, sceneless: true }), chapter("c1", "02-a.md", [{ id: "s1", title: "Une", paragraphs: ["a"] }])];
const ctx = { numbering: DEFAULT_NUMBERING, real: true, now: new Date(2026, 9, 26, 10, 0) };
const plan = (chapters: Chapter[], op: Parameters<typeof planStructure>[1]) => {
  const p = planStructure(chapters, op, ctx);
  if ("error" in p || "noop" in p) throw new Error(JSON.stringify(p));
  return p as Plan;
};

describe("making and keeping texts without scenes", () => {
  it("inserts one before the first chapter: the title is the default one, the text is empty, the chapters keep their numbers", () => {
    const p = plan([chapter("c1", "01-a.md", [{ id: "s1", title: "Une", paragraphs: ["a"] }])], { kind: "insert-sceneless", target: "c1", where: "before" });
    expect(p.chapters.map((c) => [c.chapter.sceneless ? "text" : "chapter", c.filename])).toEqual([
      ["text", "01-untitled.md"],
      ["chapter", "02-a.md"]
    ]);
    expect(p.write.find((w) => w.filename === "01-untitled.md")!.text).toBe("# …\n\n<!-- sceneless -->\n");
    expect(p.write.find((w) => w.filename === "02-a.md")!.text).toContain("# Chapitre 1 – C1");
    expect(p.write.find((w) => w.filename === "02-a.md")!.text).toContain("## -1- Une"); // (the text has no scene: the first scene is the first)
    expect(p.focusId).toBe(p.chapters[0].scenes[0].id);
  });

  it("holds no scene, no asterism, no raw text, no epigraph, and is not turned into a chapter", () => {
    const chapters = withText();
    for (const op of [
      { kind: "insert-scene", target: "t", where: "end" },
      { kind: "insert-scene", target: "b", where: "after" },
      { kind: "add-asterism", target: "b", where: "after" },
      { kind: "insert-asterism", id: "b", before: ["a"], after: ["b"] },
      { kind: "insert-raw", target: "t", where: "end" },
      { kind: "insert-epigraph", target: "t" },
      { kind: "move-scene", id: "s1", target: "t", where: "into" },
      { kind: "copy-scene", id: "s1", target: "t", where: "into" },
      { kind: "set-unnumbered", id: "t", on: false }
    ] as Parameters<typeof planStructure>[1][]) {
      expect(planStructure(chapters, op, ctx), JSON.stringify(op)).toHaveProperty("error");
    }
  });

  it("is deleted whole, by its chapter or by its block of text, and kept in little-darlings", () => {
    const byChapter = plan(withText(), { kind: "delete", id: "t" });
    expect(byChapter.chapters).toHaveLength(1);
    expect(byChapter.remove).toContain("01-t.md"); // (the chapter after it takes its number: its old file goes too)
    expect(byChapter.archive[0].name).toContain("01-t.md");
    const byBody = plan(withText(), { kind: "delete", id: "b" });
    expect(byBody.chapters).toHaveLength(1);
  });

  it("is copied as a text without scenes, and moves with the chapters", () => {
    const copied = plan(withText(), { kind: "copy-chapter", id: "t", target: "t", where: "after" });
    expect(copied.chapters[1].chapter.sceneless).toBe(true);
    expect(copied.write.find((w) => w.text.includes("(copie)"))!.text).toBe("# T (copie)\n\n<!-- sceneless -->\n\nDu texte.\n");
    const moved = plan(withText(), { kind: "move-chapter", id: "t", target: "c1", where: "after" });
    expect(moved.chapters.map((c) => c.chapter.id)).toEqual(["c1", "t"]);
    expect(moved.write.find((w) => w.filename === "01-a.md")!.text).toContain("# Chapitre 1 – C1");
  });
});

describe("texts without scenes in the Word export", () => {
  it("have the heading of an unnumbered chapter and then their paragraphs, with no scene heading and no scene number", () => {
    const out = buildExport({
      projectTitle: "",
      chapters: [
        { name: "Avant-propos", unnumbered: true, scenes: [{ kind: "body", title: "", paragraphs: ["Premier.", "Second."] }] },
        { name: "Le port", scenes: [{ title: "Une", paragraphs: ["texte"] }] }
      ],
      numbering: DEFAULT_NUMBERING,
      chapterTitles: true,
      noChapters: false
    });
    expect(out.blocks.map((b) => `${b.style}:${b.runs.map((r) => r.text).join("")}`)).toEqual([
      "UnnumberedChapter:Avant-propos",
      "Normal:Premier.",
      "Normal:Second.",
      "Heading1:Chapitre 1 – Le port",
      "Heading2:-1- Une",
      "Normal:texte"
    ]);
  });
});

const run = (text: string) => ({ text, em: false, strong: false });
const para = (text: string, ...styles: string[]): DocxPara => ({ styles, runs: text ? [run(text)] : [] });
const model = (paragraphs: DocxPara[]): DocxModel => ({
  language: "fr-FR",
  paragraphs,
  notes: {},
  styles: [],
  ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: 0, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 }
});

describe("texts without scenes in the Word import", () => {
  it("make a text without scenes of a paragraph in the style Préface, Avant-propos, Remerciements…, with the text that follows it as its one block", () => {
    const r = buildImport(
      model([
        para("Avant-propos", "Avant-propos"),
        para("Le premier paragraphe."),
        para("Le second."),
        para("Le port", "heading 1"),
        para("-1- Arrivée", "heading 2"),
        para("Il arriva."),
        para("Remerciements", "Remerciements"),
        para("Merci à tous.")
      ]),
      { interfaceLanguage: "fr" }
    )!;
    expect(r.files.map((f) => f.filename)).toEqual(["01-avant-propos.md", "02-le-port.md", "03-remerciements.md"]);
    const first = parseChapter(r.files[0].text, DEFAULT_NUMBERING);
    expect([first.sceneless, first.unnumbered, first.scenes[0].kind, first.scenes[0].paragraphs]).toEqual([true, true, "body", ["Le premier paragraphe.", "Le second."]]);
    expect(r.files[1].text.startsWith("# Chapitre 1 – Le port")).toBe(true);
    expect(parseChapter(r.files[2].text, DEFAULT_NUMBERING).sceneless).toBe(true);
    expect(r.report.counts).toMatchObject({ chapters: 1, scenelessTexts: 2, scenes: 1 });
  });

  it("is a chapter with scenes when a scene title follows the title of the text", () => {
    const r = buildImport(model([para("Prologue", "Préface"), para("Du texte."), para("-1- Une scène", "heading 2"), para("La scène.")]), { interfaceLanguage: "fr" })!;
    const first = parseChapter(r.files[0].text, DEFAULT_NUMBERING);
    expect(first.sceneless).toBeUndefined();
    expect(first.scenes.map((s) => [s.kind ?? "scene", s.title])).toEqual([["scene", "…"], ["scene", "Une scène"]]);
  });
});

describe("how Claude names an epigraph and the text of a text without scenes", () => {
  const chapters = [
    { id: "c1", filename: "01-un.md", unloaded: false, scenes: [{ id: "e", kind: "epigraph", title: "", paragraphs: ["Citation."] }, { id: "s1", title: "Une", paragraphs: ["Texte."] }, { id: "e2", kind: "epigraph", title: "", paragraphs: ["Deux."] }] },
    { id: "c2", filename: "02-avant-propos.md", unloaded: false, scenes: [{ id: "b", kind: "body", title: "", paragraphs: ["Du texte."] }] }
  ];

  it("finds them by the label of the proposal", () => {
    expect(findScene(chapters, { file: "01-un.md", scene: "[epigraph]" })).toEqual({ scene: chapters[0].scenes[0] });
    expect(findScene(chapters, { file: "01-un.md", scene: "[Epigraph 2]" })).toEqual({ scene: chapters[0].scenes[2] });
    expect(findScene(chapters, { file: "01-un.md", scene: "[epigraph 3]" })).toHaveProperty("reason");
    expect(findScene(chapters, { file: "02-avant-propos.md", scene: "[text]" })).toEqual({ scene: chapters[1].scenes[0] });
    expect(findScene(chapters, { file: "01-un.md", scene: "[text]" })).toHaveProperty("reason");
  });

  it("tells them the same way", () => {
    expect(sceneLabelOf(chapters, "e")).toEqual({ file: "01-un.md", label: "[epigraph 1]" });
    expect(sceneLabelOf(chapters, "e2")).toEqual({ file: "01-un.md", label: "[epigraph 2]" });
    expect(sceneLabelOf(chapters, "b")).toEqual({ file: "02-avant-propos.md", label: "[text]" });
  });
});

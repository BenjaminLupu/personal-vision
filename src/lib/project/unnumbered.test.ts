import { describe, expect, it } from "vitest";
import type { Chapter } from "$lib/stores/document.svelte";
import { DEFAULT_NUMBERING } from "./styles";
import { parseChapter } from "./markdown";
import { serializeChapter } from "./serialize";
import { planStructure, type Plan } from "./plan";
import { buildExport } from "$lib/export/docx";
import { buildImport, type DocxModel, type DocxPara } from "$lib/import/docx";

const FILE = ["# Prologue", "", "<!-- unnumbered -->", "", "## -1- Le naufrage", "", "Texte une.", "", "## -2- La plage", "", "Texte deux.", ""].join("\n");

describe("an unnumbered chapter in a chapter file", () => {
  it("is a chapter whose title has no number: the line <!-- unnumbered --> is right under it", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(parsed.unnumbered).toBe(true);
    expect(parsed.name).toBe("Prologue");
    expect(parsed.scenes.map((s) => s.title)).toEqual(["Le naufrage", "La plage"]);
    expect(parseChapter("# Chapitre 1 – Le port\n\n## -1- Une\n\nTexte.\n", DEFAULT_NUMBERING).unnumbered).toBeUndefined();
  });

  it("is written back as it was read, whatever its place among the chapters", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 0, 1)).toBe(FILE);
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 7, 1)).toBe(FILE);
  });

  it("is not told by the line when it is not right under the title: then it is text", () => {
    const parsed = parseChapter("# Titre\n\n## -1- Une\n\nTexte.\n\n<!-- unnumbered -->\n", DEFAULT_NUMBERING);
    expect(parsed.unnumbered).toBeUndefined();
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
const ctx = { numbering: DEFAULT_NUMBERING, real: true, now: new Date(2026, 9, 25, 10, 0) };
const plan = (chapters: Chapter[], op: Parameters<typeof planStructure>[1]) => {
  const p = planStructure(chapters, op, ctx);
  if ("error" in p || "noop" in p) throw new Error(JSON.stringify(p));
  return p as Plan;
};
const novel = () => [
  chapter("c1", "01-a.md", [{ id: "s1", title: "Une", paragraphs: ["a"] }]),
  chapter("c2", "02-b.md", [{ id: "s2", title: "Deux", paragraphs: ["b"] }]),
  chapter("c3", "03-c.md", [{ id: "s3", title: "Trois", paragraphs: ["c"] }])
];

describe("making unnumbered chapters", () => {
  it("inserts one before the first chapter: it has the default title and a scene, and the chapters keep their numbers", () => {
    const p = plan(novel(), { kind: "insert-unnumbered", target: "c1", where: "before" });
    expect(p.chapters.map((c) => [c.chapter.unnumbered ? "section" : "chapter", c.filename])).toEqual([
      ["section", "01-untitled.md"],
      ["chapter", "02-a.md"],
      ["chapter", "03-b.md"],
      ["chapter", "04-c.md"]
    ]);
    expect(p.write.find((w) => w.filename === "01-untitled.md")!.text).toBe("# …\n\n<!-- unnumbered -->\n\n## -1- …\n");
    expect(p.write.find((w) => w.filename === "02-a.md")!.text).toContain("# Chapitre 1 – C1");
    expect(p.write.find((w) => w.filename === "03-b.md")!.text).toContain("# Chapitre 2 – C2");
    expect(p.write.find((w) => w.filename === "02-a.md")!.text).toContain("## -2- Une"); // (its scene has the first number: the scenes of a section count)
    expect(p.focusId).toBe(p.chapters[0].scenes[0].id);
  });

  it("inserts one at the end, after the last chapter", () => {
    const p = plan(novel(), { kind: "insert-unnumbered", target: "c3", where: "after" });
    expect(p.chapters.map((c) => !!c.chapter.unnumbered)).toEqual([false, false, false, true]);
    expect(p.write).toHaveLength(1); // (the chapters before it do not change)
  });

  it("turns a chapter into an unnumbered chapter and back, renumbering the chapters after it", () => {
    const into = plan(novel(), { kind: "set-unnumbered", id: "c1", on: true });
    expect(into.write.find((w) => w.filename === "01-a.md")!.text).toBe("# C1\n\n<!-- unnumbered -->\n\n## -1- Une\n\na\n");
    expect(into.write.find((w) => w.filename === "02-b.md")!.text).toContain("# Chapitre 1 – C2");
    expect(into.write.find((w) => w.filename === "03-c.md")!.text).toContain("# Chapitre 2 – C3");
    const free = [chapter("c1", "01-a.md", [{ id: "s1", title: "Une", paragraphs: ["a"] }], { unnumbered: true }), ...novel().slice(1)];
    const back = plan(free, { kind: "set-unnumbered", id: "c1", on: false });
    expect(back.write.find((w) => w.filename === "01-a.md")!.text).toBe("# Chapitre 1 – C1\n\n## -1- Une\n\na\n");
    expect(back.write.find((w) => w.filename === "02-b.md")!.text).toContain("# Chapitre 2 – C2");
  });

  it("does nothing to a chapter that already is what is asked, and refuses a raw text", () => {
    expect(planStructure(novel(), { kind: "set-unnumbered", id: "c1", on: false }, ctx)).toEqual({ noop: true });
    const rawFile = [chapter("c0", "01-raw.md", [{ id: "r", kind: "raw", title: "", paragraphs: ["x"] }], { raw: true })];
    expect(planStructure(rawFile, { kind: "set-unnumbered", id: "c0", on: true }, ctx)).toHaveProperty("error");
  });

  it("moves with the chapters (an unnumbered chapter between two chapters does not change their numbers) and is copied as an unnumbered chapter", () => {
    const free = [novel()[0], chapter("f", "02-f.md", [{ id: "sf", title: "Une", paragraphs: ["f"] }], { unnumbered: true }), ...novel().slice(1)];
    const moved = plan(free, { kind: "move-chapter", id: "f", target: "c3", where: "after" });
    expect(moved.chapters.map((c) => c.chapter.id)).toEqual(["c1", "c2", "c3", "f"]);
    expect(moved.write.find((w) => w.text.includes("# Chapitre 2 – C2"))).toBeTruthy(); // (C2 was the second chapter already, with an unnumbered chapter before it)
    const copied = plan(free, { kind: "copy-chapter", id: "f", target: "f", where: "after" });
    expect(copied.chapters[2].chapter.unnumbered).toBe(true);
    expect(copied.write.find((w) => w.text.includes("(copie)"))!.text).toContain("<!-- unnumbered -->");
  });
});

describe("unnumbered chapters in the Word export", () => {
  const input = {
    projectTitle: "",
    chapters: [
      { name: "Prologue", unnumbered: true, scenes: [{ title: "Une", paragraphs: ["avant"] }] },
      { name: "Le port", scenes: [{ title: "Deux", paragraphs: ["texte"] }] },
      { name: "Épilogue", unnumbered: true, scenes: [{ title: "Trois", paragraphs: ["fin"] }] }
    ],
    numbering: DEFAULT_NUMBERING,
    chapterTitles: false,
    noChapters: false
  };

  it("have their title and no number, even when the titles of the chapters are hidden, and the chapters do not count them", () => {
    const out = buildExport(input);
    expect(out.blocks.filter((b) => b.style === "UnnumberedChapter" || b.style === "Heading1").map((b) => `${b.style}:${b.runs.map((r) => r.text).join("")}`)).toEqual([
      "UnnumberedChapter:Prologue",
      "Heading1:Chapitre 1",
      "UnnumberedChapter:Épilogue"
    ]);
  });

  it("with a template whose chapters number by themselves: the number is taken off, or the style of the unnumbered chapters is used", () => {
    const tpl = { text: "Corps", chapter: "Chapitre", chapterNumbered: true, scene: "Scene", sceneNumbered: true, bulletNumbered: false, footnoteText: "FootnoteText", footnoteReference: "FootnoteReference", headings: {} };
    const heads = (template: typeof tpl & { unnumbered?: string }) => buildExport({ ...input, chapterTitles: true, template }).blocks.filter((b) => b.heading?.kind === "chapter");
    const withoutOwn = heads(tpl);
    expect(withoutOwn.map((b) => [b.style, !!b.noNumber])).toEqual([["Chapitre", true], ["Chapitre", false], ["Chapitre", true]]);
    expect(withoutOwn[0].runs[0].text).toBe("Prologue");
    expect(heads({ ...tpl, unnumbered: "Interlude" }).map((b) => [b.style, !!b.noNumber])).toEqual([["Interlude", false], ["Chapitre", false], ["Interlude", false]]);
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

describe("unnumbered chapters in the Word import", () => {
  const r = buildImport(
    model([
      para("Prologue", "Unnumbered chapter"),
      para("La mer.", "Normal"),
      para("Le port", "heading 1"),
      para("-1- Arrivée", "heading 2"),
      para("Il arriva."),
      para("Épilogue", "Épilogue"),
      para("La fin.")
    ]),
    { interfaceLanguage: "fr" }
  )!;

  it("makes an unnumbered chapter of a paragraph in a style named Unnumbered chapter, Prologue, Épilogue or Interlude, and does not count it as a chapter", () => {
    expect(r.files.map((f) => f.filename)).toEqual(["01-prologue.md", "02-le-port.md", "03-epilogue.md"]);
    const first = parseChapter(r.files[0].text, DEFAULT_NUMBERING);
    expect([first.name, first.unnumbered]).toEqual(["Prologue", true]);
    expect(parseChapter(r.files[1].text, DEFAULT_NUMBERING).unnumbered).toBeUndefined();
    expect(r.files[1].text.startsWith("# Chapitre 1 – Le port")).toBe(true);
    expect(parseChapter(r.files[2].text, DEFAULT_NUMBERING).unnumbered).toBe(true);
    expect(r.report.counts).toMatchObject({ chapters: 1, unnumberedChapters: 2 });
  });
});

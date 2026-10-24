import { describe, expect, it } from "vitest";
import { doc, type Chapter } from "$lib/stores/document.svelte";
import { DEFAULT_NUMBERING, partHeading, partWord, stripPartPrefix } from "./styles";
import { parseChapter } from "./markdown";
import { serializeChapter } from "./serialize";
import { planStructure, type Plan } from "./plan";
import { buildExport } from "$lib/export/docx";
import { buildImport, type DocxModel, type DocxPara } from "$lib/import/docx";

describe("the words of a part", () => {
  it("follow the language of the text, and the heading has its number and, when there is one, its title", () => {
    expect(partWord("fr")).toBe("Partie");
    expect(partWord("en")).toBe("Part");
    expect(partWord("fr-FR")).toBe("Partie");
    expect(partWord("en-US")).toBe("Part");
    expect(partHeading("Partie", 2, "Les Hauts-Plateaux")).toBe("Partie 2 – Les Hauts-Plateaux");
    expect(partHeading("Partie", 2, "  ")).toBe("Partie 2");
  });

  it("are taken off a heading that was written: only the title is left", () => {
    expect(stripPartPrefix("Partie 2 – Les Hauts-Plateaux")).toBe("Les Hauts-Plateaux");
    expect(stripPartPrefix("Part 12 - The Plateau")).toBe("The Plateau");
    expect(stripPartPrefix("Partie 1")).toBe("");
    expect(stripPartPrefix("Partie du monde")).toBe("Partie du monde");
  });
});

const FILE = "# Partie 2 – Les Hauts-Plateaux\n\n<!-- part -->\n";

describe("a part in a file", () => {
  it("is a heading with the line <!-- part --> under it, and nothing else: its title is what comes after its number", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(parsed).toEqual({ name: "Les Hauts-Plateaux", scenes: [], part: true });
    expect(parseChapter("# Partie 1\n\n<!-- part -->\n", DEFAULT_NUMBERING)).toEqual({ name: "", scenes: [], part: true });
  });

  it("is written with the number of its place, and without a dash when it has no title", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 0, 1, { number: 2, word: "Partie" })).toBe(FILE);
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 0, 1, { number: 5, word: "Part" })).toBe("# Part 5 – Les Hauts-Plateaux\n\n<!-- part -->\n");
    expect(serializeChapter({ name: "", scenes: [], part: true }, DEFAULT_NUMBERING, 0, 1, { number: 3, word: "Partie" })).toBe("# Partie 3\n\n<!-- part -->\n");
  });

  it("is a chapter after all when something was written under it", () => {
    const parsed = parseChapter("# Partie 1 – Titre\n\n<!-- part -->\n\n## -1- Une\n\nTexte.\n", DEFAULT_NUMBERING);
    expect(parsed.part).toBeUndefined();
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
const part = (id: string, file: string, name = ""): Chapter => chapter(id, file, [], { part: true, name });
const ctx = { numbering: DEFAULT_NUMBERING, real: true, now: new Date(2026, 9, 27, 10, 0), partWord: "Partie" };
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

describe("making parts", () => {
  it("inserts one before a chapter: it is Partie 1, with no title, and the chapters keep their numbers and the scenes theirs", () => {
    const p = plan(novel(), { kind: "insert-part", target: "c1", where: "before" });
    expect(p.chapters.map((c) => [c.chapter.part ? "part" : "chapter", c.filename])).toEqual([
      ["part", "01-untitled.md"],
      ["chapter", "02-a.md"],
      ["chapter", "03-b.md"],
      ["chapter", "04-c.md"]
    ]);
    expect(p.write.find((w) => w.filename === "01-untitled.md")!.text).toBe("# Partie 1\n\n<!-- part -->\n");
    expect(p.write.find((w) => w.filename === "02-a.md")!.text).toContain("# Chapitre 1 – C1");
    expect(p.write.find((w) => w.filename === "04-c.md")!.text).toContain("# Chapitre 3 – C3");
    expect(p.write.find((w) => w.filename === "04-c.md")!.text).toContain("## -3- Trois");
    expect(p.focusId).toBe(p.chapters[0].chapter.id);
  });

  it("numbers the parts by their order: a part inserted before another makes it Partie 2", () => {
    const chapters = [part("p1", "01-p.md", "Un"), ...novel().map((c, i) => ({ ...c, filename: `0${i + 2}-${c.id}.md` }))];
    const p = plan(chapters, { kind: "insert-part", target: "p1", where: "before" });
    expect(p.chapters.filter((c) => c.chapter.part)).toHaveLength(2);
    expect(p.write.find((w) => w.text.includes("Partie 2 – Un"))).toBeTruthy(); // the first one is now the second
    expect(p.write.find((w) => w.text.startsWith("# Partie 1\n"))).toBeTruthy();
  });

  it("moves, and renumbers the parts it passes; moving a part changes which chapters it groups, not the chapters", () => {
    const chapters = [part("p1", "01-p.md", "Un"), chapter("c1", "02-a.md", [{ id: "s1", title: "Une", paragraphs: ["a"] }]), part("p2", "03-q.md", "Deux"), chapter("c2", "04-b.md", [{ id: "s2", title: "Deux", paragraphs: ["b"] }])];
    const p = plan(chapters, { kind: "move-chapter", id: "p2", target: "p1", where: "before" });
    expect(p.chapters.map((c) => c.chapter.id)).toEqual(["p2", "p1", "c1", "c2"]);
    expect(p.write.find((w) => w.text.includes("Partie 1 – Deux"))).toBeTruthy();
    expect(p.write.find((w) => w.text.includes("Partie 2 – Un"))).toBeTruthy();
  });

  it("is deleted alone: only its line goes, nothing is kept (it has no text), the chapters stay and the other parts are renumbered", () => {
    const chapters = [part("p1", "01-p.md", "Un"), chapter("c1", "02-a.md", [{ id: "s1", title: "Une", paragraphs: ["a"] }]), part("p2", "03-q.md", "Deux")];
    const p = plan(chapters, { kind: "delete", id: "p1" });
    expect(p.chapters.map((c) => c.chapter.id)).toEqual(["c1", "p2"]);
    expect(p.remove).toContain("01-p.md");
    expect(p.archive).toEqual([]);
    expect(p.write.find((w) => w.text.startsWith("# Partie 1 – Deux"))).toBeTruthy();
  });

  it("holds nothing: no scene, no text, no epigraph, no unnumbered chapter", () => {
    const chapters = [part("p1", "01-p.md", "Un"), ...novel()];
    for (const op of [
      { kind: "insert-scene", target: "p1", where: "end" },
      { kind: "insert-raw", target: "p1", where: "end" },
      { kind: "insert-epigraph", target: "p1" },
      { kind: "set-unnumbered", id: "p1", on: true },
      { kind: "move-scene", id: "s1", target: "p1", where: "into" },
      { kind: "copy-scene", id: "s1", target: "p1", where: "into" }
    ] as Parameters<typeof planStructure>[1][]) {
      expect(planStructure(chapters, op, ctx), JSON.stringify(op)).toHaveProperty("error");
    }
  });

  it("is copied as a part, with no copy mark on its title", () => {
    const p = plan([part("p1", "01-p.md", "Un"), ...novel()], { kind: "copy-chapter", id: "p1", target: "p1", where: "after" });
    expect(p.chapters[1].chapter.part).toBe(true);
    expect(p.chapters[1].chapter.name).toBe("Un");
    expect(p.write.find((w) => w.text.startsWith("# Partie 2 – Un"))).toBeTruthy();
  });
});

describe("the title of a part in the counts", () => {
  it("counts in the signs and the words while the titles of the parts are shown, and not when they are hidden", () => {
    const p = part("p1", "01-p.md", "Les Hauts-Plateaux");
    doc.partTitles = true;
    expect(doc.signsOfChapter(p)).toBe("Les Hauts-Plateaux".length);
    expect(doc.titleOf(p)).toBe("Les Hauts-Plateaux");
    doc.partTitles = false;
    expect(doc.signsOfChapter(p)).toBe(0);
    doc.partTitles = true;
    expect(doc.signsOfChapter(chapter("c", "02-c.md", [{ id: "s", title: "T", paragraphs: ["abc"] }]))).toBe(3); // (a chapter title does not count)
  });
});

describe("the counts of a part", () => {
  it("are those of its title and of the chapters it groups, up to the next part; what comes before the first part is in none", () => {
    const first = chapter("c0", "01-z.md", [{ id: "s0", title: "Z", paragraphs: ["zzz"] }]);
    const p1 = part("p1", "02-p.md", "Un deux");
    const a = chapter("c1", "03-a.md", [{ id: "s1", title: "Une", paragraphs: ["abcd efg"] }]);
    const free = chapter("c2", "04-t.md", [{ id: "s2", kind: "body", title: "", paragraphs: ["xy"] }], { unnumbered: true, sceneless: true });
    const p2 = part("p2", "05-q.md", "Trois");
    const b = chapter("c3", "06-b.md", [{ id: "s3", title: "Deux", paragraphs: ["hello you"] }]);
    const saved = doc.chapters;
    doc.chapters = [first, p1, a, free, p2, b];
    doc.partTitles = true;
    try {
      expect(doc.signsOfPart(p1)).toBe("Un deux".length + "abcd efg".length + "xy".length);
      expect(doc.wordsOfPart(p1)).toBe(2 + 2 + 1);
      expect(doc.signsOfPart(p2)).toBe("Trois".length + "hello you".length);
      expect(doc.wordsOfPart(p2)).toBe(1 + 2);
      doc.partTitles = false; // (a title that is hidden is not on the page: it does not count)
      expect(doc.signsOfPart(p1)).toBe("abcd efg".length + "xy".length);
    } finally {
      doc.chapters = saved;
      doc.partTitles = true;
    }
  });
});

describe("parts in the Word export", () => {
  const input = {
    projectTitle: "",
    chapters: [
      { name: "Les Hauts-Plateaux", part: true, scenes: [] },
      { name: "Le port", scenes: [{ title: "Une", paragraphs: ["texte"] }] },
      { name: "", part: true, scenes: [] },
      { name: "La mer", scenes: [{ title: "Deux", paragraphs: ["suite"] }] }
    ],
    numbering: DEFAULT_NUMBERING,
    chapterTitles: true,
    noChapters: false
  };

  it("are headings in the style Part, with their number and their title, and the chapters go on counting", () => {
    const out = buildExport(input, "", "fr-FR");
    expect(out.blocks.filter((b) => b.style === "Part" || b.style === "Heading1").map((b) => `${b.style}:${b.runs.map((r) => r.text).join("")}`)).toEqual([
      "Part:Partie 1 – Les Hauts-Plateaux",
      "Heading1:Chapitre 1 – Le port",
      "Part:Partie 2",
      "Heading1:Chapitre 2 – La mer"
    ]);
  });

  it("have no title when the titles of the parts are hidden, and are written in English for a text in English", () => {
    const hidden = buildExport({ ...input, partTitles: false }, "", "en-US");
    expect(hidden.blocks.filter((b) => b.style === "Part").map((b) => b.runs[0].text)).toEqual(["Part 1", "Part 2"]);
  });

  it("take the style of the template, or the chapter style without its number when that style numbers by itself", () => {
    const tpl = { text: "Corps", chapter: "Chapitre", chapterNumbered: true, scene: "Scene", sceneNumbered: true, bulletNumbered: false, footnoteText: "FootnoteText", footnoteReference: "FootnoteReference", headings: {} };
    const own = buildExport({ ...input, template: { ...tpl, part: "Partie" } }, "", "fr-FR").blocks.filter((b) => b.runs[0]?.text.startsWith("Partie"));
    expect(own.map((b) => [b.style, !!b.noNumber])).toEqual([["Partie", false], ["Partie", false]]);
    const without = buildExport({ ...input, template: tpl }, "", "fr-FR").blocks.filter((b) => b.runs[0]?.text.startsWith("Partie"));
    expect(without.map((b) => [b.style, !!b.noNumber])).toEqual([["Chapitre", true], ["Chapitre", true]]);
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

describe("parts in the Word import", () => {
  const r = buildImport(
    model([
      para("Partie 1 – Les Hauts-Plateaux", "Part"),
      para("Le port", "heading 1"),
      para("-1- Arrivée", "heading 2"),
      para("Il arriva."),
      para("Partie 2", "Partie"),
      para("Un mot sous la partie."),
      para("La mer", "heading 1"),
      para("-2- Départ", "heading 2"),
      para("Il partit.")
    ]),
    { interfaceLanguage: "fr" }
  )!;

  it("makes a part of a paragraph in the style Part or Partie, with the title that follows its number, and numbers the parts and the chapters apart", () => {
    expect(r.files.map((f) => f.filename)).toEqual(["01-part.md", "02-le-port.md", "03-part.md", "04-raw-text.md", "05-la-mer.md"]);
    expect(r.files[0].text).toBe("# Partie 1 – Les Hauts-Plateaux\n\n<!-- part -->\n");
    expect(r.files[2].text).toBe("# Partie 2\n\n<!-- part -->\n");
    expect(r.files[1].text.startsWith("# Chapitre 1 – Le port")).toBe(true);
    expect(r.files[4].text.startsWith("# Chapitre 2 – La mer")).toBe(true);
    expect(r.report.counts).toMatchObject({ chapters: 2, parts: 2, scenes: 2 });
  });

  it("keeps the text that was under a part, since a part has none: it is a raw text after it", () => {
    expect(r.files[3].text).toBe("<!-- raw -->\n\nUn mot sous la partie.\n");
  });
});

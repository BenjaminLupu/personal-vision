import { describe, expect, it } from "vitest";
import type { Chapter } from "$lib/stores/document.svelte";
import { DEFAULT_NUMBERING } from "./styles";
import { parseChapter } from "./markdown";
import { serializeChapter } from "./serialize";
import { countScenes, excerpt } from "./scenes";
import { planStructure, type Plan } from "./plan";
import { buildExport } from "$lib/export/docx";

const FILE = ["# Chapitre 1 – Titre", "", "## -1- Une", "", "Texte une.", "", "<!-- raw -->", "", "Du texte à ranger.", "", "Suite du texte.", "", "## -2- Deux", "", "Texte deux.", ""].join("\n");

describe("a raw text in a chapter file", () => {
  it("starts at a line <!-- raw -->, has no title, and runs to the next scene", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(parsed.scenes.map((s) => [s.kind ?? "scene", s.title, s.paragraphs])).toEqual([
      ["scene", "Une", ["Texte une."]],
      ["raw", "", ["Du texte à ranger.", "Suite du texte."]],
      ["scene", "Deux", ["Texte deux."]]
    ]);
    expect(parsed.raw).toBeUndefined();
  });

  it("is written back as it was read, and the scene numbers skip it", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 1, 1)).toBe(FILE);
    expect(countScenes(parsed.scenes)).toBe(2);
  });

  it("is told by its first words", () => {
    expect(excerpt(["", "Du texte à ranger, qui est long, très long, bien plus long que ce que la navigation peut montrer."], 30)).toBe("Du texte à ranger, qui est…");
    expect(excerpt([])).toBe("");
  });
});

describe("a raw text outside any chapter", () => {
  const ALONE = ["<!-- raw -->", "", "Tout le texte du Word.", "", "Encore du texte.", ""].join("\n");

  it("is a file without a chapter title that holds only a raw text", () => {
    const parsed = parseChapter(ALONE, DEFAULT_NUMBERING);
    expect(parsed.raw).toBe(true);
    expect(parsed.scenes.map((s) => s.paragraphs)).toEqual([["Tout le texte du Word.", "Encore du texte."]]);
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 0, 1)).toBe(ALONE);
  });

  it("is not one when the file has a chapter title or scenes", () => {
    expect(parseChapter("# C\n\n<!-- raw -->\n\nTexte.\n", DEFAULT_NUMBERING).raw).toBeUndefined();
    expect(parseChapter("<!-- raw -->\n\nTexte.\n\n## S\n\nAutre.\n", DEFAULT_NUMBERING).raw).toBeUndefined();
  });

  it("is not told apart from a chapter written the old way: text without a title is still a scene", () => {
    const parsed = parseChapter("# C\n\nTexte sans titre de scène.\n", DEFAULT_NUMBERING);
    expect(parsed.scenes.map((s) => [s.kind ?? "scene", s.title])).toEqual([["scene", "…"]]);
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
const ctx = { numbering: DEFAULT_NUMBERING, real: true, now: new Date(2026, 9, 9, 10, 0) };
const plan = (chapters: Chapter[], op: Parameters<typeof planStructure>[1]) => {
  const p = planStructure(chapters, op, ctx);
  if ("error" in p || "noop" in p) throw new Error(JSON.stringify(p));
  return p as Plan;
};
const novel = () => [
  chapter("c1", "01-a.md", [
    { id: "s1", title: "Une", paragraphs: ["avant"] },
    { id: "r1", kind: "raw", title: "", paragraphs: ["alpha", "beta"] },
    { id: "s2", title: "Deux", paragraphs: ["après"] }
  ]),
  chapter("c2", "02-b.md", [{ id: "s3", title: "Trois", paragraphs: ["fin"] }])
];

describe("making raw texts", () => {
  it("inserts one in a chapter, next to a scene or at its end", () => {
    const p = plan(novel(), { kind: "insert-raw", target: "s1", where: "after" });
    expect(p.chapters[0].scenes.map((s) => s.kind ?? "scene")).toEqual(["scene", "raw", "raw", "scene"]);
    const end = plan(novel(), { kind: "insert-raw", target: "c2", where: "end" });
    expect(end.chapters[1].scenes.map((s) => s.kind ?? "scene")).toEqual(["scene", "raw"]);
  });

  it("inserts one between two chapters, in a file of its own that takes a number but is not a chapter", () => {
    const p = plan(novel(), { kind: "insert-raw-chapter", target: "c1", where: "after" });
    expect(p.chapters.map((c) => [c.chapter.raw ? "raw" : "chapter", c.filename])).toEqual([
      ["chapter", "01-a.md"],
      ["raw", "02-sans-titre.md"],
      ["chapter", "03-b.md"]
    ]);
    const second = p.write.find((w) => w.filename === "03-b.md")!;
    expect(second.text).toContain("# Chapitre 2 – C2"); // the chapter after it is still the second chapter
    expect(p.write.find((w) => w.filename === "02-sans-titre.md")!.text).toBe("<!-- raw -->\n");
  });

  it("refuses a scene or an asterism outside a chapter", () => {
    const chapters = [chapter("c1", "01-a.md", [{ id: "r", kind: "raw", title: "", paragraphs: ["x"] }], true), ...novel().slice(1)];
    expect(planStructure(chapters, { kind: "insert-scene", target: "c1", where: "end" }, ctx)).toHaveProperty("error");
    expect(planStructure(chapters, { kind: "move-scene", id: "s3", target: "c1", where: "into" }, ctx)).toHaveProperty("error");
    expect(planStructure(chapters, { kind: "insert-asterism", id: "r", before: ["a"], after: ["b"] }, ctx)).toHaveProperty("error");
  });
});

describe("cutting a raw text", () => {
  it("makes a scene of what follows the cursor, in the same chapter", () => {
    const p = plan(novel(), { kind: "split-raw", id: "r1", before: ["alpha"], after: ["beta"], into: "scene" });
    expect(p.chapters[0].scenes.map((s) => [s.kind ?? "scene", s.title, s.paragraphs])).toEqual([
      ["scene", "Une", ["avant"]],
      ["raw", "", ["alpha"]],
      ["scene", "…", ["beta"]],
      ["scene", "Deux", ["après"]]
    ]);
    expect(p.write[0].text).toContain("## -2- …");
    expect(p.write[0].text).toContain("## -3- Deux"); // the scenes after it are renumbered
  });

  it("turns a whole raw text into a scene: nothing is left before the cut", () => {
    const p = plan(novel(), { kind: "split-raw", id: "r1", before: [], after: ["alpha", "beta"], into: "scene" });
    expect(p.chapters[0].scenes.map((s) => [s.kind ?? "scene", s.paragraphs])).toEqual([
      ["scene", ["avant"]],
      ["scene", ["alpha", "beta"]],
      ["scene", ["après"]]
    ]);
  });

  it("starts a chapter at the cursor that takes the rest of the chapter with it", () => {
    const p = plan(novel(), { kind: "split-raw", id: "r1", before: ["alpha"], after: ["beta"], into: "chapter" });
    expect(p.chapters.map((c) => c.scenes.map((s) => s.kind ?? s.title))).toEqual([["Une", "raw"], ["raw", "Deux"], ["Trois"]]);
    expect(p.chapters[1].chapter.name).toBe("…");
    const text = p.write.find((w) => w.text.includes("Chapitre 2 – …"))!.text;
    expect(text).toContain("<!-- raw -->\n\nbeta");
    expect(text).toContain("## -2- Deux");
    expect(p.write.find((w) => w.filename.startsWith("03"))!.text).toContain("# Chapitre 3 – C2");
  });

  it("turns a raw text outside a chapter into a chapter, in the same file, or cuts it in two", () => {
    const chapters = [chapter("c1", "01-a.md", [{ id: "r", kind: "raw", title: "", paragraphs: ["x", "y"] }], true), ...novel().slice(1)];
    const whole = plan(chapters, { kind: "split-raw", id: "r", before: [], after: ["x", "y"], into: "chapter" });
    expect(whole.chapters.map((c) => !!c.raw)).toEqual([false, false]);
    expect(whole.write[0].text).toBe("# Chapitre 1 – …\n\n<!-- raw -->\n\nx\n\ny\n");
    const cut = plan(chapters, { kind: "split-raw", id: "r", before: ["x"], after: ["y"], into: "chapter" });
    expect(cut.chapters.map((c) => !!c.raw)).toEqual([true, false, false]);
    expect(cut.write.find((w) => w.text.includes("Chapitre 1 – …"))!.text).toContain("<!-- raw -->\n\ny");
    expect(planStructure(chapters, { kind: "split-raw", id: "r", before: ["x"], after: ["y"], into: "scene" }, ctx)).toHaveProperty("error");
  });

  it("is refused outside a raw text", () => {
    expect(planStructure(novel(), { kind: "split-raw", id: "s1", before: [], after: ["avant"], into: "scene" }, ctx)).toHaveProperty("error");
  });
});

describe("raw texts and the rest of the structure", () => {
  it("do not count in the numbering of the chapters", () => {
    const chapters = [chapter("r0", "01-raw.md", [{ id: "r", kind: "raw", title: "", paragraphs: ["x"] }], true), chapter("c1", "02-a.md", [{ id: "s1", title: "Une", paragraphs: ["a"] }])];
    const p = plan(chapters, { kind: "insert-scene", target: "c1", where: "end" });
    expect(p.write[0].text).toContain("# Chapitre 1 – C1");
  });

  it("are deleted whole and kept in little-darlings, without a heading", () => {
    const p = plan(novel(), { kind: "delete", id: "r1" });
    expect(p.chapters[0].scenes.map((s) => s.kind ?? "scene")).toEqual(["scene", "scene"]);
    expect(p.archive[0].name).toContain("texte brut");
    expect(p.archive[0].text).toBe("alpha\n\nbeta\n");
    const chapters = [chapter("c0", "01-raw.md", [{ id: "r", kind: "raw", title: "", paragraphs: ["x"] }], true), ...novel()];
    const gone = plan(chapters, { kind: "delete", id: "r" });
    expect(gone.chapters).toHaveLength(2);
    expect(gone.remove).toContain("01-raw.md");
  });

  it("are copied without a copy mark", () => {
    const p = plan(novel(), { kind: "copy-scene", id: "r1", target: "r1", where: "after" });
    const [, original, copy] = p.chapters[0].scenes;
    expect([copy.kind, copy.title, copy.paragraphs]).toEqual([original.kind, "", original.paragraphs]);
  });
});

describe("raw texts in the Word export", () => {
  it("have no heading and no number: their paragraphs follow what comes before", () => {
    const out = buildExport({
      projectTitle: "",
      chapters: [
        { name: "A", scenes: [{ title: "Une", paragraphs: ["avant"] }, { kind: "raw", title: "", paragraphs: ["brut"] }] },
        { name: "…", raw: true, scenes: [{ kind: "raw", title: "", paragraphs: ["seul"] }] },
        { name: "B", scenes: [{ title: "Deux", paragraphs: ["après"] }] }
      ],
      numbering: DEFAULT_NUMBERING,
      chapterTitles: true,
      noChapters: false
    });
    expect(out.blocks.map((b) => `${b.style}:${b.runs.map((r) => r.text).join("")}`)).toEqual([
      "Heading1:Chapitre 1 – A",
      "Heading2:-1- Une",
      "Normal:avant",
      "Normal:brut",
      "Normal:seul",
      "Heading1:Chapitre 2 – B",
      "Heading2:-2- Deux",
      "Normal:après"
    ]);
  });
});

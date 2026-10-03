import { describe, expect, it } from "vitest";
import type { Chapter } from "$lib/stores/document.svelte";
import { DEFAULT_NUMBERING } from "./styles";
import { parseChapter } from "./markdown";
import { serializeChapter } from "./serialize";
import { countScenes } from "./scenes";
import { planStructure, type Plan } from "./plan";

const FILE = ["# Chapitre 1 – Titre", "", "## -1- Une", "", "Premier texte.", "", "* * *", "", "## -2- Deux", "", "Second texte.", ""].join("\n");

describe("an asterism in a chapter file", () => {
  it("is a line of its own between two scenes", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(parsed.scenes.map((s) => [s.kind ?? "scene", s.title, s.paragraphs])).toEqual([
      ["scene", "Une", ["Premier texte."]],
      ["asterism", "*", []],
      ["scene", "Deux", ["Second texte."]]
    ]);
  });

  it("ends the scene before it: text after it with no title of its own starts a scene with the default title", () => {
    const parsed = parseChapter("# C\n\n## Une\n\nA\n\n* * *\n\nB\n", DEFAULT_NUMBERING);
    expect(parsed.scenes.map((s) => [s.kind ?? "scene", s.title, s.paragraphs])).toEqual([
      ["scene", "Une", ["A"]],
      ["asterism", "*", []],
      ["scene", "…", ["B"]]
    ]);
  });

  it("is written back as it was read, and the scene numbers skip it", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 1, 1)).toBe(FILE);
    expect(countScenes(parsed.scenes)).toBe(2);
    // a chapter that follows starts counting after the two scenes, not after three items
    expect(serializeChapter({ name: "Suite", scenes: [{ title: "Trois", paragraphs: ["x"] }] }, DEFAULT_NUMBERING, 2, 1 + countScenes(parsed.scenes))).toContain("## -3- Trois");
  });

  it("is not mistaken for text typed by the author: a paragraph of stars is escaped", () => {
    const written = serializeChapter({ name: "C", scenes: [{ title: "S", paragraphs: ["\\* \\* \\*"] }] }, DEFAULT_NUMBERING, 1, 1);
    expect(parseChapter(written, DEFAULT_NUMBERING).scenes[0].kind).toBeUndefined();
  });
});

const chapter = (): Chapter => ({
  id: "c1",
  filename: "01-a.md",
  name: "A",
  unloaded: false,
  mounted: false,
  savedText: "on disk",
  scenes: [
    { id: "s1", title: "Une", collapsed: false, paragraphs: ["avant", "après"] },
    { id: "star", kind: "asterism", title: "*", collapsed: false, paragraphs: [] },
    { id: "s2", title: "Deux", collapsed: false, paragraphs: ["texte"] }
  ]
});
const ctx = { numbering: DEFAULT_NUMBERING, real: true, now: new Date(2026, 9, 3, 14, 32) };
const plan = (chapters: Chapter[], op: Parameters<typeof planStructure>[1]) => {
  const p = planStructure(chapters, op, ctx);
  if ("error" in p || "noop" in p) throw new Error(JSON.stringify(p));
  return p as Plan;
};

describe("the asterism button", () => {
  it("cuts the scene at the cursor: the first part stays, an asterism, then a new scene with the default title", () => {
    const chapters = [chapter()];
    const p = plan(chapters, { kind: "insert-asterism", id: "s1", before: ["avant"], after: ["après"] });
    const items = p.chapters[0].scenes;
    expect(items.map((s) => [s.kind ?? "scene", s.title, s.paragraphs])).toEqual([
      ["scene", "Une", ["avant"]],
      ["asterism", "*", []],
      ["scene", "…", ["après"]],
      ["asterism", "*", []],
      ["scene", "Deux", ["texte"]]
    ]);
    expect(items[0].id).toBe("s1"); // the scene keeps its identity, its editor starts again from the new text
    expect(items[0].rev).toBe(1);
    expect(p.focusId).toBe(items[2].id);
    expect(p.write[0].text).toContain("* * *");
    expect(p.write[0].text).toContain("## -2- …");
    expect(p.write[0].text).toContain("## -3- Deux"); // the asterisms are not counted
    expect(chapters[0].scenes).toHaveLength(3); // the document is not touched
  });

  it("refuses to be placed in an asterism", () => {
    expect(planStructure([chapter()], { kind: "insert-asterism", id: "star", before: [], after: [] }, ctx)).toHaveProperty("error");
  });
});

describe("an asterism is handled like a scene", () => {
  it("can be deleted without leaving anything in little-darlings", () => {
    const p = plan([chapter()], { kind: "delete", id: "star" });
    expect(p.chapters[0].scenes.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(p.archive).toEqual([]);
    expect(p.write[0].text).not.toContain("* * *");
  });

  it("can be moved to the start of the chapter, and the numbers still skip it", () => {
    const p = plan([chapter()], { kind: "move-scene", id: "star", target: "s1", where: "before" });
    expect(p.chapters[0].scenes.map((s) => s.id)).toEqual(["star", "s1", "s2"]);
    expect(p.write[0].text).toContain("## -1- Une");
    expect(p.write[0].text).toContain("## -2- Deux");
  });

  it("is copied as an asterism, without \"(copie)\" in its title", () => {
    const p = plan([chapter()], { kind: "copy-scene", id: "star", target: "s2", where: "after" });
    const copy = p.chapters[0].scenes[3];
    expect([copy.kind, copy.title]).toEqual(["asterism", "*"]);
    expect(p.createdId).toBe(copy.id);
  });
});

describe("adding an asterism from the navigation", () => {
  it("goes before or after a scene without touching any text", () => {
    const chapters = [chapter()];
    const after = plan(chapters, { kind: "add-asterism", target: "s2", where: "after" });
    expect(after.chapters[0].scenes.map((s) => s.kind ?? s.id)).toEqual(["s1", "asterism", "s2", "asterism"]);
    expect(after.focusId).toBe(after.chapters[0].scenes[3].id);
    const before = plan(chapters, { kind: "add-asterism", target: "s1", where: "before" });
    expect(before.chapters[0].scenes.map((s) => s.kind ?? s.id)).toEqual(["asterism", "s1", "asterism", "s2"]);
    expect(before.write[0].text.startsWith("# Chapitre 1 – A\n\n* * *\n\n## -1- Une")).toBe(true);
    expect(chapters[0].scenes).toHaveLength(3);
  });

  it("is refused in a chapter that cannot be rewritten", () => {
    const chapters = [chapter()];
    chapters[0].note = "illisible";
    expect(planStructure(chapters, { kind: "add-asterism", target: "s1", where: "after" }, ctx)).toHaveProperty("error");
  });
});

describe("the asterism button, depending on where the cursor is", () => {
  const kinds = (p: Plan) => p.chapters[0].scenes.map((s) => s.kind ?? s.id);
  const only = (scenes: Chapter["scenes"]): Chapter[] => [{ ...chapter(), scenes }];
  const scene = (id: string, paragraphs = ["texte"]) => ({ id, title: id, collapsed: false, paragraphs });
  const star = { id: "star", kind: "asterism" as const, title: "*", collapsed: false, paragraphs: [] };

  it("at the end of a scene that another scene follows: just the asterism, no new scene", () => {
    const p = plan([chapter()].map((c) => ({ ...c, scenes: [scene("s1"), scene("s2")] })), { kind: "insert-asterism", id: "s1", before: ["texte"], after: [] });
    expect(kinds(p)).toEqual(["s1", "asterism", "s2"]);
    expect(p.focusId).toBe("s2"); // the cursor goes to the start of the scene that follows
    expect(p.chapters[0].scenes[0].rev).toBeUndefined(); // the text is untouched: its editor is not rebuilt
  });

  it("at the end of the last scene: the asterism and an empty scene to carry on in", () => {
    const p = plan(only([scene("s1")]), { kind: "insert-asterism", id: "s1", before: ["texte"], after: [] });
    expect(kinds(p)).toEqual(["s1", "asterism", p.chapters[0].scenes[2].id]);
    expect(p.chapters[0].scenes[2]).toMatchObject({ title: "…", paragraphs: [] });
    expect(p.focusId).toBe(p.chapters[0].scenes[2].id);
  });

  it("at the very start of a scene: the asterism goes before it, nothing is cut and no scene is left empty", () => {
    const p = plan(only([scene("s1"), scene("s2")]), { kind: "insert-asterism", id: "s2", before: [], after: ["texte"] });
    expect(kinds(p)).toEqual(["s1", "asterism", "s2"]);
    expect(p.focusId).toBe("s2");
  });

  it("in an empty scene it counts as the end", () => {
    const p = plan(only([scene("s1", []), scene("s2")]), { kind: "insert-asterism", id: "s1", before: [], after: [] });
    expect(kinds(p)).toEqual(["s1", "asterism", "s2"]);
  });

  it("does nothing, with a message, where an asterism already is next to the place", () => {
    const atEnd = planStructure(only([scene("s1"), star, scene("s2")]), { kind: "insert-asterism", id: "s1", before: ["texte"], after: [] }, ctx);
    expect(atEnd).toEqual({ error: "Il y a déjà un astérisme ici." });
    const atStart = planStructure(only([scene("s1"), star, scene("s2")]), { kind: "insert-asterism", id: "s2", before: [], after: ["texte"] }, ctx);
    expect(atStart).toEqual({ error: "Il y a déjà un astérisme ici." });
    // from the navigation too
    expect(planStructure(only([scene("s1"), star, scene("s2")]), { kind: "add-asterism", target: "s1", where: "after" }, ctx)).toEqual({ error: "Il y a déjà un astérisme ici." });
  });

  it("in the middle of the text still cuts the scene in two", () => {
    const p = plan(only([scene("s1", ["a", "b"]), scene("s2")]), { kind: "insert-asterism", id: "s1", before: ["a"], after: ["b"] });
    expect(kinds(p).slice(0, 2)).toEqual(["s1", "asterism"]);
    expect(p.chapters[0].scenes[2].paragraphs).toEqual(["b"]);
    expect(p.chapters[0].scenes).toHaveLength(4);
  });
});

describe("an asterism before the first scene of a chapter", () => {
  const two = (): Chapter[] => [
    { ...chapter(), id: "c1", filename: "01-a.md", scenes: [{ id: "a1", title: "A1", collapsed: false, paragraphs: ["x"] }] },
    { ...chapter(), id: "c2", filename: "02-b.md", name: "B", scenes: [{ id: "b1", title: "B1", collapsed: false, paragraphs: ["y"] }] }
  ];
  const ids = (p: Plan, i: number) => p.chapters[i].scenes.map((s) => s.kind ?? s.id);

  it("(the button, cursor at the very start) goes at the end of the chapter before", () => {
    const p = plan(two(), { kind: "insert-asterism", id: "b1", before: [], after: ["y"] });
    expect(ids(p, 0)).toEqual(["a1", "asterism"]);
    expect(ids(p, 1)).toEqual(["b1"]); // nothing between the title of the chapter and its first scene
    expect(p.focusId).toBe("b1");
    expect(p.write.map((w) => w.filename)).toEqual(["01-a.md"]);
  });

  it("(the navigation menu, before the first scene) too", () => {
    const p = plan(two(), { kind: "add-asterism", target: "b1", where: "before" });
    expect(ids(p, 0)).toEqual(["a1", "asterism"]);
    expect(ids(p, 1)).toEqual(["b1"]);
  });

  it("in the first chapter there is nothing before: it stays at the start", () => {
    const p = plan(two(), { kind: "insert-asterism", id: "a1", before: [], after: ["x"] });
    expect(ids(p, 0)).toEqual(["asterism", "a1"]);
  });

  it("is refused where the chapter before already ends with one, or cannot be rewritten", () => {
    const withStar = two();
    withStar[0].scenes.push({ id: "star", kind: "asterism", title: "*", collapsed: false, paragraphs: [] });
    expect(planStructure(withStar, { kind: "insert-asterism", id: "b1", before: [], after: ["y"] }, ctx)).toEqual({ error: "Il y a déjà un astérisme ici." });
    const unavailable = two();
    unavailable[0].note = "illisible";
    expect(planStructure(unavailable, { kind: "add-asterism", target: "b1", where: "before" }, ctx)).toHaveProperty("error");
  });
});

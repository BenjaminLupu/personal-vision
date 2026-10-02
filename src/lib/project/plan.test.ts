import { describe, expect, it } from "vitest";
import type { Chapter } from "$lib/stores/document.svelte";
import { DEFAULT_NUMBERING } from "./styles";
import { filenameFor, planStructure, stamp, fileSafe, type Plan } from "./plan";

/** A chapter file as the project would hold it: `n` scenes of one paragraph each. */
const chapter = (file: string, name: string, scenes: number): Chapter => ({
  id: "id-" + file,
  filename: file,
  name,
  unloaded: false,
  mounted: false,
  savedText: "on disk",
  scenes: Array.from({ length: scenes }, (_, i) => ({ id: `${file}/s${i}`, title: `S ${name} ${i}`, collapsed: false, paragraphs: [`texte ${name} ${i}`] }))
});
const project = () => [chapter("01-alpha.md", "A", 2), chapter("02-beta.md", "B", 2), chapter("03-gamma.md", "C", 1)];
const ctx = { numbering: DEFAULT_NUMBERING, real: true, now: new Date(2026, 9, 3, 14, 32) };
const plan = (chapters: Chapter[], op: Parameters<typeof planStructure>[1]) => {
  const p = planStructure(chapters, op, ctx);
  if ("noop" in p) throw new Error("nothing to do");
  if ("error" in p) throw new Error(p.error);
  return p as Plan;
};

describe("file names", () => {
  it("only the numeric prefix follows the rank", () => {
    expect(filenameFor(3, 2, "02-la-traversee.md")).toBe("03-la-traversee.md");
    expect(filenameFor(3, 2, "2_x.MD")).toBe("03_x.MD");
    expect(filenameFor(3, 2, "05.md")).toBe("03.md");
    expect(filenameFor(3, 2, "intro.md")).toBe("03-intro.md");
    expect(filenameFor(12, 3, "11-x.md")).toBe("012-x.md");
    expect(filenameFor(4, 2)).toBe("04-sans-titre.md");
  });
  it("names what is cut out with the date and time", () => {
    expect(stamp(new Date(2026, 9, 3, 9, 5))).toBe("03-10-2026 09-05");
    expect(fileSafe('Qui ? « Lui » / "elle": *oui*')).toBe("Qui « Lui » elle oui");
    expect(fileSafe("///")).toBe("…");
  });
});

describe("inserting a chapter", () => {
  it("renumbers the chapters after it, their titles included", () => {
    const p = plan(project(), { kind: "insert-chapter", target: "id-01-alpha.md", where: "after" });
    expect(p.chapters.map((c) => c.filename)).toEqual(["01-alpha.md", "02-sans-titre.md", "03-beta.md", "04-gamma.md"]);
    expect(p.write.map((w) => w.filename)).toEqual(["02-sans-titre.md", "03-beta.md", "04-gamma.md"]); // the first one is untouched
    expect(p.remove).toEqual(["02-beta.md", "03-gamma.md"]);
    expect(p.write[0].text).toBe("# Chapitre 2 – …\n\n## -3- …\n"); // a new chapter comes with a scene
    expect(p.write[1].text.startsWith("# Chapitre 3 – B\n")).toBe(true);
    expect(p.focusId).toBe(p.chapters[1].scenes[0].id);
  });

  it("goes first with 'before' and last without a target", () => {
    expect(plan(project(), { kind: "insert-chapter", target: "id-01-alpha.md", where: "before" }).chapters[0].filename).toBe("01-sans-titre.md");
    expect(plan(project(), { kind: "insert-chapter", target: null, where: "after" }).chapters[3].filename).toBe("04-sans-titre.md");
  });

  it("writes nothing but the new chapter when it goes last", () => {
    const p = plan(project(), { kind: "insert-chapter", target: null, where: "after" });
    expect(p.write.map((w) => w.filename)).toEqual(["04-sans-titre.md"]);
    expect(p.remove).toEqual([]);
  });

  it("widens every number when the hundredth chapter arrives", () => {
    const many = Array.from({ length: 99 }, (_, i) => chapter(`${String(i + 1).padStart(2, "0")}-c.md`, `C${i}`, 0));
    const p = plan(many, { kind: "insert-chapter", target: null, where: "after" });
    expect(p.chapters[0].filename).toBe("001-c.md");
    expect(p.chapters[99].filename).toBe("100-sans-titre.md");
  });
});

describe("inserting a scene", () => {
  it("shifts the scene numbers of the following chapters, and only theirs", () => {
    const p = plan(project(), { kind: "insert-scene", target: "01-alpha.md/s0", where: "after" });
    expect(p.chapters.map((c) => c.filename)).toEqual(["01-alpha.md", "02-beta.md", "03-gamma.md"]); // no file changes name
    expect(p.write.map((w) => w.filename)).toEqual(["01-alpha.md", "02-beta.md", "03-gamma.md"]);
    expect(p.remove).toEqual([]);
    expect(p.write[0].text).toContain("## -2- …");
    expect(p.write[1].text).toContain("## -4- S B 0"); // was 3
    expect(p.chapters[0].scenes.map((s) => s.title)).toEqual(["S A 0", "…", "S A 1"]);
    expect(p.focusId).toBe(p.chapters[0].scenes[1].id);
  });

  it("adds at the end of a chapter on request, leaving the earlier chapters alone", () => {
    const p = plan(project(), { kind: "insert-scene", target: "id-02-beta.md", where: "end" });
    expect(p.write.map((w) => w.filename)).toEqual(["02-beta.md", "03-gamma.md"]);
    expect(p.chapters[1].scenes.at(-1)?.title).toBe("…");
  });

  it("does not touch the chapters in the document", () => {
    const chapters = project();
    plan(chapters, { kind: "insert-scene", target: "id-01-alpha.md", where: "end" });
    expect(chapters[0].scenes).toHaveLength(2);
  });
});

describe("deleting", () => {
  it("keeps the text of a scene in little-darlings and renumbers what follows", () => {
    const p = plan(project(), { kind: "delete", id: "02-beta.md/s0" });
    expect(p.archive).toEqual([{ name: "03-10-2026 14-32 - scène - S B 0.md", text: "## S B 0\n\ntexte B 0\n" }]);
    expect(p.write.map((w) => w.filename)).toEqual(["02-beta.md", "03-gamma.md"]);
    expect(p.focusId).toBe("02-beta.md/s1");
    expect(p.removedIds).toEqual(["02-beta.md/s0"]);
  });

  it("keeps nothing of a scene that has no text", () => {
    const chapters = project();
    chapters[1].scenes[0].paragraphs = [];
    expect(plan(chapters, { kind: "delete", id: "02-beta.md/s0" }).archive).toEqual([]);
  });

  it("lets a chapter lose its last scene, and sends the cursor to the chapter", () => {
    const p = plan(project(), { kind: "delete", id: "03-gamma.md/s0" });
    expect(p.chapters[2].scenes).toEqual([]);
    expect(p.write[0].text).toBe("# Chapitre 3 – C\n");
    expect(p.focusId).toBe("id-03-gamma.md");
  });

  it("moves a deleted chapter's file to little-darlings as it was, and renames the later ones", () => {
    const p = plan(project(), { kind: "delete", id: "id-01-alpha.md" });
    expect(p.archive).toEqual([{ name: "03-10-2026 14-32 - chapitre - 01-alpha.md", text: "on disk" }]);
    expect(p.chapters.map((c) => c.filename)).toEqual(["01-beta.md", "02-gamma.md"]);
    expect([...p.remove].sort()).toEqual(["01-alpha.md", "02-beta.md", "03-gamma.md"]);
    expect(p.write.map((w) => w.filename)).toEqual(["01-beta.md", "02-gamma.md"]);
    expect(p.write[0].text.startsWith("# Chapitre 1 – B\n")).toBe(true);
    expect(p.focusId).toBe("id-02-beta.md");
    expect(p.removedIds).toContain("01-alpha.md/s1");
  });

  it("archives nothing for a chapter without text, but still removes its file", () => {
    const chapters = [chapter("01-a.md", "A", 1), chapter("02-b.md", "B", 1)];
    chapters[0].scenes[0].paragraphs = [];
    const p = plan(chapters, { kind: "delete", id: "id-01-a.md" });
    expect(p.archive).toEqual([]);
    expect(p.remove).toContain("01-a.md");
  });
});

describe("chapters that cannot be rewritten", () => {
  it("refuses to renumber an online-only chapter, but leaves it alone when it keeps its place", () => {
    const chapters = project();
    chapters[2].unloaded = true;
    chapters[2].scenes = [];
    const before = planStructure(chapters, { kind: "insert-chapter", target: "id-01-alpha.md", where: "after" }, ctx);
    expect(before).toHaveProperty("error");
    const after = plan(chapters, { kind: "insert-scene", target: "id-01-alpha.md", where: "end" });
    expect(after.write.map((w) => w.filename)).toEqual(["01-alpha.md", "02-beta.md"]); // the online-only chapter is left as it is
    expect(planStructure(chapters, { kind: "delete", id: "id-03-gamma.md" }, ctx)).toHaveProperty("error");
  });

  it("without a project, only the document changes", () => {
    const chapters = project().map((c) => ({ ...c, filename: undefined }));
    const p = planStructure(chapters, { kind: "delete", id: chapters[0].scenes[0].id }, { ...ctx, real: false }) as Plan;
    expect(p.write).toEqual([]);
    expect(p.archive).toEqual([]);
    expect(p.remove).toEqual([]);
  });
});

describe("moving a chapter", () => {
  it("renames and renumbers every chapter between the old and the new place", () => {
    const p = plan(project(), { kind: "move-chapter", id: "id-03-gamma.md", target: "id-01-alpha.md", where: "before" });
    expect(p.chapters.map((c) => c.filename)).toEqual(["01-gamma.md", "02-alpha.md", "03-beta.md"]);
    expect(p.write.map((w) => w.filename)).toEqual(["01-gamma.md", "02-alpha.md", "03-beta.md"]);
    expect([...p.remove].sort()).toEqual(["01-alpha.md", "02-beta.md", "03-gamma.md"]);
    expect(p.write[0].text.startsWith("# Chapitre 1 – C\n\n## -1- S C 0")).toBe(true);
    expect(p.write[1].text).toContain("## -2- S A 0"); // the scenes of the chapters that moved down are renumbered too
    expect(p.archive).toEqual([]);
  });

  it("does nothing when it is dropped where it already is", () => {
    expect(planStructure(project(), { kind: "move-chapter", id: "id-02-beta.md", target: "id-01-alpha.md", where: "after" }, ctx)).toEqual({ noop: true });
    expect(planStructure(project(), { kind: "move-chapter", id: "id-02-beta.md", target: "id-02-beta.md", where: "after" }, ctx)).toEqual({ noop: true });
  });

  it("refuses to move an online-only chapter, or to shift one", () => {
    const chapters = project();
    chapters[1].unloaded = true;
    chapters[1].scenes = [];
    expect(planStructure(chapters, { kind: "move-chapter", id: "id-02-beta.md", target: "id-01-alpha.md", where: "before" }, ctx)).toHaveProperty("error");
    expect(planStructure(chapters, { kind: "move-chapter", id: "id-03-gamma.md", target: "id-01-alpha.md", where: "before" }, ctx)).toHaveProperty("error");
  });
});

describe("moving a scene", () => {
  it("takes it to another chapter and rewrites both, and the chapters between", () => {
    const p = plan(project(), { kind: "move-scene", id: "03-gamma.md/s0", target: "id-01-alpha.md", where: "into" });
    expect(p.chapters[0].scenes.map((s) => s.id)).toEqual(["01-alpha.md/s0", "01-alpha.md/s1", "03-gamma.md/s0"]);
    expect(p.chapters[2].scenes).toEqual([]);
    expect(p.write.map((w) => w.filename)).toEqual(["01-alpha.md", "02-beta.md", "03-gamma.md"]);
    expect(p.write[2].text).toBe("# Chapitre 3 – C\n"); // the chapter it left is now empty
    expect(p.write[1].text).toContain("## -4- S B 0"); // beta's scenes come after one more
  });

  it("reorders inside a chapter", () => {
    const p = plan(project(), { kind: "move-scene", id: "01-alpha.md/s1", target: "01-alpha.md/s0", where: "before" });
    expect(p.chapters[0].scenes.map((s) => s.id)).toEqual(["01-alpha.md/s1", "01-alpha.md/s0"]);
    expect(p.write.map((w) => w.filename)).toEqual(["01-alpha.md"]); // nothing else changes
    expect(p.write[0].text).toContain("## -1- S A 1");
  });

  it("does nothing when dropped next to where it already is", () => {
    expect(planStructure(project(), { kind: "move-scene", id: "01-alpha.md/s0", target: "01-alpha.md/s1", where: "before" }, ctx)).toEqual({ noop: true });
    expect(planStructure(project(), { kind: "move-scene", id: "01-alpha.md/s1", target: "id-01-alpha.md", where: "into" }, ctx)).toEqual({ noop: true });
    expect(planStructure(project(), { kind: "move-scene", id: "01-alpha.md/s0", target: "01-alpha.md/s0", where: "after" }, ctx)).toEqual({ noop: true });
  });

  it("refuses to go in or out of an online-only chapter", () => {
    const chapters = project();
    chapters[2].unloaded = true;
    chapters[2].scenes = [];
    expect(planStructure(chapters, { kind: "move-scene", id: "01-alpha.md/s0", target: "id-03-gamma.md", where: "into" }, ctx)).toHaveProperty("error");
  });
});

describe("copying", () => {
  it("copies a chapter after another: same text, a title that tells it apart, the original's name without its number", () => {
    const chapters = project();
    const p = plan(chapters, { kind: "copy-chapter", id: "id-02-beta.md", target: "id-01-alpha.md", where: "after" });
    expect(p.chapters.map((c) => c.filename)).toEqual(["01-alpha.md", "02-beta.md", "03-beta.md", "04-gamma.md"]);
    const copy = p.chapters[1];
    expect(copy.chapter.name).toBe("B (copie)");
    expect(copy.scenes.map((s) => s.title)).toEqual(["S B 0", "S B 1"]); // the scenes inside keep their titles
    expect(copy.scenes.map((s) => s.paragraphs)).toEqual(chapters[1].scenes.map((s) => s.paragraphs));
    expect(copy.scenes.every((s, i) => s.id !== chapters[1].scenes[i].id)).toBe(true);
    expect(p.createdId).toBe(copy.chapter.id);
    expect(p.write[0].filename).toBe("02-beta.md");
    expect(p.write[0].text.startsWith("# Chapitre 2 – B (copie)\n")).toBe(true);
    expect(p.remove).toEqual(["02-beta.md", "03-gamma.md"]); // the disk side skips the names that are written again
    expect(p.archive).toEqual([]);
  });

  it("copies a scene after another, or at the end of a chapter, without touching the original", () => {
    const chapters = project();
    const after = plan(chapters, { kind: "copy-scene", id: "01-alpha.md/s0", target: "02-beta.md/s1", where: "after" });
    expect(after.chapters[1].scenes.map((s) => s.title)).toEqual(["S B 0", "S B 1", "S A 0 (copie)"]);
    expect(after.chapters[0].scenes).toBe(chapters[0].scenes);
    const into = plan(chapters, { kind: "copy-scene", id: "01-alpha.md/s0", target: "id-03-gamma.md", where: "into" });
    expect(into.chapters[2].scenes.map((s) => s.title)).toEqual(["S C 0", "S A 0 (copie)"]);
    expect(into.createdId).toBe(into.chapters[2].scenes[1].id);
  });

  it("copies into the same chapter", () => {
    const p = plan(project(), { kind: "copy-scene", id: "01-alpha.md/s0", target: "01-alpha.md/s0", where: "after" });
    expect(p.chapters[0].scenes.map((s) => s.title)).toEqual(["S A 0", "S A 0 (copie)", "S A 1"]);
  });

  it("refuses to copy an online-only chapter", () => {
    const chapters = project();
    chapters[2].unloaded = true;
    chapters[2].scenes = [];
    expect(planStructure(chapters, { kind: "copy-chapter", id: "id-03-gamma.md", target: "id-01-alpha.md", where: "after" }, ctx)).toHaveProperty("error");
  });
});

describe("Sc and Cp: the line at the cursor becomes a title", () => {
  const cut = { id: "02-beta.md/s0", title: "Le titre", before: ["avant"], after: ["après 1", "après 2"] };

  it("Sc cuts the scene in two: the first part keeps the title, the second goes under the new one", () => {
    const chapters = project();
    const p = plan(chapters, { kind: "split-scene", ...cut });
    expect(p.chapters[1].scenes.map((s) => [s.title, s.paragraphs])).toEqual([
      ["S B 0", ["avant"]],
      ["Le titre", ["après 1", "après 2"]],
      ["S B 1", ["texte B 1"]]
    ]);
    expect(p.chapters[1].scenes[0].id).toBe("02-beta.md/s0"); // the scene keeps its identity
    expect(p.chapters[1].rebuild).toBe(true);
    expect(p.focusId).toBe(p.chapters[1].scenes[1].id);
    expect(p.write.map((w) => w.filename)).toEqual(["02-beta.md", "03-gamma.md"]); // later scene numbers shift
    expect(p.write[0].text).toContain("## -4- Le titre");
    expect(p.write[1].text).toContain("## -6- S C 0");
    expect(chapters[1].scenes[0].paragraphs).toEqual(["texte B 0"]); // the document is not touched
  });

  it("Sc on a line with no text gives the default title", () => {
    const p = plan(project(), { kind: "split-scene", ...cut, title: "   " });
    expect(p.chapters[1].scenes[1].title).toBe("…");
  });

  it("Cp cuts the chapter there: the rest of the scene and the scenes after it go into a new chapter", () => {
    const p = plan(project(), { kind: "split-chapter", ...cut });
    expect(p.chapters.map((c) => c.filename)).toEqual(["01-alpha.md", "02-beta.md", "03-sans-titre.md", "04-gamma.md"]);
    expect(p.chapters[1].scenes.map((s) => [s.title, s.paragraphs])).toEqual([["S B 0", ["avant"]]]);
    const created = p.chapters[2];
    expect(created.chapter.name).toBe("Le titre");
    expect(created.scenes.map((s) => [s.title, s.paragraphs])).toEqual([
      ["S B 0", ["après 1", "après 2"]], // the same title as the scene it was cut from
      ["S B 1", ["texte B 1"]]
    ]);
    expect(created.scenes[1].id).toBe("02-beta.md/s1"); // later scenes just change chapter
    expect(p.write.map((w) => w.filename)).toEqual(["02-beta.md", "03-sans-titre.md", "04-gamma.md"]);
    expect(p.write[1].text.startsWith("# Chapitre 3 – Le titre\n\n## -4- S B 0")).toBe(true);
    expect(p.focusId).toBe(created.scenes[0].id);
  });

  it("refuses to cut a chapter that cannot be rewritten", () => {
    const chapters = project();
    chapters[1].note = "illisible";
    expect(planStructure(chapters, { kind: "split-scene", ...cut }, ctx)).toHaveProperty("error");
  });
});

import { describe, expect, it } from "vitest";
import { parseComments, serializeComments } from "./format";
import { makeAnchor, makeTitleAnchor } from "./anchor";
import { dateLabel, type Comment } from "./model";
import { locateAnchor, type ChapterLike } from "$lib/exchange/locate";
import { blockText } from "$lib/search/engine";

const chapters = (): ChapterLike[] => [
  {
    id: "c0",
    name: "Départ",
    filename: "01-depart.md",
    unloaded: false,
    scenes: [
      {
        id: "s0",
        title: "Le port",
        paragraphs: ["Il dit non. Il dit non encore.", "Elle sourit et part[^n1] vite.", "Oui.", "Oui."],
        notes: [{ label: "n1", paragraphs: ["Voir plus loin, vraiment plus loin."] }]
      },
      { id: "s1", title: "La nuit", paragraphs: ["Le vent tourna.", "Il dit non."] }
    ]
  },
  { id: "c1", name: "Arrivée", filename: "02-arrivee.md", unloaded: false, scenes: [{ id: "s2", title: "Le quai", paragraphs: ["Fin."] }] }
];

const target = (sceneId: string, block: number, needle: string, from = 0, note?: string) => {
  const sc = chapters().flatMap((c) => c.scenes).find((s) => s.id === sceneId)!;
  const markdown = note ? sc.notes!.find((n) => n.label === note)!.paragraphs[block] : sc.paragraphs[block];
  const plain = blockText(markdown);
  const start = plain.indexOf(needle, from);
  return { sceneId, block, start, end: start + needle.length, ...(note ? { note } : {}) };
};

describe("the anchor of a comment", () => {
  it("is the passage and the least words around it that tell it from the others", () => {
    const a = makeAnchor(chapters(), target("s0", 0, "Il dit non."))!;
    // "Il dit non." is twice in the paragraph ("Il dit non encore."): the words after it tell them apart
    expect(a.text).toBe("Il dit non.");
    expect(a).toMatchObject({ file: "01-depart.md", scene: "-1- Le port", paragraph: 0 });
    expect(a.aroundBefore + a.text + a.aroundAfter).not.toBe(a.text);
    const found = locateAnchor(chapters(), a);
    expect(found).toMatchObject({ ok: true, place: { sceneId: "s0", block: 0, start: 0, end: 11 } });
  });

  it("is found again for a passage that is in a note, and in a paragraph of the second chapter", () => {
    const note = makeAnchor(chapters(), target("s0", 0, "plus loin", 0, "n1"))!;
    expect(note.note).toBe("n1");
    expect(locateAnchor(chapters(), note)).toMatchObject({ ok: true, place: { sceneId: "s0", note: "n1", block: 0 } });
    const second = makeAnchor(chapters(), target("s2", 0, "Fin."))!;
    expect(second).toMatchObject({ file: "02-arrivee.md", scene: "-3- Le quai" });
    expect(locateAnchor(chapters(), second)).toMatchObject({ ok: true, place: { sceneId: "s2" } });
  });

  it("tells two identical paragraphs apart by the place of the paragraph", () => {
    const first = makeAnchor(chapters(), target("s0", 2, "Oui."))!;
    const second = makeAnchor(chapters(), target("s0", 3, "Oui."))!;
    expect(locateAnchor(chapters(), first)).toMatchObject({ ok: true, place: { block: 2 } });
    expect(locateAnchor(chapters(), second)).toMatchObject({ ok: true, place: { block: 3 } });
  });

  it("is a point when nothing is selected, and a comment on a passage may cross the call of a note", () => {
    const point = makeAnchor(chapters(), target("s1", 0, "vent", 0))!;
    const at = { ...point, text: "", aroundBefore: "Le ", aroundAfter: "vent tourna." };
    expect(locateAnchor(chapters(), at)).toMatchObject({ ok: true, place: { start: 3, end: 3 } });
    const across = makeAnchor(chapters(), target("s0", 1, "part vite"))!;
    expect(locateAnchor(chapters(), across)).toMatchObject({ ok: true, place: { block: 1 } });
  });

  it("follows its scene when the scene is renamed, and its chapter when the file is renumbered", () => {
    const a = makeAnchor(chapters(), target("s1", 0, "Le vent tourna."))!;
    const moved = chapters();
    moved[0].scenes[1].title = "La grande nuit";
    moved[0].filename = "03-depart.md";
    expect(locateAnchor(moved, a)).toMatchObject({ ok: true, place: { sceneId: "s1" } });
  });

  it("makes an orphan of a comment whose passage was changed or whose scene is gone", () => {
    const a = makeAnchor(chapters(), target("s1", 0, "Le vent tourna."))!;
    const edited = chapters();
    edited[0].scenes[1].paragraphs[0] = "Le vent changea.";
    const lost = locateAnchor(edited, a);
    expect(lost.ok).toBe(false);
    const gone = chapters();
    gone[0].scenes.splice(1, 1);
    expect(locateAnchor(gone, a).ok).toBe(false);
  });

  it("is a comment on a title: of a scene, of a chapter, of the project", () => {
    const scene = makeTitleAnchor(chapters(), "s1", "scene")!;
    const chapter = makeTitleAnchor(chapters(), "s1", "chapter")!;
    const project = makeTitleAnchor(chapters(), "s1", "project")!;
    expect(locateAnchor(chapters(), scene)).toMatchObject({ ok: true, place: { sceneId: "s1", title: "scene" } });
    expect(locateAnchor(chapters(), chapter)).toMatchObject({ ok: true, place: { sceneId: "s0", title: "chapter" } });
    expect(locateAnchor(chapters(), project)).toMatchObject({ ok: true, place: { title: "project" } });
  });
});

describe("the anchor of a comment on words of a title", () => {
  it("is the words and the least around them that tell them apart; the whole title when they are all of it", () => {
    const words = makeTitleAnchor(chapters(), "s0", "scene", { title: "Le port", start: 3, end: 7 })!;
    expect(words).toMatchObject({ title: "scene", text: "port" });
    expect(locateAnchor(chapters(), words)).toMatchObject({ ok: true, place: { sceneId: "s0", title: "scene", start: 3, end: 7 } });
    const whole = makeTitleAnchor(chapters(), "s0", "scene", { title: "Le port", start: 0, end: 7 })!;
    expect(whole.text).toBe("");
    expect(makeTitleAnchor(chapters(), "s0", "scene", { title: "Le port", start: 2, end: 2 })!.text).toBe("");
    // the same word twice: the words around tell them apart
    const twice = makeTitleAnchor(chapters(), "s0", "scene", { title: "la mer et la terre", start: 10, end: 12 })!;
    expect(twice.aroundBefore.length + twice.aroundAfter.length).toBeGreaterThan(0);
    expect("la mer et la terre".indexOf(twice.aroundBefore + twice.text + twice.aroundAfter)).toBe(10 - twice.aroundBefore.length);
  });

  it("is found in the title of a scene, of a chapter, of the project; it is an orphan when the words are gone", () => {
    const scene = makeTitleAnchor(chapters(), "s0", "scene", { title: "Le port", start: 3, end: 7 })!;
    const chapter = makeTitleAnchor(chapters(), "s0", "chapter", { title: "Départ", start: 0, end: 3 })!;
    const project = makeTitleAnchor(chapters(), "s0", "project", { title: "La mer", start: 3, end: 6 })!;
    expect(locateAnchor(chapters(), chapter)).toMatchObject({ ok: true, place: { sceneId: "s0", title: "chapter", start: 0, end: 3 } });
    expect(locateAnchor(chapters(), project, "La mer")).toMatchObject({ ok: true, place: { title: "project", start: 3, end: 6 } });
    expect(locateAnchor(chapters(), project, "Autre").ok).toBe(false);
    const edited = chapters();
    edited[0].scenes[0].title = "Le quai";
    expect(locateAnchor(edited, scene).ok).toBe(false);
  });

  it("is written to the file with its words, and read back", () => {
    const anchor = makeTitleAnchor(chapters(), "s0", "scene", { title: "Le port", start: 3, end: 7 })!;
    const c: Comment = { id: "c9", by: "A", at: "2026-10-10T08:04:05Z", body: "Le mot ?", anchor, replies: [] };
    const { comments } = parseComments(serializeComments([c]));
    expect(comments[0].anchor).toEqual(anchor);
  });
});

describe("the file of the comments", () => {
  const anchor = makeAnchor(chapters(), target("s0", 0, "Il dit non."))!;
  const comment = (): Comment => ({
    id: "c1",
    by: "Marie",
    at: "2026-10-10T08:04:05Z",
    body: "Un tiret serait mieux ?\nOu une virgule.",
    anchor,
    replies: [
      { id: "r1", by: "Paul", at: "2026-10-10T09:00:00Z", body: "D'accord." },
      { id: "r2", by: "Marie", at: "2026-10-11T10:00:00Z", body: "Merci", edited: "2026-10-11T10:05:00Z" }
    ],
    done: true,
    closed: { by: "Paul", at: "2026-10-12T08:00:00Z" },
    wordKey: "w1234"
  });

  it("is written and read back, with the replies, the state and the identity of a Word comment", () => {
    const text = serializeComments([comment()]);
    expect(text).toContain("around_before:");
    const { comments, problems } = parseComments(text);
    expect(problems).toEqual([]);
    expect(comments).toEqual([comment()]);
  });

  it("keeps a comment on a title without a text", () => {
    const title: Comment = { id: "c9", by: "A", at: "2026-10-10T08:04:05Z", body: "Le titre ?", anchor: makeTitleAnchor(chapters(), "s1", "chapter")!, replies: [] };
    const { comments } = parseComments(serializeComments([title]));
    expect(comments[0].anchor).toMatchObject({ title: "chapter", file: "01-depart.md" });
  });

  it("leaves out what cannot be read, says it, and keeps the rest", () => {
    const good = serializeComments([comment()]).replace("comments:\n", "comments:\n  - id: \"x\"\n    body: \"no author, no place\"\n");
    const { comments, problems } = parseComments(good);
    expect(comments.map((c) => c.id)).toEqual(["c1"]);
    expect(problems).toHaveLength(1);
    expect(parseComments("not: [valid").problems).toHaveLength(1);
    expect(parseComments("").comments).toEqual([]);
    expect(parseComments("version: 1\ncomments: []\n").comments).toEqual([]);
  });

  it("does not read the same id twice", () => {
    const one = comment();
    const text = serializeComments([one, { ...one, replies: [] }]);
    expect(parseComments(text).comments).toHaveLength(1);
  });
});

describe("what is shown of a comment", () => {
  it("shows its date as jj/mm/aaaa hh:mm", () => {
    expect(dateLabel(new Date(2026, 9, 10, 8, 4).toISOString())).toBe("10/10/2026 08:04");
    expect(dateLabel("not a date")).toBe("");
  });
});

describe("a comment over several paragraphs", () => {
  const story = (paragraphs = ["Le vent tourna avant midi.", "Il *dit* non[^n1].", "", "Puis la nuit vint."]): ChapterLike[] => [
    { id: "c", name: "Un", filename: "01-a.md", unloaded: false, scenes: [{ id: "s", title: "T", paragraphs, notes: [{ label: "n1", paragraphs: ["Une note.", "Sa suite."] }] }] }
  ];
  const span = { sceneId: "s", block: 0, start: 8, endBlock: 3, end: 7 };

  it("keeps the words of each paragraph, with how many there are, and is found again", () => {
    const a = makeAnchor(story(), span)!;
    expect(a).toMatchObject({ text: "tourna avant midi.\n\nIl dit non.\n\n\n\nPuis la", paragraph: 0, span: 4 });
    expect(locateAnchor(story(), a)).toEqual({ ok: true, place: { sceneId: "s", block: 0, start: 8, endBlock: 3, end: 7 } });
  });

  it("is written in the file and read back", () => {
    const comment: Comment = { id: "c1", by: "Marie", at: "2026-12-25T10:00:00Z", body: "Trop long ?", anchor: makeAnchor(story(), span)!, replies: [] };
    const text = serializeComments([comment]);
    expect(text).toContain("span: 4");
    expect(parseComments(text).comments).toEqual([comment]);
  });

  it("is told apart from the same words elsewhere, and is to be attached when one of its paragraphs changed", () => {
    const twice = ["Oui.", "Non.", "Oui.", "Non."];
    const a = makeAnchor(story(twice), { sceneId: "s", block: 2, start: 0, endBlock: 3, end: 4 })!;
    expect(locateAnchor(story(twice), a)).toMatchObject({ ok: true, place: { block: 2, endBlock: 3 } });
    const b = makeAnchor(story(), span)!;
    expect(locateAnchor(story(["Le vent tourna avant midi.", "Il dit oui.", "", "Puis la nuit vint."]), b).ok).toBe(false);
  });

  it("is found all the same when an earlier version wrote the file without the number of paragraphs", () => {
    const { span: _span, ...older } = makeAnchor(story(), span)!;
    expect(locateAnchor(story(), older)).toMatchObject({ ok: true, place: { block: 0, start: 8, endBlock: 3, end: 7 } });
  });

  it("can be in a footnote of several paragraphs", () => {
    const a = makeAnchor(story(), { sceneId: "s", note: "n1", block: 0, start: 4, endBlock: 1, end: 2 })!;
    expect(a).toMatchObject({ text: "note.\n\nSa", span: 2, note: "n1" });
    expect(locateAnchor(story(), a)).toMatchObject({ ok: true, place: { block: 0, start: 4, endBlock: 1, end: 2, note: "n1" } });
  });
});

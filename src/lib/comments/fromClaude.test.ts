import { describe, expect, it } from "vitest";
import { locateAnchor, type ChapterLike } from "$lib/exchange/locate";
import { parseBatch, parseNoted, serializeDecisions, type ClaudeComment } from "$lib/exchange/format";
import { anchorOfClaudeComment } from "./fromClaude";

const chapters: ChapterLike[] = [
  {
    id: "c1",
    filename: "01-depart.md",
    name: "Le départ",
    unloaded: false,
    scenes: [
      {
        id: "s1",
        title: "Le port",
        paragraphs: ["La lumière du port était *lumineuse*.[^n1]", "Aldric avait vingt ans."],
        notes: [{ label: "n1", paragraphs: ["Le port fut bâti en 1612."] }]
      }
    ]
  }
];

const comment = (over: Partial<ClaudeComment> = {}): ClaudeComment => ({
  id: "d1",
  file: "01-depart.md",
  scene: "-1- Le port",
  aroundBefore: "Aldric avait ",
  text: "vingt ans",
  aroundAfter: ".",
  body: "Plus haut il en avait trente.",
  ...over
});

describe("the anchor of a comment of Claude", () => {
  it("is the one of the passage in the text", () => {
    const anchor = anchorOfClaudeComment(chapters, comment());
    const found = locateAnchor(chapters, anchor);
    expect(found.ok && found.place).toMatchObject({ sceneId: "s1", block: 1, start: 13, end: 22 });
    expect(anchor.note).toBeUndefined();
  });

  it("reads the words without the marks of the formatting", () => {
    const anchor = anchorOfClaudeComment(chapters, comment({ aroundBefore: "du port était ", text: "*lumineuse*", aroundAfter: "." }));
    expect(anchor.text).toBe("lumineuse");
    expect(locateAnchor(chapters, anchor).ok).toBe(true);
  });

  it("finds a passage of a footnote, and says which one", () => {
    const anchor = anchorOfClaudeComment(chapters, comment({ aroundBefore: "bâti en ", text: "1612", aroundAfter: "." }));
    expect(anchor.note).toBe("n1");
    expect(locateAnchor(chapters, anchor).ok).toBe(true);
  });

  it("keeps the words it was given when the passage is not there any more", () => {
    const anchor = anchorOfClaudeComment(chapters, comment({ text: "cinquante ans" }));
    expect(anchor).toMatchObject({ file: "01-depart.md", scene: "-1- Le port", text: "cinquante ans" });
    expect(locateAnchor(chapters, anchor).ok).toBe(false);
  });

  it("is on a title: whole, or on words of it", () => {
    const whole = anchorOfClaudeComment(chapters, comment({ title: "scene", aroundBefore: "", text: "", aroundAfter: "" }));
    expect(whole).toMatchObject({ title: "scene", text: "" });
    expect(locateAnchor(chapters, whole).ok).toBe(true);
    const words = anchorOfClaudeComment(chapters, comment({ title: "chapter", scene: "[chapter]", aroundBefore: "Le ", text: "départ", aroundAfter: "" }));
    expect(words).toMatchObject({ title: "chapter", scene: "", text: "départ" });
    expect(locateAnchor(chapters, words).ok).toBe(true);
    const project = anchorOfClaudeComment(chapters, comment({ title: "project", scene: "[project]", aroundBefore: "", text: "", aroundAfter: "" }), "Mon roman");
    expect(project).toMatchObject({ title: "project", file: "", scene: "" });
    expect(locateAnchor(chapters, project, "Mon roman").ok).toBe(true);
  });
});

describe("a batch that points things out", () => {
  const entry = `  - id: d1\n    file: 01-depart.md\n    scene: "-1- Le port"\n    text: "vingt ans"\n    body: "Âge à vérifier."\n`;

  it("may have no change at all", () => {
    const read = parseBatch("a.yaml", `version: 1\ncomments:\n${entry}`);
    expect(read.ok && read.batch.changes).toEqual([]);
    expect(read.ok && read.batch.comments).toHaveLength(1);
  });

  it("is refused when a comment says nothing or is about nothing, or when an id is used twice", () => {
    expect(parseBatch("a.yaml", `changes: []\ncomments:\n${entry.replace('"Âge à vérifier."', '""')}`).ok).toBe(false);
    expect(parseBatch("a.yaml", `changes: []\ncomments:\n${entry.replace('"vingt ans"', '""')}`).ok).toBe(false);
    expect(parseBatch("a.yaml", `changes: []\ncomments:\n${entry}${entry}`).ok).toBe(false);
  });

  it("keeps with the decisions the comments that were made", () => {
    const text = serializeDecisions({}, [], {}, ["a/d1"]);
    expect(parseNoted(text)).toEqual(["a/d1"]);
    expect(parseNoted(serializeDecisions({}))).toEqual([]);
  });
});

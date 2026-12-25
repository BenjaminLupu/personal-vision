import { describe, expect, it } from "vitest";
import { buildExport, type ExportDoc, type Run } from "./docx";
import { withComments, type CommentInput } from "./comments";
import { withProposals, type ProposalInput } from "./proposals";
import { locate } from "$lib/exchange/locate";
import type { Change } from "$lib/exchange/format";
import { DEFAULT_NUMBERING } from "$lib/project/styles";

const scenes = [{ title: "Le port", paragraphs: ["Il dit non.", "Elle *sourit* et part[^n1] vite.", "Le vent tourna."], notes: [{ label: "n1", paragraphs: ["Voir plus loin, vraiment."] }] }];
const chapters: Parameters<typeof locate>[0] = [{ id: "c0", name: "Départ", filename: "01-a.md", unloaded: false, scenes: scenes.map((s, i) => ({ id: `s${i}`, ...s })) }];
const exported = (): ExportDoc => buildExport({ projectTitle: "La mer", numbering: DEFAULT_NUMBERING, chapterTitles: true, noChapters: false, chapters: [{ name: "Départ", scenes }] });

const base = { by: "Marie", at: "2026-10-10T08:04:05Z", body: "Un mot ?", done: false, replies: [], chapter: 0, scene: 0 };
const item = (over: Partial<CommentInput>): CommentInput => ({ ...base, place: { block: 0, start: 0, end: 0 }, text: "", ...over });
/** The runs of the block that starts with `startsWith`, written as a string: `[` and `]` are the marks of a range (`]` after its id). */
function shown(model: ExportDoc, startsWith: string): string[] {
  const block = model.blocks.find((b) => b.runs.map((r) => r.text).join("").startsWith(startsWith))!;
  return block.runs.map((r: Run) => (r.comment ? (r.comment.end ? `]${r.comment.id}` : `[${r.comment.id}`) : r.note !== undefined ? "^" : r.rev ? `${r.rev.kind}:${r.text}` : r.text));
}

describe("the comments of the project put in the exported document", () => {
  it("puts a comment around its words, with its author and its date; the text is the same", () => {
    const { model, report } = withComments(exported(), [item({ place: { block: 0, start: 7, end: 10 }, text: "non" })]);
    expect(shown(model, "Il dit")).toEqual(["Il dit ", "[0", "non", "]0", "."]);
    expect(model.comments).toEqual([{ id: 0, author: "Marie", date: "2026-10-10T08:04:05Z", text: "Un mot ?" }]);
    expect(report).toMatchObject({ exported: 1, replies: 0, orphans: 0, mismatch: 0 });
  });

  it("writes a thread: the comment, its replies with the same range, and a closed thread as resolved", () => {
    const { model, report } = withComments(exported(), [
      item({ place: { block: 0, start: 7, end: 10 }, text: "non", done: true, replies: [{ by: "Paul", at: "2026-10-11T09:00:00Z", body: "D'accord." }, { by: "Marie", at: "", body: "Merci." }] })
    ]);
    expect(shown(model, "Il dit")).toEqual(["Il dit ", "[0", "[1", "[2", "non", "]0", "]1", "]2", "."]);
    expect(model.comments).toEqual([
      { id: 0, author: "Marie", date: "2026-10-10T08:04:05Z", text: "Un mot ?", done: true },
      { id: 1, author: "Paul", date: "2026-10-11T09:00:00Z", text: "D'accord.", parent: 0 },
      { id: 2, author: "Marie", date: "", text: "Merci.", parent: 0 }
    ]);
    expect(report).toMatchObject({ exported: 1, replies: 2 });
  });

  it("finds the words in a paragraph with emphasis and the call of a note", () => {
    const { model } = withComments(exported(), [item({ place: { block: 1, start: 5, end: 14 }, text: "sourit et" })]);
    expect(shown(model, "Elle")).toEqual(["Elle ", "[0", "sourit", " et", "]0", " part", "^", " vite."]);
  });

  it("counts the text of the project, not the words that a proposal puts in, and goes after the tracked changes", () => {
    const change: Change = { id: "x", file: "01-a.md", scene: "-1- Le port", aroundBefore: "Il dit ", before: "non", after: "pas du tout", aroundAfter: ".", why: "" };
    const found = locate(chapters, change);
    if (!found.ok) throw new Error(found.reason);
    const proposal: ProposalInput = { change, place: found.place, chapter: 0, scene: 0, by: "Claude", date: "2026-10-10T08:04:05Z" };
    const withChanges = withProposals(exported(), [proposal], { comments: false }).model;
    // the comment is on "Il dit non." as the project holds it: the words taken out are in it, those put in are in it too (after them)
    const { model, report } = withComments(withChanges, [item({ place: { block: 0, start: 0, end: 11 }, text: "Il dit non." })]);
    expect(shown(model, "Il dit")).toEqual(["[0", "Il dit ", "del:non", "ins:pas du tout", ".", "]0"]);
    expect(report.exported).toBe(1);
    // and a comment on the full stop that follows the change
    const after = withComments(withChanges, [item({ place: { block: 0, start: 10, end: 11 }, text: "." })]).model;
    expect(shown(after, "Il dit")).toEqual(["Il dit ", "del:non", "ins:pas du tout", "[0", ".", "]0"]);
  });

  it("puts a comment on the words of a note", () => {
    const { model, report } = withComments(exported(), [item({ place: { block: 0, start: 16, end: 24, note: "n1" }, text: "vraiment" })]);
    const note = model.notes[0];
    expect(note.paragraphs[0].map((r) => (r.comment ? (r.comment.end ? "]" : "[") : r.text))).toEqual(["Voir plus loin, ", "[", "vraiment", "]", "."]);
    expect(report.exported).toBe(1);
  });

  it("puts a comment on a title: the words of it, or the whole of it; not on its numbering", () => {
    const words = withComments(exported(), [item({ place: { block: -1, start: 3, end: 7, title: "scene" }, text: "port" })]);
    const heading = words.model.blocks.find((b) => b.heading?.kind === "scene")!;
    expect(heading.runs.map((r) => (r.comment ? (r.comment.end ? "]" : "[") : r.text)).join("")).toMatch(/Le \[port\]$/);
    const whole = withComments(exported(), [item({ place: { block: -1, start: 0, end: 0, title: "scene" }, text: "" })]);
    const h2 = whole.model.blocks.find((b) => b.heading?.kind === "scene")!;
    expect(h2.runs.map((r) => (r.comment ? (r.comment.end ? "]" : "[") : r.text)).join("")).toMatch(/\[Le port\]$/);
    const project = withComments(exported(), [item({ place: { block: -1, start: 0, end: 0, title: "project" }, text: "" })]);
    expect(project.report.exported).toBe(1);
  });

  it("does not write a comment whose paragraph is not the one it expects, or whose title is not in the document", () => {
    const wrong = withComments(exported(), [item({ place: { block: 0, start: 7, end: 10 }, text: "oui" })]);
    expect(wrong.report).toMatchObject({ exported: 0, mismatch: 1 });
    expect(wrong.model.comments).toEqual([]);
    const hidden = buildExport({ projectTitle: "", numbering: DEFAULT_NUMBERING, chapterTitles: false, noChapters: false, chapters: [{ name: "Départ", scenes }] });
    const none = withComments(hidden, [item({ place: { block: -1, start: 0, end: 0, title: "chapter" }, text: "" })]);
    expect(none.report.titles).toBe(1);
  });
});

describe("a comment over several paragraphs in the exported document", () => {
  it("starts in the first paragraph and ends in the last one", () => {
    const { model, report } = withComments(exported(), [item({ place: { block: 0, start: 7, endBlock: 2, end: 7 }, text: "non.\n\nElle sourit et part vite.\n\nLe vent" })]);
    expect(report).toMatchObject({ exported: 1, mismatch: 0 });
    expect(shown(model, "Il dit")).toEqual(["Il dit ", "[0", "non."]);
    expect(shown(model, "Le vent")).toEqual(["Le vent", "]0", " tourna."]);
  });

  it("is left out when its paragraphs do not say what it expects", () => {
    const { report } = withComments(exported(), [item({ place: { block: 0, start: 7, endBlock: 2, end: 7 }, text: "autre chose\n\nLe vent" })]);
    expect(report).toMatchObject({ exported: 0, mismatch: 1 });
  });
});

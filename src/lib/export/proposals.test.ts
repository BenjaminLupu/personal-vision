import { describe, expect, it } from "vitest";
import { buildExport, type ExportDoc, type Run } from "./docx";
import { withProposals, wordDate, type ProposalInput } from "./proposals";
import { locate } from "$lib/exchange/locate";
import type { Change } from "$lib/exchange/format";
import { DEFAULT_NUMBERING } from "$lib/project/styles";

const scenes = [{ title: "Le port", paragraphs: ["Il dit non.", "Elle *sourit* et part[^n1] vite.", "Le vent tourna."], notes: [{ label: "n1", paragraphs: ["Voir plus loin."] }] }];
const chapters: Parameters<typeof locate>[0] = [{ id: "c0", name: "Départ", filename: "01-a.md", unloaded: false, scenes: scenes.map((s, i) => ({ id: `s${i}`, ...s })) }];
const exported = (): ExportDoc => buildExport({ projectTitle: "", numbering: DEFAULT_NUMBERING, chapterTitles: true, noChapters: false, chapters: [{ name: "Départ", scenes }] });

const change = (c: Partial<Change>): Change => ({ id: "x", file: "01-a.md", scene: "-1- Le port", aroundBefore: "", before: "", after: "", aroundAfter: "", why: "", ...c });
function input(c: Change, by = "Claude", date = "2026-10-10T08:04:05Z"): ProposalInput {
  const found = locate(chapters, c);
  expect(found.ok, found.ok ? "" : found.reason).toBe(true);
  if (!found.ok) throw new Error(found.reason);
  return { change: c, place: found.place, chapter: 0, scene: 0, by, date };
}
/** The runs of the paragraph that holds `text`, as `kind:text` (a run that is not a change is only its text). */
function runsOf(model: ExportDoc, startsWith: string): string[] {
  const block = model.blocks.find((b) => b.runs.map((r) => r.text).join("").startsWith(startsWith))!;
  return block.runs.map((r: Run) => (r.comment ? (r.comment.end ? "]" : "[") : r.note !== undefined ? (r.rev ? `${r.rev.kind}:^` : "^") : r.rev ? `${r.rev.kind}:${r.text}` : r.text));
}

describe("proposals put in the exported document as tracked changes", () => {
  it("writes a modification as the words taken out and the words put in, with the author and the date", () => {
    const item = input(change({ aroundBefore: "Il dit ", before: "non", after: "oui", aroundAfter: "." }));
    const { model, report } = withProposals(exported(), [item], { comments: false });
    expect(runsOf(model, "Il dit")).toEqual(["Il dit ", "del:non", "ins:oui", "."]);
    expect(model.blocks.find((b) => b.runs.some((r) => r.rev))!.runs[1].rev).toEqual({ kind: "del", author: "Claude", date: "2026-10-10T08:04:05Z" });
    expect(report).toMatchObject({ exported: 1, commented: 0, mismatch: 0 });
  });

  it("writes an insertion and a deletion, and keeps the emphasis of the new words", () => {
    const ins = input(change({ aroundBefore: "Il dit ", before: "", after: "*enfin* ", aroundAfter: "non" }));
    const del = input(change({ aroundBefore: "Le vent ", before: "tourna", after: "", aroundAfter: "." }));
    const { model } = withProposals(exported(), [ins, del], { comments: false });
    expect(runsOf(model, "Il dit")).toEqual(["Il dit ", "ins:enfin", "ins: ", "non."]);
    expect(runsOf(model, "Le vent")).toEqual(["Le vent ", "del:tourna", "."]);
    expect(model.blocks[2].runs[1]).toMatchObject({ em: true, rev: { kind: "ins" } });
  });

  it("keeps the call of a note where it is, and the text around it", () => {
    const item = input(change({ aroundBefore: "part", before: " vite", after: " lentement", aroundAfter: "." }));
    const { model, report } = withProposals(exported(), [item], { comments: false });
    expect(runsOf(model, "Elle")).toEqual(["Elle ", "sourit", " et part", "^", "del: vite", "ins: lentement", "."]);
    expect(report.exported).toBe(1);
  });

  it("puts the reason in a comment that holds the words, when it is asked for", () => {
    const item = input(change({ aroundBefore: "Il dit ", before: "non", after: "oui", aroundAfter: ".", why: "Plus affirmatif" }));
    const { model, report } = withProposals(exported(), [item], { comments: true });
    expect(runsOf(model, "Il dit")).toEqual(["Il dit ", "[", "del:non", "ins:oui", "]", "."]);
    expect(model.comments).toEqual([{ id: 0, author: "Claude", date: "2026-10-10T08:04:05Z", text: "Plus affirmatif" }]);
    expect(report.commented).toBe(1);
    const without = withProposals(exported(), [item], { comments: false });
    expect(without.model.comments).toEqual([]);
  });

  it("writes several changes of a paragraph, each from its own place", () => {
    const a = input(change({ aroundBefore: "Elle ", before: "sourit", after: "rit", aroundAfter: " et" }));
    const b = input(change({ aroundBefore: "part", before: " vite", after: "", aroundAfter: "." }));
    const { model, report } = withProposals(exported(), [b, a], { comments: false });
    expect(runsOf(model, "Elle")).toEqual(["Elle ", "del:sourit", "ins:rit", " et part", "^", "del: vite", "."]);
    expect(report.exported).toBe(2);
  });

  it("leaves out a proposal that starts inside another, and counts it", () => {
    const a = input(change({ aroundBefore: "Il ", before: "dit non", after: "répondit", aroundAfter: "." }));
    const b = input(change({ aroundBefore: "Il dit ", before: "non", after: "oui", aroundAfter: "." }));
    const { model, report } = withProposals(exported(), [a, b], { comments: false });
    expect(runsOf(model, "Il ")).toEqual(["Il ", "del:dit non", "ins:répondit", "."]);
    expect(report).toMatchObject({ exported: 1, overlapping: 1 });
  });

  it("does not touch the document it was given", () => {
    const doc = exported();
    const before = JSON.stringify(doc);
    withProposals(doc, [input(change({ aroundBefore: "Il dit ", before: "non", after: "oui", aroundAfter: "." }))], { comments: true });
    expect(JSON.stringify(doc)).toBe(before);
  });

  it("writes a date as Word does", () => {
    expect(wordDate("2026-10-10T08:04:05.154Z")).toBe("2026-10-10T08:04:05Z");
    expect(wordDate("")).toBe("");
    expect(wordDate("not a date")).toBe("");
  });
});

describe("whole paragraphs put in the exported document as tracked changes", () => {
  /** The paragraphs of the scene as `¶ins:` / `¶del:` for the ones whose mark is a change, with their runs. */
  function shape(model: ExportDoc): string[] {
    return model.blocks
      .filter((b) => b.style === "Normal" || b.style.startsWith("Heading3"))
      .map((b) => {
        const runs = b.runs.map((r) => (r.comment ? (r.comment.end ? "]" : "[") : r.note !== undefined ? (r.rev ? `${r.rev.kind}:^` : "^") : r.rev ? `${r.rev.kind}:${r.text}` : r.text)).join("|");
        return (b.mark ? `¶${b.mark.kind} ` : "") + runs;
      });
  }
  const para = (c: Partial<Change>) => input(change({ paragraphs: true, ...c }));

  it("writes a paragraph put in between two others, with its mark", () => {
    const { model, report } = withProposals(exported(), [para({ aroundBefore: "Il dit non.", before: "", after: "Un paragraphe de plus.", aroundAfter: "Elle" })], { comments: false });
    expect(shape(model)).toEqual(["Il dit non.", "¶ins ins:Un paragraphe de plus.", "Elle |sourit| et part|^| vite.", "Le vent tourna."]);
    expect(model.blocks.find((b) => b.mark)!.mark).toEqual({ kind: "ins", author: "Claude", date: "2026-10-10T08:04:05Z" });
    expect(report).toMatchObject({ exported: 1, mismatch: 0 });
  });

  it("writes a paragraph put in at the end of the scene, and an empty one", () => {
    const { model } = withProposals(exported(), [para({ aroundBefore: "Le vent tourna.", before: "", after: "Fin.\n\n&nbsp;" })], { comments: false });
    expect(shape(model).slice(-3)).toEqual(["Le vent tourna.", "¶ins ins:Fin.", "¶ins "]);
  });

  it("writes paragraphs taken out, whole, with their mark", () => {
    const { model } = withProposals(exported(), [para({ before: "Le vent tourna.", after: "", aroundBefore: "part vite." })], { comments: false });
    expect(shape(model)).toEqual(["Il dit non.", "Elle |sourit| et part|^| vite.", "¶del del:Le vent tourna."]);
  });

  it("writes a paragraph replaced by two others: the old one taken out, the new ones put in after it", () => {
    const { model } = withProposals(exported(), [para({ before: "Il dit non.", after: "Il répondit.\n\nPuis se tut." })], { comments: false });
    expect(shape(model)).toEqual(["¶del del:Il dit non.", "¶ins ins:Il répondit.", "¶ins ins:Puis se tut.", "Elle |sourit| et part|^| vite.", "Le vent tourna."]);
  });

  it("puts the reason in a comment that holds the paragraphs", () => {
    const item = para({ before: "Il dit non.", after: "Il répondit.", why: "Plus net" });
    const { model, report } = withProposals(exported(), [item], { comments: true });
    expect(shape(model).slice(0, 2)).toEqual(["¶del [|del:Il dit non.", "¶ins ins:Il répondit.|]"]);
    expect(model.comments).toEqual([{ id: 0, author: "Claude", date: "2026-10-10T08:04:05Z", text: "Plus net" }]);
    expect(report.commented).toBe(1);
  });

  it("leaves a change of a paragraph that is taken out to the one that takes it out, and counts the paragraph that holds a note call", () => {
    const taken = para({ before: "Il dit non.", after: "" });
    const inside = input(change({ aroundBefore: "Il dit ", before: "non", after: "oui", aroundAfter: "." }));
    const withCall = para({ before: "Le vent tourna.", after: "Le vent tourna[^n1] vite." });
    const { model, report } = withProposals(exported(), [taken, inside, withCall], { comments: false });
    expect(shape(model)[0]).toBe("¶del del:Il dit non.");
    expect(report).toMatchObject({ exported: 1, overlapping: 1, paragraphs: 1 });
  });
});

describe("titles, the text of notes and the calls of notes put in the exported document as tracked changes", () => {
  const headingRuns = (model: ExportDoc, startsWith: string) =>
    model.blocks.find((b) => b.heading && b.runs.map((r) => r.text).join("").startsWith(startsWith))!.runs.map((r) => (r.comment ? (r.comment.end ? "]" : "[") : r.rev ? `${r.rev.kind}:${r.text}` : r.text));

  it("writes the title of a scene and of a chapter, the number in front of it left as it is", () => {
    const scene = input(change({ scene: "-1- Le port", title: "scene", before: "Le port", after: "Le grand port" }));
    const chapter = input(change({ scene: "[chapter]", title: "chapter", before: "Départ", after: "Arrivée" }));
    const { model, report } = withProposals(exported(), [scene, chapter], { comments: false });
    expect(headingRuns(model, "-1-")).toEqual(["-1- ", "del:Le port", "ins:Le grand port"]);
    expect(headingRuns(model, "Chapitre 1")).toEqual(["Chapitre 1 – ", "del:Départ", "ins:Arrivée"]);
    expect(report).toMatchObject({ exported: 2, titles: 0, mismatch: 0 });
  });

  it("writes the title of the project, and puts the reason in a comment around it", () => {
    const doc = buildExport({ projectTitle: "Mon roman", numbering: DEFAULT_NUMBERING, chapterTitles: true, noChapters: false, chapters: [{ name: "Départ", scenes }] });
    const item: ProposalInput = { change: change({ scene: "[project]", title: "project", before: "Mon roman", after: "Le roman", why: "Plus court" }), place: { block: -1, start: 0, end: 0, title: "project" }, chapter: 0, scene: 0, by: "Marie", date: "" };
    const { model, report } = withProposals(doc, [item], { comments: true });
    expect(headingRuns(model, "Mon roman")).toEqual(["[", "del:Mon roman", "ins:Le roman", "]"]);
    expect(model.comments).toEqual([{ id: 0, author: "Marie", date: "", text: "Plus court" }]);
    expect(report.exported).toBe(1);
  });

  it("counts a title that is not in the document when the titles of the chapters are hidden", () => {
    const hidden = buildExport({ projectTitle: "", numbering: DEFAULT_NUMBERING, chapterTitles: false, noChapters: false, chapters: [{ name: "Départ", scenes }] });
    const chapter = input(change({ scene: "[chapter]", title: "chapter", before: "Départ", after: "Arrivée" }));
    const { report } = withProposals(hidden, [chapter], { comments: false });
    expect(report).toMatchObject({ exported: 0, titles: 1 });
  });

  it("writes a change in the text of a note, in the note of the document", () => {
    const item = input(change({ aroundBefore: "Voir ", before: "plus loin", after: "ailleurs", aroundAfter: "." }));
    expect(item.place.note).toBe("n1");
    const { model, report } = withProposals(exported(), [item], { comments: false });
    expect(model.notes[0].paragraphs[0].map((r) => (r.rev ? `${r.rev.kind}:${r.text}` : r.text))).toEqual(["Voir ", "del:plus loin", "ins:ailleurs", "."]);
    expect(report.exported).toBe(1);
  });

  it("writes a call taken out as a change of the call", () => {
    const item = input(change({ call: "remove", aroundBefore: "et part", aroundAfter: " vite" }));
    const { model, report } = withProposals(exported(), [item], { comments: false });
    expect(runsOf(model, "Elle")).toEqual(["Elle ", "sourit", " et part", "del:^", " vite."]);
    expect(report.exported).toBe(1);
  });

  it("writes a call put in with its note, both as put in, after the calls that are there", () => {
    const item = input(change({ call: "add", aroundBefore: "Le vent ", before: "", after: "Voir *ici*.", aroundAfter: "tourna." }));
    const { model, report } = withProposals(exported(), [item], { comments: false });
    expect(runsOf(model, "Le vent")).toEqual(["Le vent ", "ins:^", "tourna."]);
    const added = model.notes[1];
    expect(added.id).toBe(2);
    expect(added.rev?.kind).toBe("ins");
    expect(added.paragraphs[0].map((r) => `${r.rev?.kind}:${r.text}${r.em ? "*" : ""}`)).toEqual(["ins:Voir ", "ins:ici*", "ins:."]);
    expect(model.blocks.find((b) => b.runs.some((r) => r.note === 2))).toBeTruthy();
    expect(report.exported).toBe(1);
  });
});

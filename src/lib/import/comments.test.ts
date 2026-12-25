import { describe, expect, it } from "vitest";
import { parseChapter } from "$lib/project/markdown";
import { DEFAULT_NUMBERING } from "$lib/project/styles";
import { locateAnchor } from "$lib/exchange/locate";
import { blockText } from "$lib/search/engine";
import { buildImportWithRevisions, importedComments } from "./revisionsImport";
import { buildExport } from "$lib/export/docx";
import { commentsFromWord, findWords, originalOffset, tidyIndex } from "./comments";
import type { DocxComment, DocxCommentMark, DocxModel, DocxPara, DocxRun } from "./docx";
import type { ProjectChapter } from "./revisions";

const keep = (text: string): DocxRun => ({ text, em: false, strong: false });
const ins = (text: string): DocxRun => ({ text, em: false, strong: false, rev: { kind: "ins", author: "Paul", date: "2026-10-02T09:00:00Z" } });
const para = (style: string, runs: DocxRun[], comments: DocxCommentMark[] = []): DocxPara => ({ styles: [style], runs, ...(comments.length ? { comments } : {}) });
const range = (id: string, from: number, to: number): DocxCommentMark[] => [
  { id, end: false, at: from },
  { id, end: true, at: to }
];
const model = (paragraphs: DocxPara[], comments: DocxComment[]): DocxModel => ({
  language: "fr-FR",
  paragraphs,
  notes: {},
  styles: [],
  comments,
  ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: comments.length, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 }
});
const word = (id: string, author: string, text: string, extra: Partial<DocxComment> = {}): DocxComment => ({ id, author, date: "2026-10-05T08:00:00Z", text, done: false, ...extra });

function chaptersOf(files: { filename: string; text: string }[]): ProjectChapter[] {
  return files.map((f, i) => {
    const c = parseChapter(f.text, DEFAULT_NUMBERING);
    return { id: `c${i}`, name: c.name, filename: f.filename, unloaded: false as const, scenes: c.scenes.map((s, j) => ({ id: `c${i}s${j}`, title: s.title, kind: s.kind, paragraphs: [...s.paragraphs], notes: s.notes })) };
  });
}

describe("the comments of a Word document", () => {
  // "Il dit " (7) + a text put in "bien " (5) + "tout bas. Elle sourit et part vite." — the text before the changes is "Il dit tout bas. …"
  const body = [keep("Il dit "), ins("bien "), keep("tout bas. Elle sourit et part vite.")];
  const paragraphs = [
    para("heading 1", [keep("Le départ")]),
    para("heading 2", [keep("Le port")], range("3", 3, 7)),
    para("Normal", body, range("0", 12, 20)),
    para("Normal", [keep("La mer était calme, ")], [{ id: "4", end: false, at: 3 }]),
    para("Normal", [keep("le ciel clair.")], [{ id: "4", end: true, at: 7 }])
  ];
  const all = [
    word("0", "Marie", "Plutôt « chuchote ».", { done: true }),
    word("1", "Paul", "D'accord."),
    word("2", "Claude", "À retenir.", { parent: "0" }),
    word("3", "Marie", "Un titre à revoir."),
    word("4", "Paul", "Deux paragraphes."),
    word("5", "Marie", "Dans une note de bas de page.") // (no range in the body)
  ];
  all[1].parent = "0";

  const m = model(paragraphs, all);
  const made = buildImportWithRevisions(m, { interfaceLanguage: "fr" })!;
  const read = importedComments(m, made.result);
  const chapters = chaptersOf(made.result.files);
  const at = (i: number) => locateAnchor(chapters, read.comments[i].anchor, made.result.projectTitle);

  it("makes a thread of a comment and its replies, and a resolved thread is a closed one", () => {
    expect(read.report).toMatchObject({ threads: 4, replies: 2 });
    const first = read.comments[0];
    expect(first.by).toBe("Marie");
    expect(first.body).toBe("Plutôt « chuchote ».");
    expect(first.at).toBe("2026-10-05T08:00:00Z");
    expect(first.done).toBe(true);
    expect(first.replies.map((r) => [r.by, r.body])).toEqual([
      ["Paul", "D'accord."],
      ["Claude", "À retenir."]
    ]);
    expect(first.wordKey).toMatch(/^w/);
    expect(new Set([first.wordKey, ...first.replies.map((r) => r.wordKey)]).size).toBe(3);
  });

  it("puts a comment on its words, whatever the tracked changes put in before them", () => {
    const found = at(0);
    expect(found.ok).toBe(true);
    if (!found.ok) return;
    const scene = chapters[0].scenes.find((s) => s.id === found.place.sceneId)!;
    expect(blockText(scene.paragraphs[found.place.block]).slice(found.place.start, found.place.end)).toBe("tout bas");
  });

  it("puts a comment on the words of a title", () => {
    const found = at(1);
    expect(read.comments[1].anchor.title).toBe("scene");
    expect(found.ok && found.place.title).toBe("scene");
    expect(found.ok && [found.place.start, found.place.end]).toEqual([3, 7]); // « port »
    expect(read.report.onTitles).toBe(1);
  });

  it("keeps a range over two paragraphs whole", () => {
    const found = at(2);
    expect(found.ok).toBe(true);
    if (!found.ok) return;
    const scene = chapters[0].scenes.find((s) => s.id === found.place.sceneId)!;
    expect(found.place.endBlock).toBe(found.place.block + 1);
    expect(blockText(scene.paragraphs[found.place.block]).slice(found.place.start)).toBe("mer était calme,");
    expect(blockText(scene.paragraphs[found.place.endBlock!]).slice(0, found.place.end)).toBe("le ciel");
    expect(read.comments[2].anchor.text).toBe("mer était calme,\n\nle ciel");
  });

  it("keeps the first paragraph of a range that goes on into another scene", () => {
    const other = model(
      [
        para("heading 1", [keep("Le départ")]),
        para("heading 2", [keep("Le port")]),
        para("Normal", [keep("Avant la nuit.")], [{ id: "0", end: false, at: 6 }]),
        para("heading 2", [keep("La nuit")]),
        para("Normal", [keep("Après.")], [{ id: "0", end: true, at: 5 }])
      ],
      [word("0", "Paul", "Deux scènes.")]
    );
    const project = buildImportWithRevisions(other, { interfaceLanguage: "fr" })!;
    const [comment] = importedComments(other, project.result).comments;
    expect(comment.anchor.text).toBe("la nuit.");
    expect(comment.anchor.span).toBeUndefined();
  });

  it("keeps a comment that has no place, to be attached, in the scene nearest to it", () => {
    expect(read.report.toAttach).toBe(1);
    const lost = read.comments[3];
    expect(lost.body).toBe("Dans une note de bas de page.");
    expect(lost.anchor.file).not.toBe("");
    expect(lost.anchor.scene).not.toBe("");
    expect(locateAnchor(chapters, lost.anchor, made.result.projectTitle).ok).toBe(false);
  });

  it("gives the same keys when the same document is read again", () => {
    const again = importedComments(m, made.result);
    expect(again.comments.map((c) => c.wordKey)).toEqual(read.comments.map((c) => c.wordKey));
    expect(again.comments.map((c) => c.replies.map((r) => r.wordKey))).toEqual(read.comments.map((c) => c.replies.map((r) => r.wordKey)));
  });
});

describe("the name of the author of a comment that went to Word", () => {
  it("is written with (PersonalVision) after it, and read back without", async () => {
    const { nameInWord, nameFromWord } = await import("$lib/comments/model");
    expect(nameInWord({ by: "Marie" })).toBe("Marie (PersonalVision)");
    expect(nameInWord({ by: "Noëmie", wordKey: "wa" })).toBe("Noëmie"); // (it comes from Word: its name is its own)
    expect(nameFromWord("Marie (PersonalVision)")).toBe("Marie");
    expect(nameFromWord("Marie")).toBe("Marie");
    expect(nameFromWord("(PersonalVision)")).toBe("(PersonalVision)");
    const m = model([para("Normal", [keep("Il dit tout bas.")], range("0", 7, 15))], [word("0", "Marie (PersonalVision)", "À revoir"), word("1", "Paul", "D’accord", { parent: "0" })]);
    const made = buildImportWithRevisions(m, { interfaceLanguage: "fr" })!;
    const read = importedComments(m, made.result);
    expect(read.comments[0].by).toBe("Marie");
    expect(read.comments[0].replies[0].by).toBe("Paul");
  });
});

describe("the offsets in a paragraph", () => {
  it("does not count what was put in", () => {
    const runs: DocxRun[] = [keep("ab"), ins("XYZ"), keep("cdef")];
    expect([0, 2, 3, 5, 6, 9].map((n) => originalOffset(runs, n))).toEqual([0, 2, 2, 2, 3, 6]);
  });

  it("follows the tidying of the spaces", () => {
    expect(tidyIndex("  un  deux", 0)).toBe(0);
    expect(tidyIndex("  un  deux", 4)).toBe(2); // « un »
    expect(tidyIndex("  un  deux", 6)).toBe(3); // after the double space: one
    expect(tidyIndex("  un  deux", 10)).toBe(7);
  });

  it("finds words by their spelling, the nearest to where they were", () => {
    const text = "Il dit tout bas. Elle dit tout bas encore.";
    expect(findWords(text, "tout bas", 0)).toEqual({ start: 7, end: 15 });
    expect(findWords(text, "tout bas", 30)).toEqual({ start: 26, end: 34 });
    expect(findWords("l’eau claire", "l'eau", 0)).toEqual({ start: 0, end: 5 });
    expect(findWords(text, "absent", 0)).toBeNull();
  });
});

describe("the comments of a document that comes back from a reader", () => {
  it("puts a comment on the words of a title, after the number the export writes in front of it", () => {
    const scenes = [{ title: "Le port", paragraphs: ["Il dit tout bas.", "Elle sourit."] }];
    const built = buildExport({ projectTitle: "Le Livre", chapters: [{ name: "Le départ", scenes }], numbering: DEFAULT_NUMBERING, chapterTitles: true, noChapters: false });
    const chapters: ProjectChapter[] = [{ id: "c0", name: "Le départ", filename: "01-depart.md", unloaded: false, scenes: scenes.map((s, j) => ({ id: `c0s${j}`, title: s.title, paragraphs: s.paragraphs })) }];
    // the document is the export: each block a paragraph; the scene's heading holds a comment on « port », the second paragraph one on its start
    const paras = built.blocks.map((b) => para(b.heading ? "heading" : "Normal", [keep(b.runs.map((r) => r.text).join(""))]));
    const sceneHeading = built.blocks.findIndex((b) => b.heading?.kind === "scene");
    const prefix = built.blocks[sceneHeading].heading!.prefix.length;
    paras[sceneHeading].comments = range("0", prefix + 3, prefix + 7);
    const last = paras.length - 1;
    paras[last].comments = range("1", 0, 5);
    const m = model(paras, [word("0", "Marie", "Le port, vraiment ?"), word("1", "Marie", "Plus d’action.")]);
    const read = commentsFromWord(m, built, chapters, "Le Livre", { imported: false });
    expect(read.report).toMatchObject({ threads: 2, onTitles: 1, toAttach: 0 });
    expect(read.comments[0].anchor).toMatchObject({ title: "scene", text: "port" });
    const second = locateAnchor(chapters, read.comments[1].anchor, "Le Livre");
    expect(second.ok && [second.place.block, second.place.start, second.place.end]).toEqual([1, 0, 4]);
  });
});

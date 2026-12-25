// The comments of the project (BACKLOG.md, B32, step 5), put in the exported Word document as comments of the margin: the comment
// and its replies are comments of Word's file with the same range (a reply answers its first comment), a closed thread is a resolved
// one, each with its author and its date. Pure: it takes the document (with the tracked changes of the proposals, if they were put
// in) and the places of the comments, and gives the document with the comments in it.
//
// A passage is found by its offsets in the text **as the project holds it**: the runs that a tracked change put in are not counted,
// the ones it took out are (they are the text of the project). A comment on a note, on a title or on words of a title has its own place.
import type { Block, ExportComment, ExportDoc, ExportNote, Run } from "./docx";

/** A comment of the project, with where it goes: the scene (by the index of its chapter and its place in it) and the place found for it. */
export type CommentInput = {
  by: string;
  /** When, as a date (`2026-10-10T08:04:05Z`); empty: unknown. */
  at: string;
  body: string;
  /** The thread is closed: "resolved" in Word. */
  done: boolean;
  replies: { by: string; at: string; body: string }[];
  chapter: number;
  scene: number;
  place: { block: number; start: number; end: number; endBlock?: number; note?: string; title?: "scene" | "chapter" | "project" };
  /** The words of the passage, as the project reads them (empty for a whole title): checked against the document. */
  text: string;
};

export type CommentsReport = {
  /** Threads written, and the replies among the comments. */
  exported: number;
  replies: number;
  /** Threads whose passage is not found any more (to be attached): not written. */
  orphans: number;
  /** A comment on a title that is not in the document (the titles of the chapters are hidden). */
  titles: number;
  /** The paragraph is not in the export, or does not say what the comment expects. */
  mismatch: number;
};

export const emptyCommentsReport = (): CommentsReport => ({ exported: 0, replies: 0, orphans: 0, titles: 0, mismatch: 0 });

const widthOf = (run: Run) => (run.br ? 1 : run.note !== undefined ? 0 : run.text.length);
/** What a run counts for in the text of the project: nothing for a mark of a comment or for text that a proposal puts in. */
const origin = (run: Run) => (run.comment || run.rev?.kind === "ins" ? 0 : widthOf(run));
const originalText = (runs: Run[]) => runs.map((r) => (r.comment || r.rev?.kind === "ins" || r.note !== undefined ? "" : r.br ? "\n" : r.text)).join("");

/** Splits the run that spans the offset `offset` (in the text of the project) in two. */
function splitAt(runs: Run[], offset: number) {
  let at = 0;
  for (let i = 0; i < runs.length; i++) {
    const len = origin(runs[i]);
    if (offset > at && offset < at + len && !runs[i].br) {
      const cut = offset - at;
      runs.splice(i, 1, { ...runs[i], text: runs[i].text.slice(0, cut) }, { ...runs[i], text: runs[i].text.slice(cut) });
      return;
    }
    at += len;
  }
}

/** The index where a range that starts at `offset` begins: the first run that starts there or later, a mark of a comment before it. */
function startIndex(runs: Run[], offset: number): number {
  let at = 0;
  for (let i = 0; i < runs.length; i++) {
    if (at >= offset && origin(runs[i]) > 0) return i;
    at += origin(runs[i]);
  }
  return runs.length;
}

/** The index after the range that ends at `offset`: after the run that ends there, and the text put in right after it. */
function endIndex(runs: Run[], offset: number, from: number): number {
  let at = 0;
  let index = runs.length;
  for (let i = 0; i < runs.length; i++) {
    at += origin(runs[i]);
    if (at >= offset && i >= from - 1) {
      index = i + 1;
      break;
    }
  }
  while (index < runs.length && runs[index].rev?.kind === "ins") index++;
  return Math.max(index, from);
}

export function withComments(model: ExportDoc, items: CommentInput[]): { model: ExportDoc; report: CommentsReport } {
  const report = emptyCommentsReport();
  const copy = (runs: Run[]): Run[] => runs.map((r) => ({ ...r }));
  const blocks: Block[] = model.blocks.map((b) => ({ ...b, runs: copy(b.runs) }));
  const notes: ExportNote[] = model.notes.map((n) => ({ ...n, paragraphs: n.paragraphs.map(copy) }));
  const comments: ExportComment[] = [...(model.comments ?? [])];

  for (const item of items) {
    const { place } = item;
    // the runs the passage is in, and the offset where the text of the project starts in them (the numbering of a title is not its text)
    let runs: Run[] | undefined;
    // (those of the paragraph it ends in, when it runs over several)
    let lastRuns: Run[] | undefined;
    const lastBlock = place.endBlock ?? place.block;
    let lead = 0;
    let start = place.start;
    let end = place.end;
    if (place.title) {
      const kind = place.title;
      const heading = blocks.find((b) => b.heading && b.heading.kind === kind && (kind === "project" || (b.heading.chapter === item.chapter && (kind === "chapter" || b.heading.scene === item.scene))));
      if (!heading) {
        report.titles++; // (the titles of the chapters are hidden: there is no title in the document)
        continue;
      }
      runs = heading.runs;
      lead = heading.heading!.prefix.length;
      if (start === end) {
        start = 0;
        end = originalText(runs).length - lead; // a comment on the whole title
      }
    } else if (place.note !== undefined) {
      const note = notes.find((n) => n.at && n.at.chapter === item.chapter && n.at.scene === item.scene && n.at.label === place.note);
      const of = (paragraph: number) => {
        const k = note?.source ? note.source.indexOf(paragraph) : -1;
        return k >= 0 ? note!.paragraphs[k] : undefined;
      };
      runs = of(place.block);
      lastRuns = of(lastBlock);
    } else {
      const of = (paragraph: number) => blocks.find((b) => b.at && b.at.chapter === item.chapter && b.at.scene === item.scene && b.at.paragraph === paragraph)?.runs;
      runs = of(place.block);
      lastRuns = of(lastBlock);
    }
    const several = lastBlock > place.block;
    if (!several) lastRuns = runs;
    if (!runs || !lastRuns) {
      report.mismatch++;
      continue;
    }
    const whole = !!place.title && !item.text;
    // (over several paragraphs: what the first one and the last one hold of it)
    const says = several
      ? item.text.startsWith(originalText(runs).slice(start) + "\n\n") && item.text.endsWith("\n\n" + originalText(lastRuns).slice(0, end))
      : originalText(runs).slice(lead + start, lead + end) === item.text;
    if (!whole && !says) {
      report.mismatch++;
      continue;
    }
    // the thread: the comment, then its replies, with the same range
    const root = comments.length;
    comments.push({ id: root, author: item.by, date: item.at, text: item.body, ...(item.done ? { done: true } : {}) });
    const ids = [root];
    for (const reply of item.replies) {
      const id = comments.length;
      comments.push({ id, author: reply.by, date: reply.at, text: reply.body, parent: root });
      ids.push(id);
      report.replies++;
    }
    splitAt(lastRuns, lead + end);
    splitAt(runs, lead + start);
    const from = startIndex(runs, lead + start);
    const to = endIndex(lastRuns, lead + end, several ? 0 : from);
    lastRuns.splice(to, 0, ...ids.map((id): Run => ({ text: "", comment: { id, end: true } })));
    runs.splice(from, 0, ...ids.map((id): Run => ({ text: "", comment: { id } })));
    report.exported++;
  }
  return { model: { ...model, blocks, notes, comments }, report };
}

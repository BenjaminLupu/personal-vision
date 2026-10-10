// The proposals that are waiting (Claude's and those of a Word document), put in the exported Word document as tracked
// changes (BACKLOG.md, B38): each is a deletion, an insertion or both, with its author and its date, and its reason may
// be a comment of the margin. The author or their editor sees them in Word and treats them there.
//
// The export is the text as the editor holds it, so a proposal that is placed (the search found where it goes) has its
// place in the blocks of the export: the paragraph it is in, and its offsets in the text of the paragraph. Pure: it
// takes the document and the places and gives the document with the changes in it.
//
// Written: changes inside a paragraph (a passage replaced, put in or taken out), in the text of a scene or in a note;
// whole paragraphs (put in, taken out or replaced: the paragraphs and their marks are changes); titles (of a scene, of a
// chapter, of the project); the call of a note taken out, or put in with its note. Not written (counted): a title that is
// not in the document (the titles of the chapters are hidden), a paragraph whose new text holds the call of a note.
import { blockText } from "$lib/search/engine";
import { blocksOf, callsOf } from "$lib/exchange/locate";
import type { Change } from "$lib/exchange/format";
import { paragraphBlock, runsOf, type Block, type ExportComment, type ExportDoc, type ExportNote, type Rev, type Run } from "./docx";

/** A waiting proposal, with where it goes: the scene (by the index of its chapter and its place in it) and the place found for it. */
export type ProposalInput = {
  change: Change;
  place: { block: number; start: number; end: number; count?: number; note?: string; title?: string; call?: string };
  chapter: number;
  scene: number;
  /** Who made it: the author of the change, or else of the batch. */
  by: string;
  /** When, as a date (`2026-10-10T08:04:05Z`); empty: unknown. */
  date: string;
};

export type ProposalReport = {
  /** Changes written as tracked changes. */
  exported: number;
  /** Of which a comment holds the reason. */
  commented: number;
  /** Whole paragraphs that hold the call of a note: not written (the note would be lost). */
  paragraphs: number;
  /** Titles that are not in the document (the titles of the chapters are hidden): not written. */
  titles: number;
  /** The paragraph is not in the export, or does not say what the proposal expects. */
  mismatch: number;
  /** Two proposals on the same words: the second one is left out. */
  overlapping: number;
};

export const emptyProposalReport = (): ProposalReport => ({ exported: 0, commented: 0, paragraphs: 0, titles: 0, mismatch: 0, overlapping: 0 });

/** The date as Word writes it (no fraction of a second); empty when it is not a date. */
export function wordDate(value: string | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().replace(/\.\d+Z$/, "Z");
}

const lengthOf = (run: Run) => (run.br ? 1 : run.note !== undefined ? 0 : run.text.length);
const textOf = (runs: Run[]) => runs.map((r) => (r.br ? "\n" : r.note !== undefined ? "" : r.text)).join("");

/** Splits the run that spans `offset` in two (nothing to do when a boundary is already there). */
function splitAt(runs: Run[], offset: number) {
  let at = 0;
  for (let i = 0; i < runs.length; i++) {
    const len = lengthOf(runs[i]);
    if (offset > at && offset < at + len && !runs[i].br) {
      const cut = offset - at;
      runs.splice(i, 1, { ...runs[i], text: runs[i].text.slice(0, cut) }, { ...runs[i], text: runs[i].text.slice(cut) });
      return;
    }
    at += len;
  }
}

/**
 * The index of the first run that starts at `offset` or after it (the end of the list when there is none). With `text`, a run
 * without text (the call of a note) is not one: a passage starts at its first character, after the call that comes before it.
 */
function indexAt(runs: Run[], offset: number, text = false): number {
  let at = 0;
  for (let i = 0; i < runs.length; i++) {
    if (at >= offset && (!text || lengthOf(runs[i]) > 0)) return i;
    at += lengthOf(runs[i]);
  }
  return runs.length;
}

/**
 * The document with the proposals in it as tracked changes. `comments`: the reason of a proposal goes to a comment of the margin.
 * The blocks and the notes of `model` are not modified.
 */
export function withProposals(model: ExportDoc, items: ProposalInput[], options: { comments: boolean }): { model: ExportDoc; report: ProposalReport } {
  const report = emptyProposalReport();
  const copy = (runs: Run[]): Run[] => runs.map((r) => ({ ...r }));
  const blocks: Block[] = model.blocks.map((b) => ({ ...b, runs: copy(b.runs) }));
  const notes: ExportNote[] = model.notes.map((n) => ({ ...n, paragraphs: n.paragraphs.map(copy) }));
  const comments: ExportComment[] = [...(model.comments ?? [])];

  const rev = (item: ProposalInput, kind: "ins" | "del"): Rev => ({ kind, author: item.by, date: item.date });
  /** The reason of a proposal as a comment, when it is asked for: its id, to mark the range. */
  const comment = (item: ProposalInput): number | null => {
    const reason = options.comments ? (item.change.why ?? "").trim() : "";
    if (!reason) return null;
    const id = comments.length;
    comments.push({ id, author: item.by, date: item.date, text: reason });
    report.commented++;
    return id;
  };
  const start = (id: number | null): Run[] => (id === null ? [] : [{ text: "", comment: { id } }]);
  const end = (id: number | null): Run[] => (id === null ? [] : [{ text: "", comment: { id, end: true } }]);

  // whole paragraphs, planned first: the paragraphs they take out, and where the new ones go
  type Plan = { item: ProposalInput; old: Block[]; added: Block[]; anchor: Block | null; before: boolean };
  const plans: Plan[] = [];
  const touched = new Set<Block>();
  for (const item of items) {
    const { change, place } = item;
    if (!change.paragraphs || place.title || change.title || change.call || place.call || place.note !== undefined) continue;
    const scene = new Map<number, Block>();
    for (const b of blocks) if (b.at && b.at.chapter === item.chapter && b.at.scene === item.scene) scene.set(b.at.paragraph, b);
    const was = blocksOf(change.before);
    const now = blocksOf(change.after);
    const old = was.map((_, i) => scene.get(place.block + i));
    if (place.count !== was.length || old.some((b, i) => !b || textOf(b.runs) !== blockText(was[i]))) {
      report.mismatch++;
      continue;
    }
    if (now.some((md) => callsOf(md).length)) {
      report.paragraphs++; // (its notes would be lost)
      continue;
    }
    const added = now.map((md) => paragraphBlock(md) ?? { style: "Normal", runs: [] });
    // where the new paragraphs go: after the ones taken out, or at the place of an addition (before the paragraph that is there, or after the last of the scene)
    let anchor: Block | null = null;
    let before = false;
    if (!old.length) {
      anchor = scene.get(place.block) ?? scene.get(place.block - 1) ?? null;
      before = scene.has(place.block);
      if (!anchor) {
        report.mismatch++;
        continue;
      }
    }
    if ((old as Block[]).some((b) => touched.has(b))) {
      report.overlapping++;
      continue;
    }
    (old as Block[]).forEach((b) => touched.add(b));
    plans.push({ item, old: old as Block[], added, anchor, before });
  }

  // titles: the part of the heading that is the title is taken out and the new one put in (the number in front of it is not touched)
  for (const item of items) {
    const { change } = item;
    if (!change.title) continue;
    const kind = change.title;
    const target = blocks.find(
      (b) => b.heading && b.heading.kind === kind && (kind === "project" || (b.heading.chapter === item.chapter && (kind === "chapter" || b.heading.scene === item.scene)))
    );
    if (!target) {
      report.titles++; // (the titles of the chapters are hidden: there is no title in the document)
      continue;
    }
    const prefix = target.heading!.prefix;
    const text = textOf(target.runs);
    if (!text.startsWith(prefix) || text.slice(prefix.length) !== change.before) {
      report.mismatch++;
      continue;
    }
    const id = comment(item);
    target.runs = [
      ...(prefix ? [{ text: prefix }] : []),
      ...start(id),
      { text: change.before, rev: rev(item, "del") },
      { text: change.after, rev: rev(item, "ins") },
      ...end(id)
    ];
    report.exported++;
  }

  // the changes inside a paragraph of the text or of a note, and the calls of notes, by the paragraph they are in
  const byRuns = new Map<Run[], ProposalInput[]>();
  for (const item of items) {
    const { change, place } = item;
    if (change.paragraphs || change.title) continue;
    let runs: Run[] | undefined;
    if (place.note !== undefined) {
      const note = notes.find((n) => n.at && n.at.chapter === item.chapter && n.at.scene === item.scene && n.at.label === place.note);
      const k = note?.source ? note.source.indexOf(place.block) : -1;
      runs = k >= 0 ? note!.paragraphs[k] : undefined;
    } else {
      const block = blocks.find((b) => b.at && b.at.chapter === item.chapter && b.at.scene === item.scene && b.at.paragraph === place.block);
      if (block && touched.has(block)) {
        report.overlapping++; // (the paragraph is taken out or replaced by another proposal)
        continue;
      }
      runs = block?.runs;
    }
    // it says what the proposal expects: the words that it replaces
    if (!runs || textOf(runs).slice(place.start, place.end) !== blockText(change.before)) {
      report.mismatch++;
      continue;
    }
    byRuns.set(runs, [...(byRuns.get(runs) ?? []), item]);
  }

  for (const [runs, list] of byRuns) {
    // the passages in reading order; one that starts inside the one before is left out. A call has no width: it is never in the way.
    const isCall = (i: ProposalInput) => !!i.change.call;
    const texts = list.filter((i) => !isCall(i)).sort((a, b) => a.place.start - b.place.start || a.place.end - b.place.end);
    const kept: ProposalInput[] = list.filter(isCall);
    let until = -1;
    for (const item of texts) {
      if (item.place.start < until) {
        report.overlapping++;
        continue;
      }
      kept.push(item);
      until = Math.max(item.place.end, item.place.start + 1);
    }
    // from the last to the first, so that the offsets of the ones before stay as they are
    kept.sort((a, b) => b.place.start - a.place.start || b.place.end - a.place.end);
    for (const item of kept) {
      const { change, place } = item;
      if (change.call === "remove") {
        // the call is taken out: the run of the note whose label it is
        const at = runs.findIndex((r) => r.note !== undefined && notes.some((n) => n.id === r.note && n.at?.chapter === item.chapter && n.at?.scene === item.scene && n.at?.label === place.call));
        if (at < 0) {
          report.mismatch++;
          continue;
        }
        const id = comment(item);
        runs.splice(at, 1, ...start(id), { ...runs[at], rev: rev(item, "del") }, ...end(id));
        report.exported++;
        continue;
      }
      if (change.call === "add") {
        // a call is put in, with its note (the text of the proposal), both as put in
        const number = Math.max(0, ...notes.map((n) => n.id)) + 1;
        const paragraphs = blocksOf(change.after)
          .filter((md) => md.trim() !== "")
          .map((md) => runsOf(md).map((r) => ({ ...r, rev: rev(item, "ins") })));
        notes.push({ id: number, paragraphs, source: paragraphs.map((_, i) => i), at: { chapter: item.chapter, scene: item.scene, label: `+${number}` }, rev: rev(item, "ins") });
        splitAt(runs, place.start);
        const id = comment(item);
        runs.splice(indexAt(runs, place.start, true), 0, ...start(id), { text: "", note: number, rev: rev(item, "ins") }, ...end(id));
        report.exported++;
        continue;
      }
      splitAt(runs, place.end);
      splitAt(runs, place.start);
      const from = indexAt(runs, place.start, true);
      const to = place.end > place.start ? indexAt(runs, place.end) : from;
      for (let i = from; i < to; i++) runs[i] = { ...runs[i], rev: rev(item, "del") };
      const added: Run[] = change.after ? runsOf(change.after).map((r) => ({ ...r, rev: rev(item, "ins") })) : [];
      const id = comment(item);
      // the range holds what is taken out and what is put in; the reference comes after it
      runs.splice(to, 0, ...added, ...end(id));
      runs.splice(from, 0, ...start(id));
      report.exported++;
    }
  }

  // whole paragraphs: the ones taken out (their text and their mark are changes), the new ones (put in whole, with their mark)
  for (const plan of plans) {
    const { item, old, added, anchor } = plan;
    for (const b of old) {
      b.runs = b.runs.map((r) => ({ ...r, rev: rev(item, "del") }));
      b.mark = rev(item, "del");
    }
    const fresh: Block[] = added.map((b) => ({ ...b, runs: b.runs.map((r) => ({ ...r, rev: rev(item, "ins") })), mark: rev(item, "ins") }));
    let index: number;
    if (old.length) index = blocks.indexOf(old[old.length - 1]) + 1;
    else index = blocks.indexOf(anchor!) + (plan.before ? 0 : 1);
    blocks.splice(index, 0, ...fresh);
    const id = comment(item);
    if (id !== null) {
      const range = [...old, ...fresh];
      range[0].runs = [...start(id), ...range[0].runs];
      range[range.length - 1].runs = [...range[range.length - 1].runs, ...end(id)];
    }
    report.exported++;
  }
  return { model: { ...model, blocks, notes, comments }, report };
}

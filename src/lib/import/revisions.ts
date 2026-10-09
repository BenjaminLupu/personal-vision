// The tracked changes of a Word document that comes back from a reader (BACKLOG.md), as proposals: the same ones Claude
// makes, to be accepted or refused one by one, only they say they come from Word, from whom and when.
//
// The Word document was exported from the project (and the text is not touched while it is out), so its paragraphs
// are those of the project, in the same order: they are put side by side, one by one. In each paragraph that carries
// changes, what was deleted (and kept in the "original") and what was inserted give the changes: a deletion has no new
// text, an addition has no old text, and a deletion right next to an insertion is one modification. The words around a
// change are chosen so that the place is found exactly once in the scene, by the same search as Claude's proposals.
//
// Not read yet (counted, for the report): paragraphs added, split or merged; changes in titles, in raw texts, in notes;
// changes of formatting. Pure: it takes what the backend read and says what the proposals are.
import { blockText } from "$lib/search/engine";
import { escapeMarkdown, inlineMarkdown } from "$lib/editor/convert";
import { locate } from "$lib/exchange/locate";
import { isAsterism } from "$lib/project/scenes";
import type { Note } from "$lib/project/notes";
import type { Change } from "$lib/exchange/format";
import type { ExportDoc } from "$lib/export/docx";
import type { DocxModel, DocxRun } from "./docx";

/** A chapter of the project as the search sees it (see `exchange/locate.ts`); `scenes` are those of the export, in the same order. */
export type ProjectChapter = {
  id: string;
  filename: string;
  unloaded: false;
  scenes: { id: string; title: string; kind?: string; paragraphs: string[]; notes?: Note[] }[];
};

export type RevisionKind = "deletion" | "addition" | "modification";
export type Revision = Change & { kind: RevisionKind };

export type RevisionReport = {
  deletions: number;
  additions: number;
  modifications: number;
  /** Paragraphs with changes in a heading (the title of the project, a chapter or a scene): a proposal is about the text. */
  inTitles: number;
  /** Paragraphs with changes in a raw text, which has no title to name it. */
  inRawTexts: number;
  /** Changes that insert or delete the call of a footnote. */
  withNotes: number;
  /** Paragraphs added, split or merged in review mode. */
  structural: number;
  /** Changes of formatting (bold, styles…). */
  formatting: number;
  /** Paragraphs with changes that are not found in the project (it is not the text this document was made from). */
  unmatched: number;
  /** Paragraphs with changes whose text is not the project's. */
  differs: number;
  /** Changes whose place cannot be told apart from another passage of the scene. */
  ambiguous: number;
  /** Changes too long for a proposal. */
  tooLong: number;
};

const MAX_TEXT = 2000;
/** How many characters of context are tried around a change, from the least to the most (the whole room there is, at the end). */
const CONTEXTS = [8, 16, 32, 64, 128, Infinity];

type Seg = { kind: "keep" | "del" | "ins"; text: string; em: boolean; strong: boolean; note?: string; by: string; at: string };

const segsOf = (runs: DocxRun[]): Seg[] =>
  runs.map((r) => ({ kind: r.rev ? r.rev.kind : "keep", text: r.text, em: r.em, strong: r.strong, note: r.note, by: r.rev?.author ?? "", at: r.rev?.date ?? "" }));

/** The identity of a change of a Word document: it comes from what the change says (who, when, where, what), so that the same
 * document imported twice makes the same changes, which can then be told from the ones already there. */
export function changeId(c: Pick<Change, "file" | "scene" | "aroundBefore" | "before" | "after" | "aroundAfter" | "by" | "at">): string {
  const text = [c.by ?? "", c.at ?? "", c.file, c.scene, c.aroundBefore, c.before, c.after, c.aroundAfter].join(String.fromCharCode(1));
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b + text.charCodeAt(i), 0x85ebca6b) >>> 0;
    b ^= b >>> 13;
  }
  return "w" + a.toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

/** What two spellings of the same text have in common: for putting paragraphs side by side. */
const key = (s: string) => s.replace(/[  ]/g, " ").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

/**
 * Puts two lists of paragraphs side by side: for each of the first, the index of the one it is in the second (or -1). The
 * longest common run of paragraphs, in order; what is the same at the start and at the end is not looked at twice.
 */
export function alignParagraphs(a: string[], b: string[]): number[] {
  const out = new Array<number>(a.length).fill(-1);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) {
    out[head] = head;
    head++;
  }
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) {
    out[a.length - 1 - tail] = b.length - 1 - tail;
    tail++;
  }
  const n = a.length - head - tail;
  const m = b.length - head - tail;
  if (n === 0 || m === 0 || n * m > 36_000_000) return out; // (nothing in the middle, or too much to compare)
  const width = m + 1;
  const table = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * width + j] = a[head + i] === b[head + j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[head + i] === b[head + j]) out[head + i++] = head + j++;
    else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
    else j++;
  }
  return out;
}

/** The scene as a proposal names it: its number among the scenes of the novel, and its title. */
function sceneLabel(chapters: ProjectChapter[], chapter: number, scene: number): string {
  let n = 0;
  for (let c = 0; c < chapters.length; c++)
    for (let s = 0; s < chapters[c].scenes.length; s++) {
      if (isAsterism(chapters[c].scenes[s])) continue;
      n++;
      if (c === chapter && s === scene) return `-${n}- ${chapters[c].scenes[s].title}`;
    }
  return chapters[chapter].scenes[scene].title;
}

const emptyReport = (): RevisionReport => ({ deletions: 0, additions: 0, modifications: 0, inTitles: 0, inRawTexts: 0, withNotes: 0, structural: 0, formatting: 0, unmatched: 0, differs: 0, ambiguous: 0, tooLong: 0 });

/**
 * The proposals for the tracked changes of a Word document. `exported` is the document the project makes now (its blocks
 * know where they come from) and `chapters` the project, as the search sees it: the document that came back is the one
 * that was exported, so its paragraphs are put beside those blocks.
 */
export function buildRevisions(model: DocxModel, exported: ExportDoc, chapters: ProjectChapter[]): { changes: Revision[]; report: RevisionReport } {
  const report = emptyReport();
  report.formatting = model.ignored.format_changes ?? 0;

  // The paragraphs of the document as they were before the changes: a paragraph whose mark was inserted joins the next one.
  type Group = { segs: Seg[]; structural: boolean };
  const groups: Group[] = [];
  let open: Seg[] = [];
  let structural = false;
  for (const p of model.paragraphs) {
    open.push(...segsOf(p.runs));
    if (p.mark_rev === "ins") {
      structural = true;
      continue;
    }
    if (p.mark_rev === "del") report.structural++; // (two paragraphs that become one: the text of each is read, the join is not)
    groups.push({ segs: open, structural });
    open = [];
    structural = false;
  }
  if (open.length) groups.push({ segs: open, structural });

  const original = (segs: Seg[]) => segs.filter((s) => s.kind !== "ins").map((s) => s.text).join("");
  const places = alignParagraphs(
    groups.map((g) => key(original(g.segs))),
    exported.blocks.map((b) => key(b.runs.map((r) => r.text).join("")))
  );

  const changes: Revision[] = [];
  groups.forEach((group, g) => {
    const { segs } = group;
    if (!segs.some((s) => s.kind !== "keep")) return; // no change in it
    if (group.structural) {
      report.structural++;
      return;
    }
    const block = places[g] >= 0 ? exported.blocks[places[g]] : null;
    if (!block) {
      report.unmatched++;
      return;
    }
    const at = block.at;
    if (!at) {
      report.inTitles++; // (the title of the project, a heading, the asterism)
      return;
    }
    const scene = chapters[at.chapter]?.scenes[at.scene];
    if (!scene) {
      report.unmatched++;
      return;
    }
    if (scene.kind === "raw") {
      report.inRawTexts++;
      return;
    }
    const text = blockText(scene.paragraphs[at.paragraph] ?? "");
    const before = original(segs);
    if (text.length !== before.length || key(text) !== key(before)) {
      report.differs++;
      return;
    }

    // where each segment starts in the original text
    const starts: number[] = [];
    let offset = 0;
    for (const s of segs) {
      starts.push(offset);
      if (s.kind !== "ins") offset += s.text.length;
    }
    starts.push(offset);

    // the changes: runs of segments that are not kept
    const edits: [number, number][] = [];
    for (let i = 0; i < segs.length; i++) {
      if (segs[i].kind === "keep") continue;
      let j = i;
      while (j + 1 < segs.length && segs[j + 1].kind !== "keep") j++;
      edits.push([i, j]);
      i = j;
    }

    const file = chapters[at.chapter].filename;
    const label = sceneLabel(chapters, at.chapter, at.scene);
    let lastEnd = 0;
    for (let k = 0; k < edits.length; k++) {
      const first = edits[k][0];
      let last = edits[k][1];
      if (segs.slice(first, last + 1).some((s) => s.note !== undefined)) {
        report.withNotes++;
        continue;
      }
      let placed = false;
      for (;;) {
        const start = starts[first];
        const end = starts[last + 1];
        const nextStart = k + 1 < edits.length ? starts[edits[k + 1][0]] : text.length;
        const oldText = text.slice(start, end);
        const newText = inlineMarkdown(segs.slice(first, last + 1).filter((s) => s.kind !== "del"));
        const newPlain = segs.slice(first, last + 1).filter((s) => s.kind !== "del").map((s) => s.text).join("");
        if (oldText === newPlain) {
          placed = true; // (deleted and written again as it was: nothing changes)
          break;
        }
        if (oldText.length > MAX_TEXT || newText.length > MAX_TEXT || /\n\s*\n/.test(newText)) {
          report.tooLong++;
          placed = true;
          break;
        }
        for (const L of CONTEXTS) {
          const from = Math.max(lastEnd, start - L);
          const to = Math.min(nextStart, end + L);
          const change: Change = {
            id: "",
            file,
            scene: label,
            aroundBefore: escapeMarkdown(text.slice(from, start)),
            before: escapeMarkdown(oldText),
            after: newText,
            aroundAfter: escapeMarkdown(text.slice(end, to)),
            why: "",
            by: segs[first].by || segs[last].by || "Word"
          };
          const when = segs[first].at || segs[last].at;
          if (when) change.at = when;
          change.id = changeId(change);
          while (changes.some((c) => c.id === change.id)) change.id += "x"; // (the same change twice in a document)
          const found = locate(chapters, change);
          if (found.ok && found.place.note === undefined && found.place.block === at.paragraph && found.place.start === start && found.place.end === end) {
            const kind: RevisionKind = !oldText ? "addition" : !newPlain ? "deletion" : "modification";
            changes.push({ ...change, kind });
            if (kind === "addition") report.additions++;
            else if (kind === "deletion") report.deletions++;
            else report.modifications++;
            lastEnd = end;
            placed = true;
            break;
          }
        }
        if (placed) break;
        // the place is not told apart from another: the next change is taken in, with the text between them
        if (k + 1 < edits.length) {
          last = edits[k + 1][1];
          k++;
          continue;
        }
        report.ambiguous++;
        placed = true;
        break;
      }
    }
  });
  return { changes, report };
}

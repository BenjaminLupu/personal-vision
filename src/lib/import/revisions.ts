// The tracked changes of a Word document that comes back from a reader (BACKLOG.md), as proposals: the same ones Claude
// makes, to be accepted or refused one by one, only they say they come from Word, from whom and when.
//
// The Word document was exported from the project (and the text is not touched while it is out), so its paragraphs
// are those of the project, in the same order: they are put side by side, one by one. In each paragraph that carries
// changes, what was deleted (and kept in the "original") and what was inserted give the changes: a deletion has no new
// text, an addition has no old text, and a deletion right next to an insertion is one modification. The words around a
// change are chosen so that the place is found exactly once in the scene, by the same search as Claude's proposals.
//
// Whole paragraphs, added or deleted (B36), are changes of paragraphs: the paragraphs to replace (none for an addition,
// none new for a deletion), found by their text and by the end of the paragraph above and the start of the one below.
//
// Not read yet (counted, for the report): paragraphs split or merged; changes in titles, in raw texts, in notes;
// changes of formatting. Pure: it takes what the backend read and says what the proposals are.
import { blockText } from "$lib/search/engine";
import { escapeMarkdown, inlineMarkdown, runsToMarkdown } from "$lib/editor/convert";
import { LIST_MARK } from "$lib/project/paragraphs";
import { locate } from "$lib/exchange/locate";
import { isAsterism } from "$lib/project/scenes";
import { TEXT_LABEL, callsOf, epigraphLabel, rawLabel } from "$lib/exchange/locate";
import type { Note } from "$lib/project/notes";
import type { Change } from "$lib/exchange/format";
import type { ExportDoc, ExportNote, HeadingAt } from "$lib/export/docx";
import { DEFAULT_TITLE } from "$lib/project/markdown";
import { stripImportedNumber, type DocxModel, type DocxRun } from "./docx";

/** A chapter of the project as the search sees it (see `exchange/locate.ts`); `scenes` are those of the export, in the same order. */
export type ProjectChapter = {
  id: string;
  /** The title of the chapter (without its number). */
  name?: string;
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

/**
 * How the document was made. By default it is a document that was exported from the project, so its headings are the export's
 * (with its numbers) and its notes are numbered as the export numbers them. `imported`: the project was made from the document
 * itself (an import): its headings have the numbers that Word's text had, taken out of the titles; and a note of the document
 * is the note of the project that has the label made from its number (`noteIdOf` says which note of the document a label is).
 */
export type RevisionOptions = { imported?: { noteIdOf: (label: string) => string | undefined } };

const MAX_TEXT = 2000;
/** The longest change of whole paragraphs (see `exchange/format.ts`). */
const MAX_PARAGRAPHS = 200_000;
/** How many characters of context are tried around a change, from the least to the most (the whole room there is, at the end). */
const CONTEXTS = [8, 16, 32, 64, 128, Infinity];

type Seg = { kind: "keep" | "del" | "ins"; text: string; em: boolean; strong: boolean; sup?: boolean; scream?: boolean; small?: number; note?: string; by: string; at: string };

const segsOf = (runs: DocxRun[]): Seg[] =>
  runs.map((r) => ({ kind: r.rev ? r.rev.kind : "keep", text: r.text, em: r.em, strong: r.strong, sup: r.sup, scream: r.scream, small: r.small, note: r.note, by: r.rev?.author ?? "", at: r.rev?.date ?? "" }));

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
const SPACES = new RegExp("[" + String.fromCharCode(0xa0, 0x202f) + "]", "g"); // (the no-break spaces)
export const key = (s: string) => s.replace(SPACES, " ").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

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
      if (c === chapter && s === scene) {
        // a raw text has no title: it is the nth raw text of its chapter file
        const kind = chapters[c].scenes[s].kind;
        if (kind === "raw" || kind === "epigraph") return (kind === "raw" ? rawLabel : epigraphLabel)(chapters[c].scenes.slice(0, s + 1).filter((x) => x.kind === kind).length);
        if (kind === "body") return TEXT_LABEL;
        return `-${n}- ${chapters[c].scenes[s].title}`;
      }
    }
  return chapters[chapter].scenes[scene].title;
}

const emptyReport = (): RevisionReport => ({ deletions: 0, additions: 0, modifications: 0, inTitles: 0, inRawTexts: 0, withNotes: 0, structural: 0, formatting: 0, unmatched: 0, differs: 0, ambiguous: 0, tooLong: 0 });

/**
 * What a paragraph of the returned document is, once the marks of its paragraphs are read (a mark that was inserted is
 * a break that was not there; one that was deleted, a break that is gone):
 * - `carry`: a paragraph of the project that stays, with the changes inside it;
 * - `del`: a paragraph of the project that is deleted whole;
 * - `ins`: a paragraph that is added whole;
 * Paragraphs that are cut in two or joined with another (B40) are a `del` for each paragraph of the original and an `ins` for each
 * paragraph of the final text: they are replaced, as whole paragraphs, by the paragraphs they became.
 */
type Unit = { kind: "carry"; segs: Seg[]; bullet: boolean } | { kind: "del"; text: string; by: string; at: string } | { kind: "ins"; segs: Seg[]; bullet: boolean };

/**
 * The units of the document, from its paragraphs and the marks that end them. A mark that was inserted is a break that
 * the original did not have, one that was deleted a break that is gone: the paragraphs of the original (the text as it was,
 * deletions kept) and those of the final text (the changes accepted) are read side by side, and the ones that share some
 * text that was kept are the same paragraph. Two paragraphs that share a break and no text are the same paragraph too.
 * A paragraph that is cut in two or joined with another is read as the paragraphs of the original that are deleted and the
 * paragraphs of the final text that are added (the text they share is in the new paragraphs).
 */
function unitsOf(model: DocxModel, report: RevisionReport): Unit[] {
  type Run = { seg: Seg; o: number; f: number };
  const runs: Run[] = [];
  const origRuns: number[][] = [[]];
  const finalRuns: number[][] = [[]];
  const links: { o: Set<number>[]; f: Set<number>[] } = { o: [new Set()], f: [new Set()] };
  const markLinks: [number, number][] = [];
  const bullets: boolean[] = [false];
  const markBy = new Map<string, { by: string; at: string }>(); // (who changed the mark that ends an original `o:n` or a final `f:n`)
  const order: ["o" | "f", number][] = [];
  const seen = { o: new Set<number>(), f: new Set<number>() };
  const touch = (side: "o" | "f", n: number) => {
    if (!seen[side].has(n)) {
      seen[side].add(n);
      order.push([side, n]);
    }
  };
  let o = 0;
  let f = 0;
  const grow = () => {
    while (origRuns.length <= o) {
      origRuns.push([]);
      links.o.push(new Set());
    }
    while (finalRuns.length <= f) {
      finalRuns.push([]);
      links.f.push(new Set());
      bullets.push(false);
    }
  };
  for (const p of model.paragraphs) {
    for (const seg of segsOf(p.runs)) {
      grow();
      const idx = runs.length;
      runs.push({ seg, o, f });
      if (seg.kind !== "ins") {
        origRuns[o].push(idx);
        touch("o", o);
      }
      if (seg.kind !== "del") {
        finalRuns[f].push(idx);
        touch("f", f);
      }
      if (seg.kind === "keep") {
        links.o[o].add(f);
        links.f[f].add(o);
      }
    }
    grow();
    if (p.bullet) bullets[f] = true;
    const mark = p.mark_rev;
    if (mark && p.mark_by) markBy.set(`${mark === "del" ? "o" : "f"}:${mark === "del" ? o : f}`, { by: p.mark_by, at: p.mark_at ?? "" });
    if (mark !== "ins") touch("o", o); // (the paragraph ends in the original: it exists, empty or not)
    if (mark !== "del") touch("f", f);
    if (!mark) markLinks.push([o, f]); // (it ends in both: the same paragraph, if nothing else says so)
    if (mark !== "ins") o++;
    if (mark !== "del") f++;
  }
  grow();
  // a break shared by two paragraphs that have no text in common makes them one
  for (const [x, y] of markLinks) {
    if (links.o[x].size === 0 && links.f[y].size === 0) {
      links.o[x].add(y);
      links.f[y].add(x);
    }
  }

  const units: Unit[] = [];
  const done = { o: new Set<number>(), f: new Set<number>() };
  const textOf = (indexes: number[]) => indexes.map((i) => runs[i].seg.text).join("");
  for (const [side, n] of order) {
    if (done[side].has(n)) continue;
    if (side === "f") {
      // a paragraph of the final text that no paragraph of the original has: added whole
      if (links.f[n].size === 0) {
        done.f.add(n);
        units.push({ kind: "ins", segs: finalRuns[n].map((i) => runs[i].seg).filter((s) => s.kind === "ins"), bullet: bullets[n] });
        continue;
      }
    } else if (links.o[n].size === 0) {
      // a paragraph of the original that no paragraph of the final text has: deleted whole
      done.o.add(n);
      const first = origRuns[n].map((i) => runs[i].seg)[0];
      units.push({ kind: "del", text: textOf(origRuns[n]), by: first?.by ?? "", at: first?.at ?? "" });
      continue;
    }
    // the pair: one paragraph of the original and one of the final text, and only those
    const x = side === "o" ? n : [...links.f[n]][0];
    const y = side === "f" ? n : [...links.o[n]][0];
    if (links.o[x].size !== 1 || links.f[y].size !== 1) {
      // cut in two, or joined with another: the paragraphs of the original and those of the final text that are tied to them
      const owners = new Set<number>([x]);
      const finals = new Set<number>(links.o[x]);
      for (let again = true; again; ) {
        again = false;
        for (const g of [...finals]) for (const h of links.f[g]) if (!owners.has(h)) (owners.add(h), (again = true));
        for (const h of [...owners]) for (const g of links.o[h]) if (!finals.has(g)) (finals.add(g), (again = true));
      }
      owners.forEach((h) => done.o.add(h));
      finals.forEach((g) => done.f.add(g));
      const ownersOrdered = [...owners].sort((p, q) => p - q);
      const finalsOrdered = [...finals].sort((p, q) => p - q);
      // who: the first change of the text in them, or of a mark
      const first =
        [...ownersOrdered.flatMap((h) => origRuns[h]), ...finalsOrdered.flatMap((g) => finalRuns[g])].map((i) => runs[i].seg).find((q) => q.kind !== "keep") ??
        undefined;
      const marker = [...ownersOrdered.map((h) => markBy.get(`o:${h}`)), ...finalsOrdered.map((g) => markBy.get(`f:${g}`))].find((m) => m);
      const by = first?.by || marker?.by || "";
      const at = first?.at || marker?.at || "";
      for (const h of ownersOrdered) units.push({ kind: "del", text: textOf(origRuns[h]), by, at });
      for (const g of finalsOrdered) units.push({ kind: "ins", segs: finalRuns[g].map((i) => runs[i].seg), bullet: bullets[g] });
      continue;
    }
    done.o.add(x);
    done.f.add(y);
    const indexes = [...new Set([...origRuns[x], ...finalRuns[y]])].sort((a, b) => a - b);
    units.push({ kind: "carry", segs: indexes.map((i) => runs[i].seg), bullet: bullets[y] });
  }
  return units;
}

/** Where, in the original text of a paragraph, its changes start and end (null when it has none). */
function editBounds(segs: Seg[]): { first: number; last: number } | null {
  let offset = 0;
  let first = -1;
  let last = 0;
  for (const s of segs) {
    if (s.kind !== "keep" && first < 0) first = offset;
    if (s.kind !== "ins") offset += s.text.length;
    if (s.kind !== "keep") last = offset;
  }
  return first < 0 ? null : { first, last };
}

/**
 * The proposals for the tracked changes of a Word document. `exported` is the document the project makes now (its blocks
 * know where they come from) and `chapters` the project, as the search sees it: the document that came back is the one
 * that was exported, so its paragraphs are put beside those blocks.
 */
export function buildRevisions(model: DocxModel, exported: ExportDoc, chapters: ProjectChapter[], projectTitle = "", options: RevisionOptions = {}): { changes: Revision[]; report: RevisionReport } {
  const report = emptyReport();
  report.formatting = model.ignored.format_changes ?? 0;

  // The notes of the document, by the order of their calls in the text as it was before the changes (a note added or taken
  // out by the reader moves the numbers of the ones after it): the nth call of the original is the nth note of the export.
  const refs: string[] = [];
  const deletedRefs = new Set<string>();
  for (const p of model.paragraphs)
    for (const r of p.runs) {
      if (r.note === undefined) continue;
      if (r.rev?.kind !== "ins") refs.push(r.note);
      if (r.rev?.kind === "del") deletedRefs.add(r.note);
    }
  const wordIdOf = new Map<number, string>(); // note of the export -> note of the document
  const exportOfWord = new Map<string, ExportNote>(); // and back
  exported.notes.forEach((n, k) => {
    const labelled = options.imported && n.at ? options.imported.noteIdOf(n.at.label) : undefined;
    const id = labelled ?? (refs.length === exported.notes.length ? refs[k] : String(n.id));
    wordIdOf.set(n.id, id);
    exportOfWord.set(id, n);
  });
  const units = unitsOf(model, report);

  // the paragraphs of the project that the document has (as they were before the changes), put beside the blocks of the export
  const original = (u: Unit): string | null => (u.kind === "carry" ? u.segs.filter((s) => s.kind !== "ins").map((s) => s.text).join("") : u.kind === "del" ? u.text : null);
  const originals = units.map((u, k) => ({ k, text: original(u) })).filter((o): o is { k: number; text: string } => o.text !== null);
  // (the headings of an imported document are looked for without their numbers: the export numbers them its own way)
  const alignKey = options.imported ? (s: string) => key(stripImportedNumber(s)) : key;
  const aligned = alignParagraphs(
    originals.map((o) => alignKey(o.text)),
    exported.blocks.map((b) => alignKey(b.runs.map((r) => r.text).join("")))
  );
  const blockOf = new Map<number, number>(); // unit -> block of the export
  originals.forEach((o, n) => {
    if (aligned[n] >= 0) blockOf.set(o.k, aligned[n]);
  });

  const changes: Revision[] = [];
  const add = (change: Change, kind: RevisionKind) => {
    change.id = changeId(change);
    while (changes.some((c) => c.id === change.id)) change.id += "x"; // (the same change twice in a document)
    changes.push({ ...change, kind });
    if (kind === "addition") report.additions++;
    else if (kind === "deletion") report.deletions++;
    else report.modifications++;
  };

  /** A change in the heading of a chapter or of a scene: of its title, which is a proposal of its own (B37); the number in front of it is not touched. */
  function titleChange(segs: Seg[], h: HeadingAt) {
    const chapter = chapters[h.chapter];
    const scene = h.scene !== undefined ? chapter?.scenes[h.scene] : undefined;
    const title = h.kind === "project" ? projectTitle : h.kind === "chapter" ? chapter?.name : scene?.title;
    if (title === undefined) {
      report.unmatched++;
      return;
    }
    const was = segs.filter((x) => x.kind !== "ins").map((x) => x.text).join("");
    const now = segs.filter((x) => x.kind !== "del").map((x) => x.text).join("");
    // (an imported heading: the number written in it is not part of the title, and never touched)
    const bare = options.imported && h.kind !== "project";
    if (bare ? key(stripImportedNumber(was) || DEFAULT_TITLE) !== key(title) : key(was) !== key(h.prefix + title)) {
      report.differs++;
      return;
    }
    if (!bare && !now.startsWith(h.prefix)) {
      report.inTitles++; // (the number was touched: it is the application's)
      return;
    }
    const after = (bare ? stripImportedNumber(now) : now.slice(h.prefix.length)).replace(/\s+/g, " ").trim();
    if (!after) {
      report.inTitles++; // (a title with nothing in it: it would be "…")
      return;
    }
    if (after === title) return;
    const first = segs.find((x) => x.kind !== "keep");
    const change: Change = {
      id: "",
      file: (h.kind === "project" ? chapters.find((c) => c.filename)?.filename : chapter.filename) ?? "",
      scene: h.kind === "project" ? "[project]" : h.kind === "chapter" ? "[chapter]" : sceneLabel(chapters, h.chapter, h.scene!),
      aroundBefore: "",
      before: title,
      after,
      aroundAfter: "",
      why: "",
      by: first?.by || "Word",
      title: h.kind
    };
    if (first?.at) change.at = first.at;
    if (locate(chapters, change, { projectTitle }).ok) add(change, "modification");
    else report.ambiguous++;
  }

  /**
   * The call of a footnote that the reader put in or took out, alone in its change (B41): a proposal to put in a call with the
   * text of its note, or to take out the call that stands between the words around it. Resolves to false when it is not read.
   */
  function callEdit(seg: Seg, start: number, lo: number, hi: number, dest: { chapter: number; scene: number; paragraph: number }, text: string): boolean {
    const scene = chapters[dest.chapter].scenes[dest.scene];
    const markdown = scene.paragraphs[dest.paragraph] ?? "";
    const calls = callsOf(markdown);
    const file = chapters[dest.chapter].filename;
    const label = sceneLabel(chapters, dest.chapter, dest.scene);
    const base = (): Change => {
      const change: Change = { id: "", file, scene: label, aroundBefore: "", before: "", after: "", aroundAfter: "", why: "", by: seg.by || "Word" };
      if (seg.at) change.at = seg.at;
      return change;
    };
    if (seg.kind === "del") {
      const wanted = exportOfWord.get(seg.note!)?.at;
      if (!wanted || wanted.chapter !== dest.chapter || wanted.scene !== dest.scene) return false;
      const here = calls.filter((c) => c.offset === start);
      if (here.length !== 1 || here[0].label !== wanted.label) {
        report.differs++;
        return true;
      }
      // the words around it must not hold another call: the words are looked for as they are, with the call between
      const others = calls.map((c) => c.offset).filter((o) => o !== start);
      const floor = Math.max(lo, ...others.filter((o) => o < start));
      const ceiling = Math.min(hi, ...others.filter((o) => o > start));
      for (const L of CONTEXTS) {
        const change = { ...base(), aroundBefore: escapeMarkdown(text.slice(Math.max(floor, start - L), start)), aroundAfter: escapeMarkdown(text.slice(start, Math.min(ceiling, start + L))), call: "remove" as const };
        const found = locate(chapters, change);
        if (found.ok && found.place.call === wanted.label && found.place.block === dest.paragraph) {
          add(change, "deletion");
          return true;
        }
      }
      report.ambiguous++;
      return true;
    }
    // a call put in: the text of its note is in the document
    const paragraphs = model.notes[seg.note!] ?? [];
    const blocks: string[] = [];
    let nested = false;
    paragraphs.forEach((p, i) => {
      let part = segsOf(p.runs).filter((x) => x.kind !== "del");
      if (i === 0 && part[0]?.text.startsWith(" ")) part = [{ ...part[0], text: part[0].text.slice(1) }, ...part.slice(1)];
      if (part.some((x) => x.note !== undefined)) nested = true;
      const md = runsToMarkdown(part);
      if (md.trim()) blocks.push(md);
    });
    if (nested) return false;
    const after = blocks.join("\n\n");
    if (after.length > MAX_PARAGRAPHS) {
      report.tooLong++;
      return true;
    }
    for (const L of CONTEXTS) {
      const change = { ...base(), after, aroundBefore: escapeMarkdown(text.slice(Math.max(lo, start - L), start)), aroundAfter: escapeMarkdown(text.slice(start, Math.min(hi, start + L))), call: "add" as const };
      const found = locate(chapters, change);
      if (found.ok && found.place.block === dest.paragraph && found.place.start === start && !found.place.call) {
        add(change, "addition");
        return true;
      }
    }
    report.ambiguous++;
    return true;
  }

  /** The changes inside one paragraph (of the text of a scene or of a note) that stays: `segs` are its runs, `text` its text in the project. */
  function inlineEdits(segs: Seg[], text: string, dest: { chapter: number; scene: number; paragraph: number; note?: string }) {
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

    const file = chapters[dest.chapter].filename;
    const label = sceneLabel(chapters, dest.chapter, dest.scene);
    let lastEnd = 0;
    for (let k = 0; k < edits.length; k++) {
      const first = edits[k][0];
      let last = edits[k][1];
      const range = segs.slice(first, last + 1);
      if (range.some((s) => s.note !== undefined)) {
        // the call of a note put in or taken out, alone (B41); anything more mixed than that is not read
        const nextAt = k + 1 < edits.length ? starts[edits[k + 1][0]] : text.length;
        if (!(range.length === 1 && dest.note === undefined && callEdit(range[0], starts[first], lastEnd, nextAt, dest, text))) report.withNotes++;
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
          const found = locate(chapters, change);
          if (found.ok && found.place.note === dest.note && found.place.block === dest.paragraph && found.place.start === start && found.place.end === end) {
            add(change, !oldText ? "addition" : !newPlain ? "deletion" : "modification");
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
  }

  // ---- the changes inside a paragraph that stays
  units.forEach((unit, u) => {
    if (unit.kind !== "carry") return;
    const { segs } = unit;
    if (!segs.some((s) => s.kind !== "keep")) return; // no change in it
    const block = blockOf.has(u) ? exported.blocks[blockOf.get(u)!] : null;
    if (!block) {
      report.unmatched++;
      return;
    }
    const at = block.at;
    if (!at) {
      if (block.heading) titleChange(segs, block.heading);
      else report.inTitles++; // (the title of the project, the title of a chapter that is hidden, the asterism)
      return;
    }
    const scene = chapters[at.chapter]?.scenes[at.scene];
    if (!scene) {
      report.unmatched++;
      return;
    }
    const text = blockText(scene.paragraphs[at.paragraph] ?? "");
    const before = original(unit)!;
    if (text.length !== before.length || key(text) !== key(before)) {
      report.differs++;
      return;
    }

    inlineEdits(segs, text, { chapter: at.chapter, scene: at.scene, paragraph: at.paragraph });
  });

  // ---- the text of the footnotes: the note of the document is the one that the export numbered the same way
  for (const note of exported.notes) {
    const at = note.at;
    const wordId = wordIdOf.get(note.id) ?? String(note.id);
    const wordParas = at && !deletedRefs.has(wordId) ? model.notes[wordId] : undefined; // (a note whose call is taken out is not read for itself)
    if (!at || !wordParas?.length) continue;
    const wordSegs = wordParas.map((p) => segsOf(p.runs));
    if (!wordSegs.some((segs) => segs.some((x) => x.kind !== "keep"))) continue; // no change in it
    const projectNote = chapters[at.chapter]?.scenes[at.scene]?.notes?.find((n) => n.label === at.label);
    if (!projectNote) {
      report.unmatched++;
      continue;
    }
    if (wordParas.some((p) => p.mark_rev)) {
      report.structural++; // (paragraphs of the note added, cut or joined: not read)
      continue;
    }
    const filled = projectNote.paragraphs.map((p, i) => i).filter((i) => projectNote.paragraphs[i].trim() !== "");
    if (wordParas.length !== Math.max(filled.length, 1)) {
      report.differs++;
      continue;
    }
    wordParas.forEach((_, i) => {
      let segs = wordSegs[i];
      // the first paragraph of a note starts with its number (no text) and a space
      if (i === 0 && segs[0]?.kind === "keep" && segs[0].text.startsWith(" ")) segs = [{ ...segs[0], text: segs[0].text.slice(1) }, ...segs.slice(1)].filter((x) => x.text !== "" || x.note !== undefined);
      if (!segs.some((x) => x.kind !== "keep") || filled[i] === undefined) return;
      const text = blockText(projectNote.paragraphs[filled[i]]);
      const was = segs.filter((x) => x.kind !== "ins").map((x) => x.text).join("");
      if (text.length !== was.length || key(text) !== key(was)) {
        report.differs++;
        return;
      }
      inlineEdits(segs, text, { chapter: at.chapter, scene: at.scene, paragraph: filled[i], note: at.label });
    });
  }

  // ---- whole paragraphs, added or deleted: the stretches between two paragraphs that stay
  let u = 0;
  while (u < units.length) {
    if (units[u].kind === "carry") {
      u++;
      continue;
    }
    let end = u;
    while (end < units.length && units[end].kind !== "carry") end++;
    const run = units.slice(u, end);
    const prev = u > 0 ? u - 1 : null;
    const next = end < units.length ? end : null;
    u = end;
    wholeParagraphs(run, prev, next);
  }

  function wholeParagraphs(run: Unit[], prev: number | null, next: number | null) {
    const firstUnit = units.indexOf(run[0]);
    const dels = run.map((x, k) => ({ x, u: firstUnit + k })).filter((e) => e.x.kind === "del");
    const inss = run.filter((x): x is Extract<Unit, { kind: "ins" }> => x.kind === "ins");
    const blockAt = (unit: number | null) => (unit !== null && blockOf.has(unit) ? exported.blocks[blockOf.get(unit)!].at : undefined);

    // the scene and the place in it: the paragraphs that are deleted, or the gap between the paragraphs on each side
    let at: { chapter: number; scene: number };
    let s: number;
    const m = dels.length;
    if (m) {
      const places = dels.map((e) => blockAt(e.u));
      const head = places[0];
      if (places.some((p) => !p) || places.some((p, i) => p!.chapter !== head!.chapter || p!.scene !== head!.scene || p!.paragraph !== head!.paragraph + i)) {
        report.unmatched++; // (not paragraphs of the project one after the other)
        return;
      }
      at = head!;
      s = head!.paragraph;
    } else {
      const above = blockAt(prev);
      const below = blockAt(next);
      const same = above && below && above.chapter === below.chapter && above.scene === below.scene;
      if (same && below!.paragraph === above!.paragraph + 1) {
        at = below!;
        s = below!.paragraph;
      } else if (above && !below && chapters[above.chapter]?.scenes[above.scene]?.paragraphs.length === above.paragraph + 1) {
        at = above;
        s = above.paragraph + 1; // the end of the scene
      } else if (!above && below && below.paragraph === 0) {
        at = below;
        s = 0; // the start of the scene
      } else {
        report.structural++;
        return;
      }
    }
    const scene = chapters[at.chapter].scenes[at.scene];
    for (const e of dels) {
      const text = blockText(scene.paragraphs[blockAt(e.u)!.paragraph] ?? "");
      if (key(text) !== key((e.x as Extract<Unit, { kind: "del" }>).text)) {
        report.differs++;
        return;
      }
    }

    // the new paragraphs, as Markdown (an item of a list keeps its bullet, an empty paragraph is `&nbsp;`); the call of a
    // note that is in them is the call of the same note: the one that the export numbered like that, in this scene
    const labelOf = (id: string) => exported.notes.find((n) => String(n.id) === id && n.at && n.at.chapter === at.chapter && n.at.scene === at.scene)?.at?.label;
    const newBlocks: string[] = [];
    for (const x of inss) {
      const mapped: Seg[] = [];
      let unknown = false;
      for (const g of x.segs) {
        if (g.note === undefined) {
          mapped.push(g);
          continue;
        }
        const label = labelOf(g.note);
        if (label) mapped.push({ ...g, note: label });
        else unknown = true;
      }
      if (unknown) {
        report.withNotes++; // (a note that was added: not read yet)
        return;
      }
      const md = runsToMarkdown(mapped);
      newBlocks.push(x.bullet && md ? LIST_MARK + md : md);
    }
    const token = (b: string) => (b === "" ? "&nbsp;" : b);
    const afterText = newBlocks.map(token).join("\n\n");
    const oldBlocks = scene.paragraphs.slice(s, s + m);
    const beforeText = oldBlocks.map(token).join("\n\n");
    if (afterText.length > MAX_PARAGRAPHS || beforeText.length > MAX_PARAGRAPHS) {
      report.tooLong++;
      return;
    }
    if (beforeText === afterText) return;

    // the words that tell the gap: the end of the paragraph above and the start of the one below, short enough not to be
    // where a change of the paragraph itself is
    const above = s > 0 ? blockText(scene.paragraphs[s - 1]) : "";
    const below = s + m < scene.paragraphs.length ? blockText(scene.paragraphs[s + m]) : "";
    const prevUnit = prev !== null ? units[prev] : null;
    const nextUnit = next !== null ? units[next] : null;
    const lo = prevUnit?.kind === "carry" && blockAt(prev)?.paragraph === s - 1 ? (editBounds(prevUnit.segs)?.last ?? 0) : 0;
    const hi = nextUnit?.kind === "carry" && blockAt(next)?.paragraph === s + m ? (editBounds(nextUnit.segs)?.first ?? below.length) : below.length;
    const file = chapters[at.chapter].filename;
    const label = sceneLabel(chapters, at.chapter, at.scene);
    const source = (dels[0]?.x as Extract<Unit, { kind: "del" }> | undefined) ?? undefined;
    const firstIns = inss.flatMap((x) => x.segs)[0];
    const by = source?.by || firstIns?.by || "Word";
    const when = source?.at || firstIns?.at;
    for (const L of CONTEXTS) {
      const change: Change = {
        id: "",
        file,
        scene: label,
        aroundBefore: escapeMarkdown(above.slice(Math.max(lo, above.length - L))),
        before: beforeText,
        after: afterText,
        aroundAfter: escapeMarkdown(below.slice(0, Math.min(hi, L))),
        why: "",
        by,
        paragraphs: true
      };
      if (when) change.at = when;
      const found = locate(chapters, change);
      if (found.ok && found.place.count === m && found.place.block === s) {
        add(change, !m ? "addition" : !inss.length ? "deletion" : "modification");
        return;
      }
    }
    report.ambiguous++;
  }

  return { changes, report };
}

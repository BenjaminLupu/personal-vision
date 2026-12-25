// Footnotes (BACKLOG.md, B11). In a chapter file a note is written the way Pandoc and GitHub write it: a call `[^label]` in the
// text of a scene, and its definition `[^label]: text` at the end of that scene, the next paragraphs of the note indented by
// four spaces. The label is an identity, not a number: the number that the reader sees is worked out from the order of the
// calls in the whole novel, so adding or moving a note renumbers nothing in the files.
import { parseInline } from "./inline";

/** A note: its label, and its text as Markdown blocks (paragraphs, like the text of a scene). */
export type Note = { label: string; paragraphs: string[]; rev?: number /* bumped when the text is replaced from outside its editor (search and replace) */ };

/** The first line of a definition: `[^label]:` and what follows it on the line. */
export const NOTE_DEFINITION = /^\[\^([A-Za-z0-9_-]+)\]:[ \t]?(.*)$/;

/** The labels of the calls in the blocks of a scene, in reading order. */
export function callLabels(blocks: string[]): string[] {
  const labels: string[] = [];
  for (const block of blocks) {
    if (!block.includes("[^")) continue;
    for (const span of parseInline(block)) if (span.note) labels.push(span.note);
  }
  return labels;
}

/** How many calls the blocks hold. */
export const countCalls = (blocks: string[]): number => callLabels(blocks).length;

/** A new label, unlike any of `taken` (short, so that the file stays readable). */
export function newLabel(taken: Iterable<string>): string {
  const used = new Set(taken);
  for (;;) {
    const label = "n" + Math.random().toString(36).slice(2, 6).padEnd(4, "0");
    if (!used.has(label)) return label;
  }
}

/** A note that holds some text. */
export const hasText = (n: Note) => n.paragraphs.some((p) => p.trim() !== "");

/**
 * The calls in the blocks that have no note get an empty one, so that every call has its note. A note whose call is gone
 * is dropped when it is empty; one with text is kept when `keepOrphans` is on (the default: a file that is read keeps what it holds), and
 * dropped too when it is off (the author took the call out of the text: the note goes with it).
 */
export function withNotesForCalls(blocks: string[], notes: Note[] | undefined, keepOrphans = true): Note[] {
  const called = new Set(callLabels(blocks));
  const out = (notes ?? []).filter((n) => called.has(n.label) || (keepOrphans && hasText(n)));
  const known = new Set(out.map((n) => n.label));
  for (const label of called) {
    if (!known.has(label)) {
      known.add(label);
      out.push({ label, paragraphs: [] });
    }
  }
  // in the order of the calls, so that the file reads like the text; the notes without a call come last
  const rank = [...called];
  const place = (n: Note) => (rank.includes(n.label) ? rank.indexOf(n.label) : rank.length);
  return out.sort((a, b) => place(a) - place(b));
}

/** The lines that write the notes of a scene at its end (a blank line after each note). */
export function noteLines(notes: Note[] | undefined): string[] {
  const lines: string[] = [];
  for (const note of notes ?? []) {
    const [first, ...rest] = note.paragraphs;
    const indent = (paragraph: string) => paragraph.replace(/\n/g, "  \n    ");
    lines.push(first === undefined ? `[^${note.label}]:` : `[^${note.label}]: ${indent(first)}`);
    for (const paragraph of rest) lines.push("", "    " + indent(paragraph));
    lines.push("");
  }
  return lines;
}

/** The notes of a scene cut in two: each part keeps the notes that its calls refer to (a note without a call stays in the first). */
export function splitNotes(notes: Note[] | undefined, before: string[], after: string[]): { head: Note[]; tail: Note[] } {
  const inAfter = new Set(callLabels(after));
  const inBefore = new Set(callLabels(before));
  const head: Note[] = [];
  const tail: Note[] = [];
  for (const note of notes ?? []) (inAfter.has(note.label) && !inBefore.has(note.label) ? tail : head).push(note);
  return { head, tail };
}

/** A copy of blocks and notes with new labels (two scenes of a project never share a label). */
export function relabel(blocks: string[], notes: Note[] | undefined, taken: Iterable<string>): { paragraphs: string[]; notes: Note[] } {
  const used = new Set(taken);
  const names = new Map<string, string>();
  const fresh = (old: string) => {
    if (!names.has(old)) {
      const label = newLabel(used);
      used.add(label);
      names.set(old, label);
    }
    return names.get(old)!;
  };
  const rewrite = (block: string) => (block.includes("[^") ? rewriteCalls(block, (label) => `[^${fresh(label)}]`) : block);
  return {
    paragraphs: blocks.map(rewrite),
    notes: (notes ?? []).map((n) => ({ label: fresh(n.label), paragraphs: [...n.paragraphs] }))
  };
}

/** The blocks without the call of a note (the note itself is not touched). */
export const withoutCall = (blocks: string[], label: string): string[] =>
  blocks.map((block) => (block.includes("[^") ? rewriteCalls(block, (l) => (l === label ? "" : `[^${l}]`)) : block));

/** The same Markdown with each call replaced by what `replace` makes of its label. */
function rewriteCalls(block: string, replace: (label: string) => string): string {
  let out = "";
  let i = 0;
  while (i < block.length) {
    const c = block[i];
    const call = c === "[" ? /^\[\^([A-Za-z0-9_-]+)\]/.exec(block.slice(i)) : null;
    if (call && parseInline(block.slice(i, i + call[0].length)).some((s) => s.note)) {
      out += replace(call[1]);
      i += call[0].length;
    } else if (c === "\\" && i + 1 < block.length) {
      out += c + block[i + 1];
      i += 2;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

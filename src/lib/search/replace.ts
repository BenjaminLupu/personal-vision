// Replacing in the blocks of a scene. A block goes through ProseMirror and back, so
// the text that is replaced keeps the emphasis of the text it replaces (the bold
// or italic of its first character) and the Markdown stays what the editor writes.
import { Fragment } from "prosemirror-model";
import { EditorState } from "prosemirror-state";
import { blocksToDoc, docToBlocks } from "$lib/editor/convert";
import { positionIn } from "$lib/editor/positions";
import { schema } from "$lib/editor/schema";
import { blockText, type Replacement, type Replacer } from "./engine";

/** One block, with the replacements applied (ranges are in the block's text). An empty
 * result (everything replaced by nothing) is no block at all. */
export function replaceInBlock(markdown: string, replacements: Replacement[]): string[] {
  if (!replacements.length) return [markdown];
  const doc = blocksToDoc([markdown]);
  const block = doc.child(0);
  let tr = EditorState.create({ doc }).tr;
  // from the end, so the positions of the ones before do not move
  for (const r of [...replacements].sort((a, b) => b.start - a.start)) {
    const from = 1 + positionIn(block, r.start, false);
    const to = 1 + positionIn(block, r.end, true);
    const marks = doc.resolve(from).nodeAfter?.marks ?? [];
    tr = r.text ? tr.replaceWith(from, to, Fragment.from(schema.text(r.text, marks))) : tr.delete(from, to);
  }
  return docToBlocks(tr.doc);
}

/** `only`: replace just the occurrence that starts there (a block and an offset in its text). */
export type Only = { block: number; start: number };

/** The blocks of a scene after replacing all its occurrences, or just one; with how many were replaced. */
export function replaceInScene(paragraphs: string[], replacer: Replacer, only?: Only): { paragraphs: string[]; count: number } {
  const out: string[] = [];
  let count = 0;
  paragraphs.forEach((markdown, block) => {
    let found = replacer(blockText(markdown));
    if (only) found = block === only.block ? found.filter((r) => r.start === only.start) : [];
    count += found.length;
    out.push(...replaceInBlock(markdown, found));
  });
  return { paragraphs: out, count };
}

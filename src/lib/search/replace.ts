// Replacing in the blocks of a scene. A block goes through ProseMirror and back, so
// the text that is replaced keeps the emphasis of the text it replaces (the bold
// or italic of its first character) and the Markdown stays what the editor writes.
import { Fragment } from "prosemirror-model";
import { EditorState } from "prosemirror-state";
import { blocksToDoc, docToBlocks } from "$lib/editor/convert";
import { positionIn, textblocks } from "$lib/editor/positions";
import { schema } from "$lib/editor/schema";
import { blockText, type Replacement, type Replacer } from "./engine";

/** One block, with the replacements applied (ranges are in the block's text). An empty
 * result (everything replaced by nothing) is no block at all. */
export function replaceInBlock(markdown: string, replacements: Replacement[], notes = true): string[] {
  if (!replacements.length) return [markdown];
  const doc = blocksToDoc([markdown], { notes });
  const { node: block, pos: at } = textblocks(doc)[0]; // (the paragraph, or the one of the item of a list)
  let tr = EditorState.create({ doc }).tr;
  // from the end, so the positions of the ones before do not move
  for (const r of [...replacements].sort((a, b) => b.start - a.start)) {
    const from = at + 1 + positionIn(block, r.start, false);
    const to = at + 1 + positionIn(block, r.end, true);
    const marks = doc.resolve(from).nodeAfter?.marks ?? [];
    tr = r.text ? tr.replaceWith(from, to, Fragment.from(schema.text(r.text, marks))) : tr.delete(from, to);
  }
  return docToBlocks(tr.doc, { empty: false }); // a paragraph left empty by the replacement is gone
}

/** `only`: replace just the occurrence that starts there (a block and an offset in its text). */
export type Only = { block: number; start: number };

/** The blocks of a scene (or of a note, with `notes` off: no calls in it) after replacing all its occurrences, or just one; with how many were replaced. */
export function replaceInScene(paragraphs: string[], replacer: Replacer, only?: Only, notes = true): { paragraphs: string[]; count: number } {
  const out: string[] = [];
  let count = 0;
  paragraphs.forEach((markdown, block) => {
    let found = replacer(blockText(markdown, { notes }));
    if (only) found = block === only.block ? found.filter((r) => r.start === only.start) : [];
    count += found.length;
    out.push(...replaceInBlock(markdown, found, notes));
  });
  return { paragraphs: out, count };
}

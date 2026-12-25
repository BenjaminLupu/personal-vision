// The no-break spaces put in an editor's document, as one transaction (rules: french.ts).
import type { EditorState, Transaction } from "prosemirror-state";
import { Fragment } from "prosemirror-model";
import { offsetIn, positionIn, textblocks, leafTextOf } from "$lib/editor/positions";
import { schema } from "$lib/editor/schema";
import { spacingEdits } from "./french";

/** The transaction that puts the no-break spaces in a document (or only in the part between `range.from` and `range.to`); null when there
 * is nothing to change. The edits are made from the end, in one transaction: one step of the history. */
export function spacingTransaction(state: EditorState, range?: { from: number; to: number }): { tr: Transaction; count: number } | null {
  const found: { from: number; to: number; text: string }[] = [];
  for (const { node, pos } of textblocks(state.doc)) {
    const start = pos + 1;
    const end = pos + node.nodeSize - 1;
    let low = 0;
    let high = Infinity;
    if (range) {
      if (range.to <= start || range.from >= end) continue;
      low = offsetIn(node, Math.max(range.from, start) - start);
      high = offsetIn(node, Math.min(range.to, end) - start);
    }
    const text = node.textBetween(0, node.content.size, "", leafTextOf);
    for (const e of spacingEdits(text)) {
      if (e.from < low || e.to > high) continue;
      found.push({ from: start + positionIn(node, e.from, false), to: start + positionIn(node, e.to, true), text: e.text });
    }
  }
  if (!found.length) return null;
  const tr = state.tr;
  for (const e of found.sort((a, b) => b.from - a.from)) {
    const marks = state.doc.resolve(e.from).nodeAfter?.marks ?? [];
    tr.replaceWith(e.from, e.to, Fragment.from(schema.text(e.text, marks)));
  }
  return { tr, count: found.length };
}

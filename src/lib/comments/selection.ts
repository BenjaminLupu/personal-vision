// The passage that a selection of an editor is about, when a comment is made on it: paragraph by paragraph, from its first word to its
// last. A selection that only touches a paragraph (dragged one step too far, or made with Shift and an arrow) does not count it.
import type { Node as PMNode } from "prosemirror-model";
import { leafTextOf, offsetIn, textblocks } from "$lib/editor/positions";
import { trimSpan, type Span } from "./anchor";

/** The selection from `from` to `to` of a document, as offsets in the text of its paragraphs; null when it holds no word. */
export function selectedSpan(doc: PMNode, from: number, to: number): Span | null {
  if (from >= to) return null;
  const blocks = textblocks(doc);
  let span: Span | null = null;
  blocks.forEach(({ node, pos }, block) => {
    const start = pos + 1;
    const end = pos + node.nodeSize - 1;
    const a = Math.max(from, start);
    const z = Math.min(to, end);
    if (a >= z) return;
    if (!span) span = { block, start: offsetIn(node, a - start), end: offsetIn(node, z - start) };
    else span = { ...(span as Span), endBlock: block, end: offsetIn(node, z - start) };
  });
  return span ? trimSpan(blocks.map(({ node }) => node.textBetween(0, node.content.size, "", leafTextOf)), span) : null;
}

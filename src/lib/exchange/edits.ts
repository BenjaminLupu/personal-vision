// The author's corrections to the text a proposal brings (the text in green). Pure functions: the store keeps the corrections by key and
// the file of the decisions writes them down; the batch file itself, which is Claude's (or Word's), is never touched.
import type { Change } from "./format";

/** The change as the author sees it now: the proposed text replaced by the correction, when there is one. */
export function withEdit(change: Change, edit: string | undefined): Change {
  return edit === undefined ? change : { ...change, after: edit };
}

/**
 * The corrections, once `key` has been corrected to `text` (a new object). A text that is the proposed one is no correction: it is taken
 * out, so that a proposal put back as it was is not marked as corrected.
 */
export function setEdit(edits: Record<string, string>, key: string, text: string, proposed: string): Record<string, string> {
  const { [key]: _gone, ...rest } = edits;
  return text === proposed ? rest : { ...rest, [key]: text };
}

/** The corrections of proposals that are still waiting: those of a decided proposal, or of a batch that went away, are dropped. */
export function keepEdits(edits: Record<string, string>, waiting: Iterable<string>): Record<string, string> {
  const live = new Set(waiting);
  return Object.fromEntries(Object.entries(edits).filter(([key]) => live.has(key)));
}

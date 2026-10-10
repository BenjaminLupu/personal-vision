// What the tab of the comments is showing (not kept in the project): the comment that is current, the filter, the threads that are
// folded, and the comment that is being written (a passage that was selected, waiting for its text).
import type { Filter } from "$lib/comments/order";
import type { Target } from "$lib/comments/anchor";

class CommentsPanel {
  current = $state<string | null>(null);
  filter = $state<Filter>("open");
  /** The ids of the threads that are folded (reduced to one line). */
  folded = $state<Set<string>>(new Set());
  /** A passage was chosen and its comment is being written. */
  composing = $state<{ target: Target; quote: string; title?: boolean } | null>(null);
  /** The name that the comments are written under, asked once when the settings have none. */
  nameAsked = $state("");

  isFolded(id: string) {
    return this.folded.has(id);
  }
  fold(id: string, value: boolean) {
    const next = new Set(this.folded);
    if (value) next.add(id);
    else next.delete(id);
    this.folded = next;
  }
  foldAll(ids: string[], value: boolean) {
    this.folded = value ? new Set(ids) : new Set();
  }
  select(id: string | null) {
    this.current = id;
  }
}

export const commentsPanel = new CommentsPanel();

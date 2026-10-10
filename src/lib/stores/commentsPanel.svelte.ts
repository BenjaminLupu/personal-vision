// What the tab of the comments is showing (not kept in the project): the comment that is current, the one under the pointer, and the
// comment that is being written (a passage that was selected, waiting for its text).
import type { Target } from "$lib/comments/anchor";

class CommentsPanel {
  current = $state<string | null>(null);
  /** The comment under the pointer, in the text or in the list: both show it. */
  hot = $state<string | null>(null);
  /** The comment whose passage or icon the pointer is on in the text (not the card in the list): its icon gets the round tint. */
  over = $state<string | null>(null);
  /** The closed comments are in the tab too (the arrows go through all of them); for the session, off at the start. */
  showClosed = $state(false);
  /** A passage was chosen and its comment is being written. */
  composing = $state<{ target: Target; quote: string; title?: "scene" | "chapter" | "project" } | null>(null);
  /** The name that the comments are written under, asked once when the settings have none. */
  nameAsked = $state("");

  select(id: string | null) {
    this.current = id;
  }
}

export const commentsPanel = new CommentsPanel();

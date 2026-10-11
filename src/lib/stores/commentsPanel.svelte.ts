// What the tab of the comments is showing (not kept in the project): the comment that is current, the one under the pointer, and the
// comment that is being written (a passage that was selected, waiting for its text).
import type { Target } from "$lib/comments/anchor";
import { rightTabs } from "./rightTabs.svelte";
import { panels } from "./panels.svelte";
import { comments } from "./comments.svelte";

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
  /** The tab of the comments is on the screen: the bubble of the current comment is then marked in the text, like the call of the note
   * that is open in the tab of the notes. */
  get tabShown(): boolean {
    return panels.rightOpen && rightTabs.visible.comments && rightTabs.active === "comments";
  }
  /** Is the comment shown in the text (underlined, with its bubble)? A closed one is hidden unless the switch of the tab is on. */
  shows(id: string): boolean {
    const c = comments.get(id);
    return !c?.done || this.showClosed;
  }
  /** The id of the comment under a DOM target of an editor, when that comment is shown; else null. */
  shownAt(target: EventTarget | null): string | null {
    const id = (target as HTMLElement | null)?.closest?.<HTMLElement>("[data-comment]")?.dataset.comment;
    return id && this.shows(id) ? id : null;
  }
  /** A click on a passage or on its bubble, or the menu: the comment becomes the current one, and the tab shows it — the panel of the tabs
   * is opened when it was closed. */
  reveal(id: string) {
    this.current = id;
    rightTabs.openTab("comments");
  }
}

export const commentsPanel = new CommentsPanel();

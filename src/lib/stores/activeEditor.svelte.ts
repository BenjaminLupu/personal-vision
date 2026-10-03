// The scene editor the user is working in: Mise en forme (bold/italic) acts on
// it, and its selection decides whether the buttons read as pressed.
import { Selection, type EditorState } from "prosemirror-state";
import type { MarkType } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { toggleMark } from "prosemirror-commands";
import { schema } from "$lib/editor/schema";
import { docToBlocks } from "$lib/editor/convert";

function markActive(state: EditorState, type: MarkType): boolean {
  // (not destructured: `$from` as a variable name is reserved by Svelte in this file type)
  const sel = state.selection;
  if (sel.empty) return !!type.isInSet(state.storedMarks || sel.$from.marks());
  return state.doc.rangeHasMark(sel.from, sel.to, type);
}

class ActiveEditor {
  // a ProseMirror view must not be wrapped in a reactive proxy
  view = $state.raw<EditorView | null>(null);
  strong = $state(false);
  em = $state(false);
  /** The text selected in the last editor used (kept when the focus goes to a panel): the assistant's "Sélection". */
  selectedText = $state("");

  /** Every mounted scene editor, so a click in the navigation can put the cursor in one. */
  private views = new Map<string, EditorView>();
  private flushers = new Map<string, () => void>();

  /** `flush` reports the editor's pending typing to the document right away. */
  register(sceneId: string, view: EditorView, flush: () => void) {
    this.views.set(sceneId, view);
    this.flushers.set(sceneId, flush);
  }
  unregister(sceneId: string, view: EditorView) {
    if (this.views.get(sceneId) === view) {
      this.views.delete(sceneId);
      this.flushers.delete(sceneId);
    }
  }
  /** Typing is reported to the document a moment after it happens; saving or
   * closing must not leave out that last moment. */
  flushAll() {
    for (const flush of this.flushers.values()) flush();
  }
  /** Puts the cursor at the very start of a scene and gives it the focus, without scrolling. */
  focusStart(sceneId: string): boolean {
    const view = this.views.get(sceneId);
    if (!view) return false;
    view.dispatch(view.state.tr.setSelection(Selection.atStart(view.state.doc)));
    view.focus();
    return true;
  }

  /** The scene the cursor is in and its text before and after the cursor, for Astérisme. The block the
   * cursor is in is cut at the cursor: what is before it stays before, what is after it goes after. */
  splitAtCursor(): { sceneId: string; before: string[]; after: string[] } | null {
    const view = this.view;
    if (!view) return null;
    const sceneId = [...this.views].find(([, v]) => v === view)?.[0];
    if (!sceneId) return null;
    const { doc, selection } = view.state;
    const pos = selection.$head.pos;
    const blocks = (from: number, to: number) => docToBlocks(schema.topNodeType.create(null, doc.slice(from, to).content));
    return { sceneId, before: blocks(0, pos), after: blocks(pos, doc.content.size) };
  }

  attach(view: EditorView) {
    this.view = view;
    this.refresh(view.state);
  }
  /** The editor is going away (scene folded, chapter unmounted). */
  detach(view: EditorView) {
    if (this.view === view) {
      this.view = null;
      this.strong = this.em = false;
      this.selectedText = "";
    }
  }
  refresh(state: EditorState) {
    const sel = state.selection;
    this.selectedText = sel.empty ? "" : state.doc.textBetween(sel.from, sel.to, "\n", "\n");
    this.strong = markActive(state, schema.marks.strong);
    this.em = markActive(state, schema.marks.em);
  }
  toggle(kind: "strong" | "em"): boolean {
    const view = this.view;
    if (!view) return false;
    toggleMark(schema.marks[kind])(view.state, view.dispatch);
    view.focus();
    this.refresh(view.state);
    return true;
  }
}

export const activeEditor = new ActiveEditor();

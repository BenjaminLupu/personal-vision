// The scene editor the user is working in: Mise en forme (bold/italic) acts on
// it, and its selection decides whether the buttons read as pressed.
import { Selection, type EditorState } from "prosemirror-state";
import type { MarkType } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { toggleMark } from "prosemirror-commands";
import { schema } from "$lib/editor/schema";
import { docToBlocks } from "$lib/editor/convert";
import { cutTransaction, pasteTransaction, selectedPlainText } from "$lib/editor/clipboard";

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
  /** The editor of a scene, if it is on the page (not folded, its chapter mounted). */
  viewOf(sceneId: string): EditorView | undefined {
    return this.views.get(sceneId);
  }
  /** The editor whose text is at this height of the window, if any. */
  viewAtHeight(y: number): EditorView | undefined {
    for (const view of this.views.values()) {
      const r = view.dom.getBoundingClientRect();
      if (y >= r.top && y <= r.bottom) return view;
    }
    return undefined;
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

  /** Something is selected in the editor last used (what Couper and Copier of the menu act on). */
  get hasSelection(): boolean {
    return !!this.view && !this.view.state.selection.empty;
  }
  /** The text of the selection, as Copier puts it in the clipboard. */
  selectionText(): string {
    return this.view ? selectedPlainText(this.view.state) : "";
  }
  /** Couper: the selection is removed (the caller has copied it). */
  cut(): boolean {
    const tr = this.view && cutTransaction(this.view.state);
    if (!this.view || !tr) return false;
    this.view.dispatch(tr);
    this.view.focus();
    return true;
  }
  /** Coller: the text replaces the selection, as plain text. */
  paste(text: string): boolean {
    const tr = this.view && pasteTransaction(this.view.state, text);
    if (!this.view || !tr) return false;
    this.view.dispatch(tr);
    this.view.focus();
    return true;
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
    }
  }
  refresh(state: EditorState) {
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

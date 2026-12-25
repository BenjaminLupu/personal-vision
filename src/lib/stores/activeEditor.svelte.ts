// The scene editor the user is working in: Mise en forme (bold/italic) acts on
// it, and its selection decides whether the buttons read as pressed.
import { Selection, type EditorState } from "prosemirror-state";
import type { MarkType } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { toggleMark } from "prosemirror-commands";
import { liftListItem, wrapInList } from "prosemirror-schema-list";
import { schema } from "$lib/editor/schema";
import { loweredAt, lowerVoice } from "$lib/editor/voice";
import { docToBlocks } from "$lib/editor/convert";
import { cutTransaction, pasteTransaction, selectedPlainText } from "$lib/editor/clipboard";
import { doc as document } from "$lib/stores/document.svelte";
import { callLabels, newLabel, withoutCall } from "$lib/project/notes";
import { notesPane } from "$lib/stores/notesPane.svelte";
import { comments } from "$lib/stores/comments.svelte";

/** Where the call of a note is in an editor's document (its position), or -1. */
function callPos(view: EditorView, label: string): number {
  let found = -1;
  view.state.doc.descendants((node, pos) => {
    if (found < 0 && node.type === schema.nodes.footnote_ref && node.attrs.label === label) found = pos;
    return found < 0;
  });
  return found;
}

/** The cursor is in an item of a list. */
function inList(state: EditorState): boolean {
  const sel = state.selection;
  for (let d = sel.$from.depth; d > 0; d--) if (sel.$from.node(d).type === schema.nodes.bullet_list) return true;
  return false;
}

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
  /** The selection is in superscript. */
  sup = $state(false);
  /** Someone shouts at the selection (capitals). */
  scream = $state(false);
  /** How many steps the voice is lowered at the selection (0: not). */
  lowered = $state(0);
  em = $state(false);
  /** The cursor is in an item of a list (B34). */
  list = $state(false);
  /** The editor used last is the one of a footnote (B11): only the text style applies there (Bold, Italic). */
  inNote = $state(false);
  /** The title the cursor was last in (of a scene, a chapter or the project), until a text editor takes the focus: what "Comment the selection" is about. */
  title = $state<{ kind: "scene" | "chapter" | "project"; sceneId: string; start: number; end: number } | null>(null);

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
    notesPane.flush();
  }
  /** The editor of a scene, if it is on the page (not folded, its chapter mounted). */
  viewOf(sceneId: string): EditorView | undefined {
    return this.views.get(sceneId);
  }
  /** The scene that a scene editor is the one of (null for the editor of a note). */
  sceneIdOf(view: EditorView): string | null {
    for (const [sceneId, v] of this.views) if (v === view) return sceneId;
    return null;
  }
  /** The scene whose editor holds this element (null for a note, or anything else). */
  sceneOfElement(el: Node): string | null {
    for (const [sceneId, v] of this.views) if (v.dom.contains(el)) return sceneId;
    return null;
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
    const blocks = (from: number, to: number) => docToBlocks(schema.topNodeType.create(null, doc.cut(from, to).content));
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

  /** The cursor is in a title: `sceneId` is the scene it belongs to (the first one of the chapter, for a chapter or the project);
   * `start` to `end`: the words selected in it (a point when there are none). */
  focusTitle(kind: "scene" | "chapter" | "project", sceneId: string | undefined, start = 0, end = 0) {
    this.title = sceneId ? { kind, sceneId, start, end } : null;
  }

  attach(view: EditorView) {
    this.title = null;
    if ([...this.views.values()].includes(view)) this.sceneView = view;
    this.view = view;
    this.inNote = ![...this.views.values()].includes(view);
    this.refresh(view.state);
  }
  /** The editor of a note goes away (its pane is closed or shows another note): the buttons go back to the text of the scene used last. */
  detachNote(view: EditorView) {
    if (this.view !== view) return;
    const scene = [...this.views.values()].find((v) => v === this.sceneView);
    if (scene) this.attach(scene);
    else this.detach(view);
  }
  /** The editor of a scene used last (the one the buttons go back to when the pane of a note closes). */
  private sceneView: EditorView | null = null;
  /** The editor of the text where the cursor is: the one in use, or, when a note has the focus (the pane takes it as it opens), the scene
   * editor used last, with the cursor that it kept; null when there is none on the page. */
  get textView(): EditorView | null {
    if (this.view && !this.inNote) return this.view;
    return this.sceneView && [...this.views.values()].includes(this.sceneView) ? this.sceneView : null;
  }
  /** The editor is going away (scene folded, chapter unmounted). */
  detach(view: EditorView) {
    if (this.view === view) {
      this.view = null;
      this.inNote = false;
      this.strong = this.em = this.sup = this.scream = false;
      this.lowered = 0;
    }
  }
  refresh(state: EditorState) {
    this.strong = markActive(state, schema.marks.strong);
    this.em = markActive(state, schema.marks.em);
    this.sup = markActive(state, schema.marks.sup);
    this.scream = markActive(state, schema.marks.scream);
    this.lowered = loweredAt(state);
    this.list = inList(state);
  }
  /** Liste à puces (B34): the paragraphs of the selection become the items of a list, or, when the cursor is in a list, leave it. */
  toggleList(): boolean {
    const view = this.view;
    if (!view || ![...this.views.values()].includes(view)) return false; // (a note holds no list)
    const command = inList(view.state) ? liftListItem(schema.nodes.list_item) : wrapInList(schema.nodes.bullet_list);
    const done = command(view.state, view.dispatch);
    view.focus();
    this.refresh(view.state);
    return done;
  }
  /** Note: puts the call of a new footnote at the end of the selection (B11). Its note is made, empty, when the scene is reported to the document. */
  insertNote(): boolean {
    const view = this.textView;
    if (!view) return false;
    const sceneId = [...this.views].find(([, v]) => v === view)?.[0];
    if (!sceneId) return false;
    const taken = [...callLabels(docToBlocks(view.state.doc)), ...(document.findScene(sceneId)?.notes ?? []).map((n) => n.label)];
    const label = newLabel(taken);
    const call = schema.nodes.footnote_ref.create({ label });
    const at = view.state.selection.to;
    const tr = view.state.tr.insert(at, call);
    tr.setSelection(Selection.near(tr.doc.resolve(at + call.nodeSize)));
    view.dispatch(tr.scrollIntoView());
    this.flushers.get(sceneId)?.(); // the document makes the (empty) note of the new call
    notesPane.show({ sceneId, label }); // and the pane opens on it, ready to be written in
    notesPane.creating = { sceneId, label }; // (it is being made: "Save" or "Cancel")
    return true;
  }

  /** Puts the cursor right after the call of a note and gives the focus to the text (the pane is closed with Esc). */
  focusCall(sceneId: string, label: string): boolean {
    const view = this.views.get(sceneId);
    const pos = view ? callPos(view, label) : -1;
    if (!view || pos < 0) return false;
    view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(pos + 1))));
    view.focus();
    return true;
  }

  /** Puts the cursor of the text right after the call of a note, without taking the focus (it stays in the pane of the note);
   * this scene is then the one that the buttons of Mise en forme act on. */
  placeCursorAtCall(sceneId: string, label: string): boolean {
    const view = this.views.get(sceneId);
    const pos = view ? callPos(view, label) : -1;
    if (!view || pos < 0) return false;
    view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(pos + 1))));
    this.attach(view);
    return true;
  }

  /** Where the call of a note is on the page, if its scene is in the paper. */
  callElement(sceneId: string, label: string): Element | null {
    const view = this.views.get(sceneId);
    const pos = view ? callPos(view, label) : -1;
    return view && pos >= 0 ? (view.nodeDOM(pos) as Element | null) : null;
  }

  /** Deletes a note with its call (B11). A scene that is not in the paper is changed in the document directly. */
  deleteNote(sceneId: string, label: string) {
    const view = this.views.get(sceneId);
    const pos = view ? callPos(view, label) : -1;
    if (view && pos >= 0) {
      view.dispatch(view.state.tr.delete(pos, pos + 1));
      this.flushers.get(sceneId)?.();
    } else {
      const scene = document.findScene(sceneId);
      if (scene) document.replaceSceneBlocks(sceneId, withoutCall(scene.paragraphs, label));
    }
    comments.drop(comments.idsInNote(sceneId, label)); // (the passages of the note go with it)
    document.deleteNote(sceneId, label);
  }
  /** Writes a character at the cursor, in the text used last or, when a title has the focus, in the title (the palette of accented letters).
   * At the start of a paragraph (or of the title) `atStart` is written instead, when it is given (the em dash takes its space there). */
  insertText(text: string, atStart = text): boolean {
    const focused = window.document.activeElement;
    if (focused instanceof HTMLElement && focused.classList.contains("title-text") && focused.isContentEditable) {
      const sel = window.getSelection();
      let first = false;
      if (sel && sel.rangeCount) {
        const head = sel.getRangeAt(0).cloneRange();
        head.selectNodeContents(focused);
        head.setEnd(sel.getRangeAt(0).startContainer, sel.getRangeAt(0).startOffset);
        first = head.toString() === "";
      }
      return window.document.execCommand("insertText", false, first ? atStart : text); // (`document` is the store of the project here)
    }
    const view = this.view;
    if (!view) return false;
    view.dispatch(view.state.tr.insertText(view.state.selection.$from.parentOffset === 0 ? atStart : text).scrollIntoView());
    view.focus();
    this.refresh(view.state);
    return true;
  }
  /** The voice goes one step lower (1) or back up (-1) at the selection. */
  lower(delta: 1 | -1): boolean {
    const view = this.view;
    if (!view) return false;
    lowerVoice(delta)(view.state, view.dispatch);
    view.focus();
    this.refresh(view.state);
    return true;
  }
  toggle(kind: "strong" | "em" | "sup" | "scream"): boolean {
    const view = this.view;
    if (!view) return false;
    toggleMark(schema.marks[kind])(view.state, view.dispatch);
    view.focus();
    this.refresh(view.state);
    return true;
  }
}

export const activeEditor = new ActiveEditor();

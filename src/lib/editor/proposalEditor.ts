// The text in green of a proposal (what is proposed to be written) can be corrected in the page, before it is accepted. The green text is a
// widget of the editor of the scene (see `changesPlugin.ts`); a click on it turns it into a small editor of its own, with the same schema
// as the text: bold and italic (and the tab Formatting, as for a footnote) work in it. What is typed is reported to the exchange store, which
// keeps it with the decisions and writes it in place of the proposed text when the proposal is accepted. The file of the batch is not touched.
import { EditorState, Selection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, undo, redo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { baseKeymap, toggleMark } from "prosemirror-commands";
import { schema } from "./schema";
import { lowerVoice } from "./voice";
import { accentsPlugin } from "./accents";
import { blocksToDoc, docToBlocks, serializeInline, textToSlice } from "./convert";
import { blocksOf } from "$lib/exchange/locate";
import { exchange } from "$lib/stores/exchange.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { doc } from "$lib/stores/document.svelte";

const SYNC_MS = 250;

/** What the editor holds, as the markdown of a proposal: one paragraph's text for a passage, paragraphs apart by a blank line for whole paragraphs. */
export function proposalMarkdown(state: EditorState, paragraphs: boolean): string {
  if (!paragraphs) {
    // (the spaces at the ends of a passage count: " et voilà" does not join the word before it)
    const parts: string[] = [];
    state.doc.forEach((node) => parts.push(serializeInline(node)));
    return parts.join(" ");
  }
  return docToBlocks(state.doc)
    .map((b) => (b === "" ? "&nbsp;" : b))
    .join("\n\n");
}

/** The document of the editor for a proposal's text. */
export function proposalDoc(markdown: string, paragraphs: boolean) {
  return paragraphs ? blocksToDoc(blocksOf(markdown), { notes: false }) : blocksToDoc([markdown], { notes: false, lists: false });
}

/**
 * Makes the green text `root` (already drawn) editable on a click. `outer` is the editor of the scene it stands in, which gets the focus
 * back with Esc. The editor is kept as long as the widget lives; `destroy` frees it.
 */
export function makeEditable(root: HTMLElement, o: { key: string; markdown: string; paragraphs: boolean; outer: EditorView }): { destroy: () => void } {
  let view: EditorView | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const report = () => {
    clearTimeout(timer);
    timer = undefined;
    if (view) exchange.setEdit(o.key, proposalMarkdown(view.state, o.paragraphs));
  };

  function activate(event: MouseEvent) {
    if (view || exchange.locked) return;
    const host = document.createElement(o.paragraphs ? "div" : "span");
    host.className = "chg-editor";
    root.replaceChildren(host);
    root.classList.add("editing");
    exchange.editingKey = o.key;
    const mine = new EditorView(host, {
      state: EditorState.create({
        doc: proposalDoc(o.markdown, o.paragraphs),
        plugins: [
          history(),
          accentsPlugin(),
          keymap({
            "Mod-z": undo,
            "Mod-y": redo,
            "Shift-Mod-z": redo,
            "Mod-b": toggleMark(schema.marks.strong),
            "Mod-i": toggleMark(schema.marks.em),
            "Mod-Shift-=": toggleMark(schema.marks.sup),
            "Mod-Shift-+": toggleMark(schema.marks.sup),
            "Mod-Shift-a": toggleMark(schema.marks.scream),
            "Mod-Shift-b": lowerVoice(1),
            Escape: () => {
              report();
              o.outer.focus();
              return true;
            },
            // a passage is one paragraph: Enter ends the correction, as in a title
            Enter: () => {
              if (o.paragraphs) return false;
              report();
              o.outer.focus();
              return true;
            },
            "Shift-Enter": (state, dispatch) => {
              dispatch?.(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView());
              return true;
            }
          }),
          keymap(baseKeymap)
        ]
      }),
      attributes: { spellcheck: doc.spellcheck ? "true" : "false" },
      editable: () => !exchange.locked,
      dispatchTransaction(tr) {
        mine.updateState(mine.state.apply(tr));
        if (mine.hasFocus()) activeEditor.refresh(mine.state);
        if (tr.docChanged) {
          clearTimeout(timer);
          timer = setTimeout(report, SYNC_MS);
        }
      },
      handleDOMEvents: {
        focus(v) {
          activeEditor.attach(v); // the buttons of the tab Formatting act here, as in a footnote
          exchange.editingKey = o.key;
          exchange.editFlusher = report;
          return false;
        },
        blur() {
          report();
          // the editor of the scene takes the selection back; a green text that was erased altogether goes (the proposal now takes the passage away)
          if (exchange.editingKey === o.key) exchange.editingKey = null;
          return false;
        }
      },
      // whatever is pasted becomes plain text
      handlePaste(v, e) {
        const text = e.clipboardData?.getData("text/plain");
        if (text == null) return false;
        v.dispatch(v.state.tr.replaceSelection(textToSlice(text)).scrollIntoView());
        e.preventDefault();
        return true;
      }
    });
    view = mine;
    // the cursor goes where the click was (at the end when that is not found)
    const at = mine.posAtCoords({ left: event.clientX, top: event.clientY });
    try {
      mine.dispatch(mine.state.tr.setSelection(at ? Selection.near(mine.state.doc.resolve(at.pos)) : Selection.atEnd(mine.state.doc)));
    } catch {
      /* the cursor stays at the start */
    }
    mine.focus();
  }

  root.addEventListener("click", activate);
  return {
    destroy() {
      root.removeEventListener("click", activate);
      if (!view) return;
      const gone = view;
      if (timer) report();
      view = null;
      if (exchange.editingKey === o.key) exchange.editingKey = null;
      if (exchange.editFlusher === report) exchange.editFlusher = null;
      activeEditor.detachNote(gone);
      gone.destroy();
    }
  };
}

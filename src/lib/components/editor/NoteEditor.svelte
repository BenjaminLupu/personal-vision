<script lang="ts">
  // The text of ONE footnote, in the pane at the foot of the editor (B11). A note is normal text — paragraphs, bold,
  // italic — so it has an editor like a scene's, only smaller, and without calls to other notes. It is rebuilt when the
  // note changes (the pane puts it in a `{#key}`), and reports its text to the document shortly after typing stops.
  import { onMount } from "svelte";
  import { EditorState, Selection } from "prosemirror-state";
  import { EditorView } from "prosemirror-view";
  import { history, undo, redo } from "prosemirror-history";
  import { keymap } from "prosemirror-keymap";
  import { baseKeymap, toggleMark } from "prosemirror-commands";
  import "prosemirror-view/style/prosemirror.css";
  import { schema } from "$lib/editor/schema";
  import { lowerVoice } from "$lib/editor/voice";
  import { accentsPlugin } from "$lib/editor/accents";
  import { nbspPlugin } from "$lib/editor/nbspPlugin";
  import { frenchSpacingOn } from "$lib/typography/enabled";
  import { blocksToDoc, docToBlocks, textToSlice } from "$lib/editor/convert";
  import { doc } from "$lib/stores/document.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { notesPane } from "$lib/stores/notesPane.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { search } from "$lib/stores/search.svelte";
  import { searchPlugin } from "$lib/editor/searchPlugin";
  import { changesPlugin } from "$lib/editor/changesPlugin";
  import { revisionPlugin, sceneMap } from "$lib/editor/revisionPlugin";
  import { revise } from "$lib/stores/revise.svelte";
  import { commentsPlugin } from "$lib/editor/commentsPlugin";
  import { commentRanges, reconcileMarks } from "$lib/editor/commentMarks";
  import { comments } from "$lib/stores/comments.svelte";
  import { commentsPanel } from "$lib/stores/commentsPanel.svelte";

  let { sceneId, label, paragraphs, onescape }: { sceneId: string; label: string; paragraphs: string[]; onescape: () => void } = $props();

  const SYNC_MS = 250;
  let host: HTMLDivElement | undefined = $state();
  let editor: EditorView | undefined;

  // Spell checking is an option of the project.
  $effect(() => {
    const on = doc.spellcheck;
    editor?.setProps({ attributes: { spellcheck: on ? "true" : "false" } });
  });
  $effect(() => {
    void exchange.locked;
    void exchange.editingKey; // (while a green text is corrected inside this editor, it does not own the selection)
    editor?.setProps({ editable: () => !exchange.locked && exchange.editingKey === null });
  });
  // The occurrences of the search in this note are highlighted, like those of a scene.
  $effect(() => {
    void search.matcher;
    void search.current;
    editor?.dispatch(editor.state.tr.setMeta("search", true));
  });
  // The modifications Claude proposed for this note are shown in its text, like those of a scene.
  $effect(() => {
    void exchange.placed;
    void exchange.current;
    void exchange.hotKey;
    editor?.dispatch(editor.state.tr.setMeta("changes", true));
  });
  // The passages of the comments in this note (B32): put in from the store, not while typing is not yet reported, and drawn again when the
  // comment that is current or under the pointer changes (as in the editor of a scene).
  let typing = false;
  let held = new Set<string>();
  function reconcile() {
    if (!editor || typing) return;
    const tr = reconcileMarks(editor.state, comments.wantedIn(sceneId, label), sceneMap(editor.state));
    if (tr) editor.dispatch(tr);
    held = new Set(commentRanges(editor.state.doc).map((r) => r.id));
  }
  $effect(() => {
    void comments.located;
    void comments.list;
    reconcile();
  });
  $effect(() => {
    void comments.list;
    void commentsPanel.current;
    void commentsPanel.hot;
    void commentsPanel.over;
    void commentsPanel.showClosed;
    void commentsPanel.tabShown;
    editor?.dispatch(editor.state.tr.setMeta("comments", true));
  });
  // The pane asks for the focus when a note is opened by a click or by the Note button.
  $effect(() => {
    if (notesPane.focusRequest) editor?.focus();
  });

  onMount(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const view: EditorView = new EditorView(host!, {
      state: EditorState.create({
        doc: blocksToDoc(paragraphs, { notes: false }),
        plugins: [
          history(),
          accentsPlugin(frenchSpacingOn), // "é*" gives "É", "oe*" gives "œ", and the words with the ligature get it; ; ! ? : take their no-break space
          nbspPlugin(), // the no-break spaces are marked by a dot when they are shown
          searchPlugin(sceneId, label),
          changesPlugin(sceneId, label),
          revisionPlugin(sceneId, label),
          commentsPlugin(),
          keymap({
            "Mod-z": undo,
            "Mod-y": redo,
            "Shift-Mod-z": redo,
            "Mod-b": toggleMark(schema.marks.strong),
            "Mod-i": toggleMark(schema.marks.em),
            "Mod-Shift-=": toggleMark(schema.marks.sup), // (as in Word; on a French keyboard the key of "=" gives "+" with Shift)
            "Mod-Shift-+": toggleMark(schema.marks.sup),
            "Mod-Shift-a": toggleMark(schema.marks.scream), // someone shouts (as "All caps" of Word)
            "Mod-Shift-b": lowerVoice(1), // the voice goes one step lower
            Escape: () => {
              onescape();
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
      editable: () => !exchange.locked && exchange.editingKey === null,
      dispatchTransaction(tr) {
        view.updateState(view.state.apply(tr));
        if (view.hasFocus()) activeEditor.refresh(view.state); // (the Bold and Italic buttons follow the cursor)
        // (the marks of the comments that are put in or taken off are not typing)
        if (tr.docChanged && !tr.getMeta("commentMarks")) {
          typing = true;
          clearTimeout(pending);
          pending = setTimeout(sync, SYNC_MS);
        }
      },
      // the buttons of the Formatting tab (Bold, Italic) act on the text where the cursor is, a note included
      handleDOMEvents: {
        focus(v) {
          activeEditor.attach(v);
          return false;
        },
        // the passage under the pointer lights its comment, and a click on it (or on its bubble) goes to the comment
        mouseover: (_v, event) => {
          commentsPanel.hot = commentsPanel.over = commentsPanel.shownAt(event.target);
        },
        mouseleave: () => {
          commentsPanel.hot = commentsPanel.over = null;
        },
        click: (_v, event) => {
          const id = commentsPanel.shownAt(event.target);
          if (id) commentsPanel.reveal(id);
          return false;
        }
      },
      // whatever is pasted becomes plain text (GUIDE.md, A3)
      handlePaste(v, event) {
        const text = event.clipboardData?.getData("text/plain");
        if (text == null) return false;
        v.dispatch(v.state.tr.replaceSelection(textToSlice(text)).scrollIntoView());
        event.preventDefault();
        return true;
      }
    });
    editor = view;
    reconcile(); // the passages of the comments of this note
    if (notesPane.focusRequest) {
      view.focus();
      view.dispatch(view.state.tr.setSelection(Selection.atEnd(view.state.doc)));
    }

    function sync() {
      clearTimeout(pending);
      pending = undefined;
      const blocks = docToBlocks(view.state.doc, { empty: false });
      typing = false;
      if (revise.on) {
        // the mode "Propose changes": what differs from the text of the note in the files is kept as proposals
        revise.recordNote(sceneId, label, blocks);
        return;
      }
      doc.setNoteText(sceneId, label, blocks);
      // where the passages are now: the comments follow them, and one whose passage was erased goes (undoing brings it back)
      held = comments.syncScene(sceneId, commentRanges(view.state.doc), held, label);
    }

    notesPane.flusher = () => {
      if (pending) sync();
    };

    return () => {
      if (pending) sync(); // typing not yet reported must not be lost
      notesPane.flusher = null;
      activeEditor.detachNote(view);
      view.destroy();
      editor = undefined;
    };
  });
</script>

<div class="note-editor" bind:this={host}></div>

<style>
  .note-editor :global(.ProseMirror) {
    outline: none;
    min-height: 2.6em;
  }
  .note-editor :global(.search-hit) {
    background: var(--hit);
    color: var(--hit-text);
    border-radius: 2px;
  }
  .note-editor :global(.search-hit.current) {
    background: var(--hit-current);
  }
  /* proposed modifications, as in the text of a scene: red struck-through text, then the new text in green */
  .note-editor :global(.chg-del) {
    color: var(--del-text);
    text-decoration: line-through;
    text-decoration-thickness: 1px;
  }
  .note-editor :global(.chg-ins) {
    color: var(--ins-text);
  }
  .note-editor :global(.chg-del + .chg-ins) {
    margin-left: 3px;
  }
  .note-editor :global(.chg-del.hot),
  .note-editor :global(.chg-ins.hot) {
    outline: 1px solid color-mix(in srgb, var(--chg) 45%, transparent);
    outline-offset: 2px;
    border-radius: 2px;
  }
  .note-editor :global(.ProseMirror p) {
    margin: 0 0 6px;
  }
</style>

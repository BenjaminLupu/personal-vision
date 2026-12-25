<script lang="ts">
  // One ProseMirror editor for one scene (GUIDE.md, B2). It is the source of
  // truth for the scene's text while it is mounted; the Markdown blocks in the
  // document store follow it (shortly after typing stops, and when it goes
  // away), so folding the scene or unmounting its chapter loses nothing.
  import { onMount } from "svelte";
  import { EditorState, NodeSelection } from "prosemirror-state";
  import { EditorView } from "prosemirror-view";
  import { history, undo, redo } from "prosemirror-history";
  import { keymap } from "prosemirror-keymap";
  import { baseKeymap, toggleMark } from "prosemirror-commands";
  import { splitListItem } from "prosemirror-schema-list";
  import "prosemirror-view/style/prosemirror.css";
  import { schema } from "$lib/editor/schema";
  import { lowerVoice } from "$lib/editor/voice";
  import { accentsPlugin } from "$lib/editor/accents";
  import { nbspPlugin } from "$lib/editor/nbspPlugin";
  import { callGuard } from "$lib/editor/callGuard";
  import { frenchSpacingOn } from "$lib/typography/enabled";
  import { blocksToDoc, docToBlocks, textToSlice } from "$lib/editor/convert";
  import { doc } from "$lib/stores/document.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { search } from "$lib/stores/search.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { searchPlugin } from "$lib/editor/searchPlugin";
  import { changesPlugin } from "$lib/editor/changesPlugin";
  import { revisionPlugin, sceneMap } from "$lib/editor/revisionPlugin";
  import { bookmarkPlugin } from "$lib/editor/bookmarkPlugin";
  import { bookmarkRange, reconcileBookmark } from "$lib/editor/bookmarkMarks";
  import { bookmark } from "$lib/stores/bookmark.svelte";
  import { revise } from "$lib/stores/revise.svelte";
  import { commentsPlugin } from "$lib/editor/commentsPlugin";
  import { commentRanges, reconcileMarks } from "$lib/editor/commentMarks";
  import { comments } from "$lib/stores/comments.svelte";
  import { commentsPanel } from "$lib/stores/commentsPanel.svelte";
  import { notesPlugin } from "$lib/editor/notesPlugin";
  import { enterIsRedundant } from "$lib/editor/emptyParagraph";
  import { notesPane } from "$lib/stores/notesPane.svelte";
  import { crossScene, type Way } from "$lib/editor/crossScene";

  let { sceneId, blocks }: { sceneId: string; blocks: string[] } = $props();

  const SYNC_MS = 250;
  const ARROWS: Record<string, Way | undefined> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
  let host: HTMLDivElement | undefined = $state();
  let editor: EditorView | undefined;

  // The highlights follow the search: a transaction with a meta makes the editor
  // ask the plugin for its decorations again.
  $effect(() => {
    void search.matcher;
    void search.current;
    editor?.dispatch(editor.state.tr.setMeta("search", true));
  });

  // The modifications Claude proposed are shown in the text: told again when they change.
  $effect(() => {
    void exchange.placed;
    void exchange.current;
    void exchange.hotKey;
    editor?.dispatch(editor.state.tr.setMeta("changes", true));
  });

  // The passages of the comments (B32): the marks are put in from the store, whenever it changes (not while typing is not yet reported:
  // the store would still hold the old text), and drawn again when the comment that is current or under the pointer changes.
  let typing = false;
  let held = new Set<string>();
  function reconcile() {
    if (!editor || typing) return;
    const tr = reconcileMarks(editor.state, comments.wantedIn(sceneId), sceneMap(editor.state));
    if (tr) editor.dispatch(tr);
    held = new Set(commentRanges(editor.state.doc).map((r) => r.id));
  }
  $effect(() => {
    void comments.located;
    void comments.list;
    reconcile();
  });
  // The marker "where I am" (B45): its mark is put in from the store, and the editor holds it while the text is typed in.
  let marked = false;
  function reconcileMarker() {
    if (!editor || typing) return;
    const tr = reconcileBookmark(editor.state, bookmark.wantedIn(sceneId), sceneMap(editor.state));
    if (tr) editor.dispatch(tr);
    marked = !!bookmarkRange(editor.state.doc);
  }
  $effect(() => {
    void bookmark.located;
    reconcileMarker();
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

  // The numbers of the footnote calls follow the scenes before this one.
  // The call of the note open in the pane is marked.
  $effect(() => {
    void doc.noteBases;
    void notesPane.open;
    void notesPane.shown;
    editor?.dispatch(editor.state.tr.setMeta("notes", true));
  });

  // The pointer rests on a call: a bubble shows the note (BACKLOG.md, B11).
  const BUBBLE_DELAY_MS = 350;
  let bubbleTimer: ReturnType<typeof setTimeout> | undefined;
  function hoverCall(event: MouseEvent) {
    const call = (event.target as HTMLElement | null)?.closest<HTMLElement>(".fn-ref");
    clearTimeout(bubbleTimer);
    if (!call) {
      notesPane.hideBubble();
      return;
    }
    const label = call.dataset.label ?? "";
    bubbleTimer = setTimeout(() => {
      const box = call.getBoundingClientRect();
      notesPane.showBubble({ sceneId, label }, { x: box.left + box.width / 2, y: box.top });
    }, BUBBLE_DELAY_MS);
  }

  // Spell checking is an option of the project.
  $effect(() => {
    const on = doc.spellcheck; // read first: the editor does not exist yet when this runs for the first time
    editor?.setProps({ attributes: { spellcheck: on ? "true" : "false" } });
  });

  // Claude is working on the text: it can be read, not typed in. And while a green text of a proposal has the focus (it is corrected in
  // a small editor of its own, inside this one), this editor does not own the selection: it would put it back in its own text.
  $effect(() => {
    void exchange.locked;
    void exchange.editingKey;
    editor?.setProps({ editable: () => !exchange.locked && exchange.editingKey === null });
  });

  onMount(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const view: EditorView = new EditorView(host!, {
      state: EditorState.create({
        doc: blocksToDoc(blocks),
        plugins: [
          history(),
          callGuard(), // the keyboard never deletes the call of a footnote: the cursor goes across it
          accentsPlugin(frenchSpacingOn), // "é*" gives "É", "oe*" gives "œ", and the words with the ligature get it; ; ! ? : take their no-break space
          nbspPlugin(), // the no-break spaces are marked by a dot when they are shown
          searchPlugin(sceneId),
          changesPlugin(sceneId),
          revisionPlugin(sceneId),
          bookmarkPlugin(),
          commentsPlugin(),
          notesPlugin(sceneId),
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
            // no second empty paragraph in a row: the author asks for one empty paragraph, not for several (B26)
            // Enter in a list is a new item, and on an empty item it ends the list (B34)
            Enter: (state, dispatch) => enterIsRedundant(state) || splitListItem(schema.nodes.list_item)(state, dispatch),
            "Shift-Enter": (state, dispatch) => {
              dispatch?.(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView());
              return true;
            }
          }),
          keymap(baseKeymap)
        ]
      }),
      attributes: { spellcheck: doc.spellcheck ? "true" : "false" }, // in the language that the page declares for the text (`lang` of the paper)
      editable: () => !exchange.locked && exchange.editingKey === null,
      dispatchTransaction(tr) {
        const next = view.state.apply(tr);
        view.updateState(next);
        // (the marks of the comments that are put in or taken off are not typing)
        if (tr.docChanged && !tr.getMeta("commentMarks") && !tr.getMeta("bookmarkMarks")) {
          typing = true;
          clearTimeout(pending);
          pending = setTimeout(sync, SYNC_MS);
        }
        if (view.hasFocus()) {
          activeEditor.refresh(next);
          doc.setCurrentScene(sceneId);
        }
      },
      // at the edge of the scene the arrow keys go on into the next or the previous scene (BACKLOG.md, B1)
      handleKeyDown(v, event) {
        // Enter on a selected call opens its note
        const sel = v.state.selection;
        if (event.key === "Enter" && sel instanceof NodeSelection && sel.node.type === schema.nodes.footnote_ref) {
          notesPane.show({ sceneId, label: sel.node.attrs.label });
          return true;
        }
        const way = ARROWS[event.key];
        if (!way || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return false;
        return crossScene(sceneId, v, way);
      },
      // whatever is pasted becomes plain text (GUIDE.md, A3)
      handlePaste(v, event) {
        const text = event.clipboardData?.getData("text/plain");
        if (text == null) return false;
        v.dispatch(v.state.tr.replaceSelection(textToSlice(text)).scrollIntoView());
        event.preventDefault();
        return true;
      },
      // a click on the call of a note opens it in the pane
      handleClickOn(_v, _pos, node) {
        if (node.type !== schema.nodes.footnote_ref) return false;
        notesPane.show({ sceneId, label: node.attrs.label });
        return false; // the call is selected, as for any click
      },
      handleDOMEvents: {
        mouseover: (_v, event) => {
          hoverCall(event);
          commentsPanel.hot = commentsPanel.over = commentsPanel.shownAt(event.target);
        },
        // a click on a passage that is commented, or on its bubble, goes to the comment
        click: (_v, event) => {
          const id = commentsPanel.shownAt(event.target);
          if (id) commentsPanel.reveal(id);
          return false;
        },
        mouseleave: () => {
          clearTimeout(bubbleTimer);
          notesPane.hideBubble();
          commentsPanel.hot = commentsPanel.over = null;
        },
        focus(v) {
          activeEditor.attach(v);
          doc.setCurrentScene(sceneId);
          return false;
        }
      }
    });

    editor = view;
    reconcile(); // the passages of the comments of this scene
    reconcileMarker();

    function sync() {
      clearTimeout(pending);
      pending = undefined;
      const blocks = docToBlocks(view.state.doc);
      typing = false;
      if (revise.on) {
        // the mode "Propose changes": what differs from the files is kept as proposals, and the files are not changed. A passage that
        // is commented stays where its words are in the files, whatever the proposals do with it.
        revise.record(sceneId, blocks);
        return;
      }
      doc.setSceneBlocks(sceneId, blocks);
      // where the passages are now: the comments follow them, and one whose passage was erased goes (undoing brings it back)
      held = comments.syncScene(sceneId, commentRanges(view.state.doc), held);
      // and the marker "where I am": it follows its line, and goes with it
      marked = bookmark.follow(sceneId, bookmarkRange(view.state.doc), marked);
    }

    activeEditor.register(sceneId, view, () => {
      if (pending) sync();
    });

    return () => {
      if (pending) sync(); // typing not yet reported must not be lost
      activeEditor.unregister(sceneId, view);
      activeEditor.detach(view);
      view.destroy();
      editor = undefined;
    };
  });
</script>

<div class="scene-editor" bind:this={host}></div>

<style>
  .scene-editor :global(.ProseMirror) {
    outline: none;
  }
  .scene-editor :global(.search-hit) {
    background: var(--hit);
    color: var(--hit-text);
    border-radius: 2px;
  }
  .scene-editor :global(.search-hit.current) {
    background: var(--hit-current);
  }
  /* proposed modifications: red struck-through text, then the new text in green; a faint frame under the pointer */
  .scene-editor :global(.chg-del) {
    color: var(--del-text);
    text-decoration: line-through;
    text-decoration-thickness: 1px;
  }
  .scene-editor :global(.chg-ins) {
    color: var(--ins-text);
  }
  /* the call of a note that a change puts in (B41): a small round mark, in green */
  .scene-editor :global(.call-new) {
    display: inline-block;
    margin-left: 1px;
    padding: 0 0.35em;
    text-indent: 0; /* (the first line of the paragraph is indented: not this mark) */
    border-radius: 999px;
    font-size: 0.7em;
    font-weight: 700;
    line-height: 1.4;
    vertical-align: super;
    background: color-mix(in srgb, var(--ins-text) 16%, transparent);
  }
  /* whole paragraphs added by a change (B36): green, like the new text of a passage */
  .scene-editor :global(.chg-ins-block) {
    color: var(--ins-text);
  }
  .scene-editor :global(.chg-ins-block p) {
    margin: 0;
    text-indent: 1.5em;
  }
  .scene-editor :global(.chg-ins-block.hot) {
    outline: 1px solid color-mix(in srgb, var(--chg) 45%, transparent);
    outline-offset: 2px;
    border-radius: 2px;
  }
  .scene-editor :global(.chg-del + .chg-ins) {
    margin-left: 3px;
  }
  .scene-editor :global(.chg-del.hot),
  .scene-editor :global(.chg-ins.hot) {
    outline: 1px solid color-mix(in srgb, var(--chg) 45%, transparent);
    outline-offset: 2px;
    border-radius: 2px;
  }
  /* the marker "where I am" (B45): a blue arrow down onto a line in the left margin of the page, at the height of the line; the anchor takes no room */
  .scene-editor :global(.bm-anchor) {
    display: inline-block;
    width: 0;
    height: 0;
    text-indent: 0;
  }
  .scene-editor :global(.bm-dot) {
    position: absolute;
    left: -53px;
    width: 18px;
    height: 18px;
    margin-top: -0.7em;
    color: var(--marker-hover); /* the strong blue, as in the navigation (no change under the pointer) */
    --attn: var(--marker-hover);
    cursor: pointer;
  }
  .scene-editor :global(.bm-dot svg) {
    display: block;
    width: 100%;
    height: 100%;
  }
  /* the call of a footnote: its number, small and raised, with a wider zone to hit */
  .scene-editor :global(.fn-ref) {
    display: inline-block;
    padding: 0.35em 0.3em;
    margin: -0.35em -0.3em; /* the zone to hit is bigger than the number, and the line is not */
    text-indent: 0;
    cursor: pointer;
    user-select: none;
    position: relative;
    isolation: isolate;
    --attn: var(--note);
  }
  /* the tint is a round bubble around the number, not the whole zone to hit */
  .scene-editor :global(.fn-ref::after) {
    content: "";
    position: absolute;
    z-index: -1;
    left: 0.05em;
    right: 0.05em;
    top: calc((100% - 0.9em) * 0.34 - 0.08em);
    height: 0.9em;
    border-radius: 999px;
    background: transparent;
  }
  .scene-editor :global(.fn-ref:hover::after),
  .scene-editor :global(.fn-ref.fn-active::after) {
    background: color-mix(in srgb, var(--note) var(--tint), transparent);
  }
  .scene-editor :global(.fn-ref::before) {
    content: attr(data-n);
    font-size: 0.7em;
    vertical-align: super;
    line-height: 0;
    color: var(--note);
  }
  /* a call that is selected is marked while the text has the focus; with the focus in the pane, only the open note is */
  .scene-editor :global(.fn-ref.ProseMirror-selectednode) {
    outline: none;
  }
  .scene-editor :global(.ProseMirror-focused .fn-ref.ProseMirror-selectednode::after) {
    background: color-mix(in srgb, var(--note) var(--tint), transparent);
  }
  /* a list of bullets (B34): its items are closer to each other than paragraphs are, and have no first-line indent */
  .scene-editor :global(.ProseMirror ul) {
    margin: 0 0 12px;
    padding-left: 2.2em;
  }
  .scene-editor :global(.ProseMirror li) {
    margin: 0 0 3px;
  }
  .scene-editor :global(.ProseMirror li p) {
    margin: 0;
    text-indent: 0;
  }
  /* every paragraph has its first-line indent, the first of a scene included */
  .scene-editor :global(.ProseMirror p) {
    margin: 0 0 12px;
    text-indent: 1.4em;
  }
  .scene-editor :global(.ProseMirror h3),
  .scene-editor :global(.ProseMirror h4),
  .scene-editor :global(.ProseMirror h5),
  .scene-editor :global(.ProseMirror h6) {
    font-size: 1em;
    font-weight: 700;
    margin: 18px 0 8px;
  }
</style>

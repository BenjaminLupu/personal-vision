<script lang="ts">
  // One ProseMirror editor for one scene (GUIDE.md, B2). It is the source of
  // truth for the scene's text while it is mounted; the Markdown blocks in the
  // document store follow it (shortly after typing stops, and when it goes
  // away), so folding the scene or unmounting its chapter loses nothing.
  import { onMount } from "svelte";
  import { EditorState } from "prosemirror-state";
  import { EditorView } from "prosemirror-view";
  import { history, undo, redo } from "prosemirror-history";
  import { keymap } from "prosemirror-keymap";
  import { baseKeymap, toggleMark } from "prosemirror-commands";
  import "prosemirror-view/style/prosemirror.css";
  import { schema } from "$lib/editor/schema";
  import { blocksToDoc, docToBlocks, textToSlice } from "$lib/editor/convert";
  import { doc } from "$lib/stores/document.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { search } from "$lib/stores/search.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { searchPlugin } from "$lib/editor/searchPlugin";
  import { changesPlugin } from "$lib/editor/changesPlugin";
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

  // Spell checking is an option of the project.
  $effect(() => {
    const on = doc.spellcheck; // read first: the editor does not exist yet when this runs for the first time
    editor?.setProps({ attributes: { spellcheck: on ? "true" : "false" } });
  });

  // Claude is working on the text: it can be read, not typed in.
  $effect(() => {
    void exchange.locked;
    editor?.setProps({ editable: () => !exchange.locked });
  });

  onMount(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const view: EditorView = new EditorView(host!, {
      state: EditorState.create({
        doc: blocksToDoc(blocks),
        plugins: [
          history(),
          searchPlugin(sceneId),
          changesPlugin(sceneId),
          keymap({
            "Mod-z": undo,
            "Mod-y": redo,
            "Shift-Mod-z": redo,
            "Mod-b": toggleMark(schema.marks.strong),
            "Mod-i": toggleMark(schema.marks.em),
            "Shift-Enter": (state, dispatch) => {
              dispatch?.(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView());
              return true;
            }
          }),
          keymap(baseKeymap)
        ]
      }),
      attributes: { spellcheck: doc.spellcheck ? "true" : "false" }, // in the language that the page declares for the text (`lang` of the paper)
      editable: () => !exchange.locked,
      dispatchTransaction(tr) {
        const next = view.state.apply(tr);
        view.updateState(next);
        if (tr.docChanged) {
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
      handleDOMEvents: {
        focus(v) {
          activeEditor.attach(v);
          doc.setCurrentScene(sceneId);
          return false;
        }
      }
    });

    editor = view;

    function sync() {
      clearTimeout(pending);
      pending = undefined;
      doc.setSceneBlocks(sceneId, docToBlocks(view.state.doc));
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
  .scene-editor :global(.chg-del + .chg-ins) {
    margin-left: 3px;
  }
  .scene-editor :global(.chg-del.hot),
  .scene-editor :global(.chg-ins.hot) {
    outline: 1px solid color-mix(in srgb, var(--chg) 45%, transparent);
    outline-offset: 2px;
    border-radius: 2px;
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

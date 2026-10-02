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
  import { editorCursor } from "$lib/stores/editorCursor.svelte";

  let { sceneId, blocks }: { sceneId: string; blocks: string[] } = $props();

  const SYNC_MS = 250;
  let host: HTMLDivElement | undefined = $state();

  onMount(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const view: EditorView = new EditorView(host!, {
      state: EditorState.create({
        doc: blocksToDoc(blocks),
        plugins: [
          history(),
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
      attributes: { spellcheck: "false", lang: "fr" },
      dispatchTransaction(tr) {
        const next = view.state.apply(tr);
        view.updateState(next);
        if (tr.docChanged) {
          clearTimeout(pending);
          pending = setTimeout(sync, SYNC_MS);
        }
        if (view.hasFocus()) {
          activeEditor.refresh(next);
          editorCursor.set(sceneId, next.selection.$head.index(0));
          doc.setCurrentScene(sceneId);
        }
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
          editorCursor.set(sceneId, v.state.selection.$head.index(0));
          doc.setCurrentScene(sceneId);
          return false;
        }
      }
    });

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
    };
  });
</script>

<div class="scene-editor" bind:this={host}></div>

<style>
  .scene-editor :global(.ProseMirror) {
    outline: none;
  }
  .scene-editor :global(.ProseMirror p) {
    margin: 0 0 12px;
    text-indent: 1.4em;
  }
  .scene-editor :global(.ProseMirror p:first-child) {
    text-indent: 0;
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

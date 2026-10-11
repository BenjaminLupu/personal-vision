// The pane of the footnotes at the foot of the editor (B11): which note is open in it, and the bubble that shows a
// note's text when the pointer rests on its call. The text of the notes lives in the document store (`Scene.notes`);
// this only says which one is being read or written.
import { doc } from "$lib/stores/document.svelte";
import { callLabels, type Note } from "$lib/project/notes";

export type NoteRef = { sceneId: string; label: string };

class NotesPane {
  /** The note open in the pane, if any. */
  open = $state<NoteRef | null>(null);
  /** The pane was pulled out while no note is on the screen: it says "no note open", and only the arrows reach one. */
  empty = $state(false);
  /** The pane is out (with a note, or with none). */
  get visible(): boolean {
    return !!this.open || this.empty;
  }
  /** Counts up every time the text of the pane must take the focus (a click on a call, the Note button). */
  focusRequest = $state(0);
  /** The bubble over a call: where it is (the call's box) and which note it shows. */
  bubble = $state<(NoteRef & { x: number; y: number }) | null>(null);

  /** Reports the typing of the open note to the document (set by the editor of the pane). */
  flusher: (() => void) | null = null;
  flush() {
    this.flusher?.();
  }

  /** Every call of the loaded chapters, in reading order. */
  all(): NoteRef[] {
    const refs: NoteRef[] = [];
    for (const chapter of doc.chapters) {
      if (chapter.unloaded) continue;
      for (const scene of chapter.scenes) {
        if (scene.kind === "asterism") continue;
        for (const label of callLabels(scene.paragraphs)) refs.push({ sceneId: scene.id, label });
      }
    }
    return refs;
  }

  /** The number that the reader sees for a note: its place among the calls of the novel (0 when it has no call). */
  numberOf(ref: NoteRef): number {
    const scene = doc.findScene(ref.sceneId);
    if (!scene) return 0;
    const at = callLabels(scene.paragraphs).indexOf(ref.label);
    return at < 0 ? 0 : (doc.noteBases.get(ref.sceneId) ?? 0) + at + 1;
  }

  noteOf(ref: NoteRef | null): Note | undefined {
    return ref ? doc.findScene(ref.sceneId)?.notes?.find((n) => n.label === ref.label) : undefined;
  }

  show(ref: NoteRef, focus = true) {
    this.bubble = null;
    this.empty = false;
    this.open = { sceneId: ref.sceneId, label: ref.label };
    if (focus) this.focusRequest++;
  }
  /** Pulls the pane out with no note open. */
  showEmpty() {
    this.bubble = null;
    this.open = null;
    this.empty = true;
  }
  close() {
    this.open = null;
    this.empty = false;
  }

  /** The note before or after the open one, over the whole novel; null at the ends. */
  neighbour(way: -1 | 1): NoteRef | null {
    const open = this.open;
    if (!open) return null;
    const refs = this.all();
    const at = refs.findIndex((r) => r.sceneId === open.sceneId && r.label === open.label);
    return at < 0 ? null : (refs[at + way] ?? null);
  }

  showBubble(ref: NoteRef, box: { x: number; y: number }) {
    if (this.open && this.open.sceneId === ref.sceneId && this.open.label === ref.label) return; // it is in the pane already
    this.bubble = { ...ref, ...box };
  }
  hideBubble() {
    this.bubble = null;
  }
}

export const notesPane = new NotesPane();

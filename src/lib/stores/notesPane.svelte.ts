// The tab of the footnotes (B11): which note is open in it, and the bubble that shows a note's text when the pointer rests on its call. The text of the notes lives in the document store (`Scene.notes`);
// this only says which one is being read or written.
import { doc } from "$lib/stores/document.svelte";
import { callLabels, type Note } from "$lib/project/notes";
import { panels } from "$lib/stores/panels.svelte";
import { rightTabs } from "$lib/stores/rightTabs.svelte";

export type NoteRef = { sceneId: string; label: string };

class NotesPane {
  /** The note open in the tab, if any. */
  open = $state<NoteRef | null>(null);
  /** The tab of the notes is on the screen with a note open (the call of that note is marked in the text then). */
  get shown(): boolean {
    return !!this.open && panels.rightOpen && rightTabs.visible.notes && rightTabs.active === "notes";
  }
  /** The note that is being made (just created, not yet saved): the tab gives it "Save" and "Cancel", and the bin only when it is saved. */
  creating = $state<NoteRef | null>(null);
  isCreating(ref: NoteRef | null): boolean {
    return !!ref && !!this.creating && this.creating.sceneId === ref.sceneId && this.creating.label === ref.label;
  }
  /** Counts up every time the text of the note must take the focus (a click on a call, the Note button). */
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

  /** `focus`: the author asked for the note (a click on a call, the Note button): the tab comes out and the text takes the focus. Without
   * it the note only becomes the open one (a search or a change that is followed), and the tab shows it when it is looked at. */
  show(ref: NoteRef, focus = true) {
    this.bubble = null;
    if (this.creating && !this.isCreating(ref)) this.creating = null; // (another note is opened: the one that was being made is kept as it is)
    this.open = { sceneId: ref.sceneId, label: ref.label };
    if (focus) {
      rightTabs.openTab("notes");
      this.focusRequest++;
    }
  }
  close() {
    this.open = null;
    this.creating = null;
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

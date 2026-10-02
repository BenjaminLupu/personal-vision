// Stands in for the real text cursor until Paper is backed by ProseMirror
// (see PLAN-DEV.md, phase 3): clicking a paragraph marks it as "cursor here",
// which Cp/Sc (Mise en forme tab) read to know which line to transform.

class EditorCursor {
  sceneId = $state<string | null>(null);
  paragraphIndex = $state<number | null>(null);

  set(sceneId: string, paragraphIndex: number) {
    this.sceneId = sceneId;
    this.paragraphIndex = paragraphIndex;
  }
  get isSet() {
    return this.sceneId !== null && this.paragraphIndex !== null;
  }
}

export const editorCursor = new EditorCursor();

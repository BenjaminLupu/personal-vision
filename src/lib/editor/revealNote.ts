// Takes the page to the call of a note: mounts its chapter and scrolls the call to the middle of the screen — like a
// search does for an occurrence (see exchange/reveal.ts).
import { tick } from "svelte";
import { doc } from "$lib/stores/document.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import type { NoteRef } from "$lib/stores/notesPane.svelte";

let seq = 0;

export async function revealNote(ref: NoteRef) {
  const chapter = doc.chapterOf(ref.sceneId);
  if (!chapter) return;
  const mine = ++seq;
  doc.navigating = true; // nothing else may move the scroll position meanwhile
  try {
    doc.mountAround(chapter.id);
    await tick();
    await new Promise((r) => requestAnimationFrame(r)); // the editors have laid out
    if (mine !== seq) return;
    activeEditor.callElement(ref.sceneId, ref.label)?.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise((r) => setTimeout(r, 100));
  } finally {
    if (mine === seq) doc.navigating = false;
  }
}

// Takes the page to an occurrence of the search: mounts its chapter, unfolds its
// scene, and scrolls the highlighted word to the middle of the screen — without
// touching the focus, so the search field keeps it.
import { tick } from "svelte";
import { doc } from "$lib/stores/document.svelte";
import { notesPane } from "$lib/stores/notesPane.svelte";
import { revealNote } from "$lib/editor/revealNote";
import type { Hit } from "./engine";

let seq = 0;

export async function reveal(hit: Hit | null) {
  if (!hit) return;
  const scene = doc.findScene(hit.sceneId);
  if (!scene) return;
  if (hit.note) {
    // an occurrence in a footnote: the pane shows the note (the search field keeps the focus), and the page goes to its call
    notesPane.show({ sceneId: hit.sceneId, label: hit.note }, false);
    await revealNote({ sceneId: hit.sceneId, label: hit.note });
    await tick();
    document.querySelector(".note-pane .search-hit.current")?.scrollIntoView({ block: "nearest", behavior: "instant" });
    return;
  }
  const mine = ++seq;
  doc.navigating = true; // nothing else may move the scroll position meanwhile
  try {
    doc.mountAround(hit.chapterId);
    await tick();
    await new Promise((r) => requestAnimationFrame(r)); // the editors have laid out
    if (mine !== seq) return;
    document.querySelector(".search-hit.current")?.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise((r) => setTimeout(r, 100));
  } finally {
    if (mine === seq) doc.navigating = false;
  }
}

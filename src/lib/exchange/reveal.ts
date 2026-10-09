// Takes the page to a proposed modification: mounts its chapter, unfolds its scene, and scrolls the
// passage to the middle of the screen — like the search does for an occurrence.
import { tick } from "svelte";
import { doc } from "$lib/stores/document.svelte";
import { exchange } from "$lib/stores/exchange.svelte";
import { notesPane } from "$lib/stores/notesPane.svelte";
import { revealNote } from "$lib/editor/revealNote";

let seq = 0;

/** Goes to a modification unless it is already in sight in the page (then nothing moves). */
export async function revealChangeIfHidden(key: string | null) {
  if (!key) return;
  await tick(); // the panels have been laid out
  const el = document.querySelector(`[data-chg="${CSS.escape(key)}"]`);
  const page = document.querySelector(".editor")?.getBoundingClientRect();
  if (el && page) {
    const r = el.getBoundingClientRect();
    if (r.top >= page.top && r.bottom <= page.bottom) return;
  }
  await revealChange(key);
}

export async function revealChange(key: string | null) {
  const item = exchange.placed.find((c) => c.key === key);
  if (!item?.place || !item.chapterId) return;
  const scene = doc.findScene(item.place.sceneId);
  if (!scene) return;
  if (item.place.note) {
    // a modification in a footnote: the note opens in the pane (the page goes to its call), where the modification shows
    notesPane.show({ sceneId: item.place.sceneId, label: item.place.note }, false);
    await revealNote({ sceneId: item.place.sceneId, label: item.place.note });
    await tick();
    await new Promise((r) => requestAnimationFrame(r));
    document.querySelector(`[data-chg="${CSS.escape(item.key)}"]`)?.scrollIntoView({ block: "nearest", behavior: "instant" });
    return;
  }
  const mine = ++seq;
  doc.navigating = true; // nothing else may move the scroll position meanwhile
  try {
    doc.mountAround(item.chapterId);
    await tick();
    await new Promise((r) => requestAnimationFrame(r)); // the editors have laid out
    if (mine !== seq) return;
    document.querySelector(`[data-chg="${CSS.escape(item.key)}"]`)?.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise((r) => setTimeout(r, 100));
  } finally {
    if (mine === seq) doc.navigating = false;
  }
}

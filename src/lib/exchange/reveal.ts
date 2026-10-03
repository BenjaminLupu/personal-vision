// Takes the page to a proposed modification: mounts its chapter, unfolds its scene, and scrolls the
// passage to the middle of the screen — like the search does for an occurrence.
import { tick } from "svelte";
import { doc } from "$lib/stores/document.svelte";
import { exchange } from "$lib/stores/exchange.svelte";

let seq = 0;

export async function revealChange(key: string | null) {
  const item = exchange.placed.find((c) => c.key === key);
  if (!item?.place || !item.chapterId) return;
  const scene = doc.findScene(item.place.sceneId);
  if (!scene) return;
  const mine = ++seq;
  doc.navigating = true; // nothing else may move the scroll position meanwhile
  try {
    if (scene.collapsed) scene.collapsed = false;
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

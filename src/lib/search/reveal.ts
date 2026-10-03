// Takes the page to an occurrence of the search: mounts its chapter, unfolds its
// scene, and scrolls the highlighted word to the middle of the screen — without
// touching the focus, so the search field keeps it.
import { tick } from "svelte";
import { doc } from "$lib/stores/document.svelte";
import type { Hit } from "./engine";

let seq = 0;

export async function reveal(hit: Hit | null) {
  if (!hit) return;
  const scene = doc.findScene(hit.sceneId);
  if (!scene) return;
  const mine = ++seq;
  doc.navigating = true; // nothing else may move the scroll position meanwhile
  try {
    if (scene.collapsed) scene.collapsed = false;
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

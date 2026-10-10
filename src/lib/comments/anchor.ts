// Making the anchor of a comment from what was selected: the passage, and the least words around it that tell it from every other
// passage of the scene (or of the note). The same search that finds it later (`locateAnchor`) is the one that checks it here.
import { blockText } from "$lib/search/engine";
import { locateAnchor, sceneLabelOf, type Anchor, type ChapterLike } from "$lib/exchange/locate";

/** How many characters of context are tried around a passage, from the least to the most (the whole paragraph, at the end). */
const CONTEXTS = [8, 16, 32, 64, 128, Infinity];

/** What was selected: in the paragraph `block` of a scene (or of one of its notes), from `start` to `end` (a point when they are equal). */
export type Target = { sceneId: string; block: number; start: number; end: number; note?: string };

/** The anchor of the passage, or null when the scene is not in the chapters. */
export function makeAnchor(chapters: ChapterLike[], target: Target): Anchor | null {
  const named = sceneLabelOf(chapters, target.sceneId);
  const scene = chapters.flatMap((c) => c.scenes).find((s) => s.id === target.sceneId);
  if (!named || !scene) return null;
  const markdown = target.note !== undefined ? scene.notes?.find((n) => n.label === target.note)?.paragraphs[target.block] : scene.paragraphs[target.block];
  if (markdown === undefined) return null;
  const plain = blockText(markdown);
  const text = plain.slice(target.start, target.end);
  const base: Anchor = { file: named.file, scene: named.label, aroundBefore: "", text, aroundAfter: "", paragraph: target.block, ...(target.note !== undefined ? { note: target.note } : {}) };
  for (const L of CONTEXTS) {
    const anchor: Anchor = { ...base, aroundBefore: plain.slice(Math.max(0, target.start - L), target.start), aroundAfter: plain.slice(target.end, Math.min(plain.length, target.end + L)) };
    const found = locateAnchor(chapters, anchor);
    if (found.ok && found.place.block === target.block && found.place.start === target.start && found.place.end === target.end && found.place.note === target.note) return anchor;
  }
  // the same words in several places, even with the whole paragraph: the paragraph's place tells them apart; the whole paragraph is kept
  return { ...base, aroundBefore: plain.slice(0, target.start), aroundAfter: plain.slice(target.end) };
}

/** The anchor of a comment on a title: of a scene, of its chapter, or of the project. */
export function makeTitleAnchor(chapters: ChapterLike[], sceneId: string, kind: "scene" | "chapter" | "project"): Anchor | null {
  const named = sceneLabelOf(chapters, sceneId);
  if (!named) return null;
  return { file: kind === "project" ? "" : named.file, scene: kind === "chapter" || kind === "project" ? "" : named.label, aroundBefore: "", text: "", aroundAfter: "", title: kind };
}

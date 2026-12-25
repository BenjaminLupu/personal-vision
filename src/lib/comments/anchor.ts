// Making the anchor of a comment from what was selected: the passage, and the least words around it that tell it from every other
// passage of the scene (or of the note). The same search that finds it later (`locateAnchor`) is the one that checks it here.
import { blockText } from "$lib/search/engine";
import { locateAnchor, sceneLabelOf, PARAGRAPH_BREAK, type Anchor, type ChapterLike } from "$lib/exchange/locate";

/** How many characters of context are tried around a passage, from the least to the most (the whole paragraph, at the end). */
const CONTEXTS = [8, 16, 32, 64, 128, Infinity];

/** A passage in the paragraphs of a scene (or of one of its notes): from `start` in the paragraph `block` to `end` in the paragraph
 * `endBlock` (the same one when not given). */
export type Span = { block: number; start: number; end: number; endBlock?: number };

/** What was selected, and where (a point when it starts where it ends, in one paragraph). */
export type Target = Span & { sceneId: string; note?: string };

/**
 * A passage without what it only touches at its ends: a paragraph of which it holds no word (the selection went one step too far), and
 * the spaces. `texts`: the text of the paragraphs, at their rank. Null when nothing but spaces is left.
 */
export function trimSpan(texts: string[], span: Span): Span | null {
  let { block, start, end } = span;
  let last = span.endBlock ?? block;
  while (block < last && !(texts[block] ?? "").slice(start).trim()) {
    block++;
    start = 0;
  }
  while (last > block && !(texts[last] ?? "").slice(0, end).trim()) {
    last--;
    end = (texts[last] ?? "").length;
  }
  const head = (texts[block] ?? "").slice(start, block === last ? end : undefined);
  if (block === last && !head.trim()) return null;
  start += head.length - head.trimStart().length;
  const tail = (texts[last] ?? "").slice(block === last ? start : 0, end);
  end -= tail.length - tail.trimEnd().length;
  return { block, start, end, ...(last > block ? { endBlock: last } : {}) };
}

/** The anchor of the passage, or null when the scene is not in the chapters. */
export function makeAnchor(chapters: ChapterLike[], target: Target): Anchor | null {
  const named = sceneLabelOf(chapters, target.sceneId);
  const scene = chapters.flatMap((c) => c.scenes).find((s) => s.id === target.sceneId);
  if (!named || !scene) return null;
  const paragraphs = target.note !== undefined ? scene.notes?.find((n) => n.label === target.note)?.paragraphs : scene.paragraphs;
  const last = target.endBlock ?? target.block;
  if (last < target.block || paragraphs?.[target.block] === undefined || paragraphs[last] === undefined) return null;
  // the paragraphs of the passage, one after the other: `end` is counted in them all (in one paragraph, it is `target.end`)
  const texts = paragraphs.slice(target.block, last + 1).map((paragraph) => blockText(paragraph));
  const plain = texts.join(PARAGRAPH_BREAK);
  const end = plain.length - texts[texts.length - 1].length + target.end;
  const text = plain.slice(target.start, end);
  const base: Anchor = { file: named.file, scene: named.label, aroundBefore: "", text, aroundAfter: "", paragraph: target.block, ...(last > target.block ? { span: texts.length } : {}), ...(target.note !== undefined ? { note: target.note } : {}) };
  for (const L of CONTEXTS) {
    const anchor: Anchor = { ...base, aroundBefore: plain.slice(Math.max(0, target.start - L), target.start), aroundAfter: plain.slice(end, Math.min(plain.length, end + L)) };
    const found = locateAnchor(chapters, anchor);
    if (found.ok && found.place.block === target.block && (found.place.endBlock ?? found.place.block) === last && found.place.start === target.start && found.place.end === target.end && found.place.note === target.note) return anchor;
  }
  // the same words in several places, even with the whole paragraph: the paragraph's place tells them apart; the whole paragraph is kept
  return { ...base, aroundBefore: plain.slice(0, target.start), aroundAfter: plain.slice(end) };
}

export type TitleKind = "scene" | "chapter" | "project";

/** The title of a scene, of its chapter or of the project (`sceneId` is a scene of the chapter; the first one, for the project). */
export function titleOf(chapters: ChapterLike[], sceneId: string, kind: TitleKind, projectTitle: string): string {
  if (kind === "project") return projectTitle;
  const chapter = chapters.find((c) => c.scenes.some((s) => s.id === sceneId));
  if (kind === "chapter") return chapter?.name ?? "";
  return chapter?.scenes.find((s) => s.id === sceneId)?.title ?? "";
}

/**
 * The anchor of a comment on a title: of a scene, of its chapter, or of the project. `words`: the part of the title that it is about
 * (the title as it is now, and where the words are in it); without it, or when it is the whole title, the comment is about the title.
 */
export function makeTitleAnchor(chapters: ChapterLike[], sceneId: string, kind: TitleKind, words?: { title: string; start: number; end: number }): Anchor | null {
  const named = sceneLabelOf(chapters, sceneId);
  if (!named) return null;
  const base: Anchor = { file: kind === "project" ? "" : named.file, scene: kind === "chapter" || kind === "project" ? "" : named.label, aroundBefore: "", text: "", aroundAfter: "", title: kind };
  if (!words || words.start >= words.end || (words.start === 0 && words.end >= words.title.length)) return base;
  const text = words.title.slice(words.start, words.end);
  if (!text.trim()) return base;
  const after = words.title.slice(words.end);
  for (const L of CONTEXTS) {
    const before = words.title.slice(Math.max(0, words.start - L), words.start);
    const around = after.slice(0, L);
    const needle = before + text + around;
    const first = words.title.indexOf(needle);
    if (first >= 0 && words.title.indexOf(needle, first + 1) < 0) return { ...base, aroundBefore: before, text, aroundAfter: around };
  }
  return { ...base, aroundBefore: words.title.slice(0, words.start), text, aroundAfter: after };
}

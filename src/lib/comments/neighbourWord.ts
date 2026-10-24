// A comment is never a point: where the cursor is in a paragraph without a word (an empty paragraph, "…", a title that is only a dash),
// the comment goes up to the last word that precedes it in the reading order: the paragraphs before, then the title of the scene, the
// title of its chapter, the text and titles of the scenes before, up to the title of the project. Only when nothing precedes (the very
// start of the novel) does it go on to the first word after.
import { isAsterism } from "$lib/project/scenes";
import { blockText } from "$lib/search/engine";
import type { ChapterLike } from "$lib/exchange/locate";
import { firstWord, lastWord, type Span } from "./wordAt";
import type { TitleKind } from "./anchor";

/** Where the cursor is: a paragraph of a scene, or a title (`sceneId`: the scene, the first one of the chapter, or the first of the novel). */
export type Origin = { sceneId: string; block: number } | { title: TitleKind; sceneId: string };

/** A word, in a paragraph of a scene (offsets in its plain text) or in a title. */
export type WordPlace = (({ sceneId: string; block: number } & Span) | ({ title: TitleKind; sceneId: string; text: string } & Span)) & { word: string };

type Unit = { origin: Origin; text: string };
type Chapter = ChapterLike & { raw?: boolean };

/** Every place that holds text, in the order it is read. */
function units(chapters: Chapter[], projectTitle: string, chapterTitles: boolean): Unit[] {
  const out: Unit[] = [];
  const first = chapters.find((c) => !c.unloaded && c.scenes.length)?.scenes[0];
  if (first && projectTitle) out.push({ origin: { title: "project", sceneId: first.id }, text: projectTitle });
  for (const c of chapters) {
    if (c.unloaded) continue;
    c.scenes.forEach((s, i) => {
      if (i === 0 && chapterTitles && !c.raw && c.name) out.push({ origin: { title: "chapter", sceneId: s.id }, text: c.name });
      if (isAsterism(s)) return;
      if (s.kind !== "raw" && s.kind !== "epigraph" && s.kind !== "body") out.push({ origin: { title: "scene", sceneId: s.id }, text: s.title });
      s.paragraphs.forEach((p, block) => out.push({ origin: { sceneId: s.id, block }, text: blockText(p) }));
    });
  }
  return out;
}

const same = (a: Origin, b: Origin) =>
  "title" in a || "title" in b ? "title" in a && "title" in b && a.title === b.title && a.sceneId === b.sceneId : a.sceneId === b.sceneId && a.block === b.block;

function place(unit: Unit, span: Span): WordPlace {
  const word = unit.text.slice(span.start, span.end);
  return "title" in unit.origin
    ? { title: unit.origin.title, sceneId: unit.origin.sceneId, text: unit.text, ...span, word }
    : { sceneId: unit.origin.sceneId, block: unit.origin.block, ...span, word };
}

/** The last word before `from`, or else the first word after it; null when the novel has no other word. */
export function neighbourWord(chapters: Chapter[], from: Origin, options: { projectTitle: string; chapterTitles: boolean }): WordPlace | null {
  const all = units(chapters, options.projectTitle, options.chapterTitles);
  const at = all.findIndex((u) => same(u.origin, from));
  if (at < 0) return null;
  for (let i = at - 1; i >= 0; i--) {
    const span = lastWord(all[i].text);
    if (span) return place(all[i], span);
  }
  for (let i = at + 1; i < all.length; i++) {
    const span = firstWord(all[i].text);
    if (span) return place(all[i], span);
  }
  return null;
}

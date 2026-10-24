// The items of a chapter between its title and its end: scenes, asterisms
// (GUIDE.md, B6) — a "*" that marks an ellipsis between two scenes — raw texts (B27) and epigraphs (B57).
// An asterism has no text of its own and no number; a raw text has text, but no title and no
// number: text that is not in a chapter or a scene yet; an epigraph has text and no title and no number too: a short
// quotation at the head of a chapter or of the book. They are told from a scene by their `kind`.
import { plainText } from "./inline";

/** The line that stands for an asterism in a chapter file (Markdown: a thematic break). */
export const ASTERISM_LINE = "* * *";

/** The line that stands for the start of a raw text in a chapter file (an HTML comment: other tools do not show it). */
export const RAW_LINE = "<!-- raw -->";

/** The line under the title of a chapter file that makes it an unnumbered chapter (B58): a chapter that has no number (a prologue, an interlude, an epilogue). */
export const UNNUMBERED_LINE = "<!-- unnumbered -->";

/** The line under the title of a file that makes it a part (B62): a separator between chapters, with a number and a title that is optional, and no text. */
export const PART_LINE = "<!-- part -->";

/** The line under the title of a chapter file that makes it a text without scenes (B61): an unnumbered chapter whose text is written directly under its title
 * (a foreword, a preface, acknowledgements). */
export const SCENELESS_LINE = "<!-- sceneless -->";

/** The line that stands for the start of an epigraph in a chapter file (an HTML comment, like the raw text's). */
export const EPIGRAPH_LINE = "<!-- epigraph -->";

export const isAsterism = (item: { kind?: string }) => item.kind === "asterism";
export const isRaw = (item: { kind?: string }) => item.kind === "raw";
export const isEpigraph = (item: { kind?: string }) => item.kind === "epigraph";
/** The text of a text without scenes (B61): its one and only block of text, with no title and no number. */
export const isBody = (item: { kind?: string }) => item.kind === "body";
/** A raw text, an epigraph or the body of a text without scenes: text without a title and without a number. */
export const isUntitled = (item: { kind?: string }) => isRaw(item) || isEpigraph(item) || isBody(item);
/** A real scene: it has a title and a number. */
export const isScene = (item: { kind?: string }) => !item.kind;

/** The first words of a raw text, to tell it in the navigation (it has no title). */
export function excerpt(paragraphs: string[], max = 48): string {
  const first = paragraphs.map((p) => plainText(p).replace(/\s+/g, " ").trim()).find((p) => p !== "") ?? "";
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max / 2)).trimEnd() + "…";
}

/** The scene the arrow keys lead to from the edge of a scene, `step` 1 for the next one and -1 for the previous one:
 * asterisms are skipped, and so are chapters that are only online. */
export function neighbourScene(
  chapters: { unloaded: boolean; scenes: { id: string; kind?: string }[] }[],
  sceneId: string,
  step: 1 | -1
): { chapterIndex: number; sceneId: string } | null {
  const all = chapters.flatMap((c, chapterIndex) => (c.unloaded ? [] : c.scenes.map((s) => ({ s, chapterIndex }))));
  const at = all.findIndex((x) => x.s.id === sceneId);
  if (at < 0) return null;
  for (let i = at + step; i >= 0 && i < all.length; i += step) {
    const { s, chapterIndex } = all[i];
    if (!isAsterism(s)) return { chapterIndex, sceneId: s.id };
  }
  return null;
}

/** How many scenes (not asterisms, not raw texts) there are: the scene counter runs over these. */
export const countScenes = (items: { kind?: string }[]) => items.filter(isScene).length;

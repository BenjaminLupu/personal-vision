// The items of a chapter between its title and its end: scenes, asterisms
// (GUIDE.md, B6) — a "*" that marks an ellipsis between two scenes — and raw texts (B27).
// An asterism has no text of its own and no number; a raw text has text, but no title and no
// number: text that is not in a chapter or a scene yet. They are told from a scene by their `kind`.
import { plainText } from "./inline";

/** The line that stands for an asterism in a chapter file (Markdown: a thematic break). */
export const ASTERISM_LINE = "* * *";

/** The line that stands for the start of a raw text in a chapter file (an HTML comment: other tools do not show it). */
export const RAW_LINE = "<!-- raw -->";

export const isAsterism = (item: { kind?: string }) => item.kind === "asterism";
export const isRaw = (item: { kind?: string }) => item.kind === "raw";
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

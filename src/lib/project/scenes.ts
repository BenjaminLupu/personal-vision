// The items of a chapter between its title and its end: scenes, and asterisms
// (GUIDE.md, B6) — a "*" that marks an ellipsis between two scenes. An asterism has no
// text of its own and no number: it is told from a scene by its `kind`.

/** The line that stands for an asterism in a chapter file (Markdown: a thematic break). */
export const ASTERISM_LINE = "* * *";

export const isAsterism = (item: { kind?: string }) => item.kind === "asterism";

/** The scene the arrow keys lead to from the edge of a scene, `step` 1 for the next one and -1 for the previous one:
 * asterisms are skipped, so are folded scenes (their text is not on the page) and chapters that are only online. */
export function neighbourScene(
  chapters: { unloaded: boolean; scenes: { id: string; kind?: string; collapsed?: boolean }[] }[],
  sceneId: string,
  step: 1 | -1
): { chapterIndex: number; sceneId: string } | null {
  const all = chapters.flatMap((c, chapterIndex) => (c.unloaded ? [] : c.scenes.map((s) => ({ s, chapterIndex }))));
  const at = all.findIndex((x) => x.s.id === sceneId);
  if (at < 0) return null;
  for (let i = at + step; i >= 0 && i < all.length; i += step) {
    const { s, chapterIndex } = all[i];
    if (!isAsterism(s) && !s.collapsed) return { chapterIndex, sceneId: s.id };
  }
  return null;
}

/** How many scenes (not asterisms) there are: the scene counter runs over these. */
export const countScenes = (items: { kind?: string }[]) => items.filter((i) => !isAsterism(i)).length;

// The items of a chapter between its title and its end: scenes, and asterisms
// (GUIDE.md, B6) — a "*" that marks an ellipsis between two scenes. An asterism has no
// text of its own and no number: it is told from a scene by its `kind`.

/** The line that stands for an asterism in a chapter file (Markdown: a thematic break). */
export const ASTERISM_LINE = "* * *";

export const isAsterism = (item: { kind?: string }) => item.kind === "asterism";

/** How many scenes (not asterisms) there are: the scene counter runs over these. */
export const countScenes = (items: { kind?: string }[]) => items.filter((i) => !isAsterism(i)).length;

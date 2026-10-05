// The projects opened recently (BACKLOG.md, B5): a short list of folders, the latest first. These are pure functions on the
// list of paths; the store that remembers it on this device is in stores/recent.svelte.ts.

/** How many projects are kept. */
export const MAX_RECENT = 5;

// Two spellings of the same folder are one project: slashes and a trailing separator do not matter, and neither does
// the case of a Windows path (a drive letter, or backslashes).
function same(a: string, b: string): boolean {
  const norm = (p: string) => {
    const clean = p.replace(/[\\/]+$/, "");
    return /^[a-z]:|\\/i.test(clean) ? clean.replace(/\//g, "\\").toLowerCase() : clean;
  };
  return norm(a) === norm(b);
}

/** The list with `path` first (and only once), and no more than `max` entries. */
export function pushRecent(list: string[], path: string, max = MAX_RECENT): string[] {
  return [path, ...list.filter((p) => !same(p, path))].slice(0, max);
}

export const removeRecent = (list: string[], path: string): string[] => list.filter((p) => !same(p, path));

export const hasRecent = (list: string[], path: string): boolean => list.some((p) => same(p, path));

/** "C:\Users\me\Documents\roman" → the name of the folder, and where it is. */
export function splitPath(path: string): { name: string; where: string } {
  const clean = path.replace(/[\\/]+$/, "");
  const cut = Math.max(clean.lastIndexOf("\\"), clean.lastIndexOf("/"));
  if (cut < 0) return { name: clean, where: "" };
  return { name: clean.slice(cut + 1) || clean, where: clean.slice(0, cut) || clean.slice(0, cut + 1) };
}

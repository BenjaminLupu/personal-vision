// The comments in the order they are read: by scene, then by place in the scene (a comment on a title comes before the text, and the
// text of a scene before its notes), then by date. A comment whose passage is not found is an orphan: it comes after the others.
import type { Located } from "$lib/exchange/locate";
import type { Comment } from "./model";

export type Filter = "open" | "closed" | "all";

/** The comments that the filter lets through. */
export function filtered(comments: Comment[], filter: Filter): Comment[] {
  return filter === "all" ? comments : comments.filter((c) => (filter === "closed" ? !!c.done : !c.done));
}

/** `rank`: the place of a scene in the novel (a number that grows with reading order). */
export function readingOrder(comments: Comment[], located: Map<string, Located>, rank: (sceneId: string) => number): { placed: Comment[]; orphans: Comment[] } {
  const keyOf = (c: Comment): number[] => {
    const found = located.get(c.id);
    if (!found?.ok) return [];
    const p = found.place;
    const area = p.title ? 0 : p.note !== undefined ? 2 : 1;
    return [rank(p.sceneId), area, p.block, p.start];
  };
  const placed = comments.filter((c) => located.get(c.id)?.ok);
  const orphans = comments.filter((c) => !located.get(c.id)?.ok);
  const compare = (a: Comment, b: Comment) => {
    const ka = keyOf(a);
    const kb = keyOf(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
    return a.at.localeCompare(b.at);
  };
  placed.sort(compare);
  orphans.sort((a, b) => a.at.localeCompare(b.at));
  return { placed, orphans };
}

/** The comment before or after `current` in `list`, wrapping round; null for an empty list. */
export function neighbour(list: Comment[], current: string | null, way: 1 | -1): Comment | null {
  if (!list.length) return null;
  const i = list.findIndex((c) => c.id === current);
  if (i < 0) return list[way === 1 ? 0 : list.length - 1];
  return list[(i + way + list.length) % list.length];
}

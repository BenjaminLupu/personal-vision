// The marker "where I am" (BACKLOG.md, B45): a point in the left margin of the page, put with a double click, to which the project
// opens the next time (a point of the text, or the title of a scene, of a chapter or of a part). It lives in `resources/bookmark.yaml`, not in the chapters, and finds its place by the words around it, like
// a comment does. One marker at a time.
import { parse, stringify } from "yaml";
import type { Anchor } from "$lib/exchange/locate";

export type Bookmark = { anchor: Anchor; at: string };

const str = (v: unknown): string => (typeof v === "string" ? v : v instanceof Date ? v.toISOString() : "");

/** The marker of a file; null when there is none, or when the file cannot be understood (a marker that is lost is put again). */
export function parseBookmark(text: string | null | undefined): Bookmark | null {
  if (!text || !text.trim()) return null;
  let data: unknown;
  try {
    data = parse(text);
  } catch {
    return null;
  }
  const o = data && typeof data === "object" ? (data as Record<string, unknown>).bookmark : null;
  if (!o || typeof o !== "object") return null;
  const b = o as Record<string, unknown>;
  const file = str(b.file);
  const scene = str(b.scene);
  // on a title (the title of a scene, of a chapter or of a part): `title` says which; the title of a chapter names no scene
  const title = str(b.title) === "scene" || str(b.title) === "chapter" ? (str(b.title) as "scene" | "chapter") : undefined;
  if (!file || (!scene && title !== "chapter")) return null;
  const anchor: Anchor = { file, scene, aroundBefore: str(b.around_before), text: "", aroundAfter: str(b.around_after), ...(title ? { title } : {}) };
  if (typeof b.paragraph === "number" && Number.isInteger(b.paragraph) && b.paragraph >= 0) anchor.paragraph = b.paragraph;
  return { anchor, at: str(b.at) };
}

export function serializeBookmark(b: Bookmark | null): string {
  if (!b) return stringify({ version: 1 });
  return stringify({
    version: 1,
    bookmark: {
      at: b.at,
      file: b.anchor.file,
      scene: b.anchor.scene,
      ...(b.anchor.title ? { title: b.anchor.title } : {}),
      around_before: b.anchor.aroundBefore,
      around_after: b.anchor.aroundAfter,
      ...(b.anchor.paragraph !== undefined ? { paragraph: b.anchor.paragraph } : {})
    }
  });
}

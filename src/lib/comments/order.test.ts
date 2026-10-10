import { describe, expect, it } from "vitest";
import { filtered, neighbour, readingOrder } from "./order";
import type { Comment } from "./model";
import type { Located } from "$lib/exchange/locate";

const anchor = { file: "01-a.md", scene: "-1- A", aroundBefore: "", text: "x", aroundAfter: "" };
const comment = (id: string, at: string, done = false): Comment => ({ id, by: "A", at, body: id, anchor, replies: [], ...(done ? { done: true } : {}) });
const ok = (sceneId: string, block: number, start: number, extra: object = {}): Located => ({ ok: true, place: { sceneId, block, start, end: start, ...extra } });

describe("the comments in reading order", () => {
  const list = [comment("late", "2026-10-03T10:00:00Z"), comment("note", "2026-10-01T10:00:00Z"), comment("title", "2026-10-02T10:00:00Z"), comment("first", "2026-10-04T10:00:00Z"), comment("lost", "2026-10-05T10:00:00Z"), comment("same", "2026-10-06T10:00:00Z")];
  const located = new Map<string, Located>([
    ["late", ok("s2", 0, 5)],
    ["note", ok("s1", 0, 0, { note: "n1" })],
    ["title", ok("s1", -1, 0, { title: "scene" })],
    ["first", ok("s1", 2, 3)],
    ["same", ok("s1", 2, 3)],
    ["lost", { ok: false, reason: "gone" }]
  ]);
  const rank = (id: string) => (id === "s1" ? 1 : 2);

  it("goes by scene, then title, text and notes, and puts the ones that are lost apart", () => {
    const { placed, orphans } = readingOrder(list, located, rank);
    expect(placed.map((c) => c.id)).toEqual(["title", "first", "same", "note", "late"]);
    expect(orphans.map((c) => c.id)).toEqual(["lost"]);
  });

  it("filters the open ones, the closed ones, or all", () => {
    const mixed = [comment("a", "1"), comment("b", "2", true), comment("c", "3")];
    expect(filtered(mixed, "open").map((c) => c.id)).toEqual(["a", "c"]);
    expect(filtered(mixed, "closed").map((c) => c.id)).toEqual(["b"]);
    expect(filtered(mixed, "all")).toHaveLength(3);
  });

  it("goes to the next and the previous, round the ends", () => {
    const l = [comment("a", "1"), comment("b", "2"), comment("c", "3")];
    expect(neighbour(l, "a", 1)?.id).toBe("b");
    expect(neighbour(l, "c", 1)?.id).toBe("a");
    expect(neighbour(l, "a", -1)?.id).toBe("c");
    expect(neighbour(l, null, 1)?.id).toBe("a");
    expect(neighbour(l, "zzz", -1)?.id).toBe("c");
    expect(neighbour([], "a", 1)).toBeNull();
  });
});

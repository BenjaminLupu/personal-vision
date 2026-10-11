import { describe, expect, it } from "vitest";
import { applyChange, locate, sceneLabelOf, type ChapterLike } from "$lib/exchange/locate";
import { blockText } from "$lib/search/engine";
import { changesFor, type DraftChange } from "./changes";

function scene(paragraphs: string[]): { chapters: ChapterLike[]; ctx: Parameters<typeof changesFor>[2] } {
  const chapters: ChapterLike[] = [{ id: "c1", filename: "01-depart.md", name: "Départ", unloaded: false, scenes: [{ id: "s1", title: "Le port", paragraphs }] }];
  const named = sceneLabelOf(chapters, "s1")!;
  return { chapters, ctx: { chapters, sceneId: "s1", file: named.file, scene: named.label } };
}

/** What the scene says once every change is accepted, one after the other (each found again in the text as it is then). */
function acceptAll(paragraphs: string[], changes: DraftChange[]): string[] {
  let current = paragraphs;
  for (const draft of changes) {
    const change = { id: "x", ...draft };
    const chapters: ChapterLike[] = [{ id: "c1", filename: "01-depart.md", name: "Départ", unloaded: false, scenes: [{ id: "s1", title: "Le port", paragraphs: current }] }];
    const found = locate(chapters, change);
    expect(found.ok, found.ok ? "" : found.reason).toBe(true);
    if (!found.ok) continue;
    current = applyChange(current, found.place, change);
  }
  return current;
}

const BASE = ["Le vent tourna avant midi.", "Il dit non sans regarder, et il serra la barre.", "La nuit tomba sur le port."];

describe("the proposals that a typed change makes", () => {
  it("makes one change of a word that was replaced, with the words around it", () => {
    const proposed = [BASE[0], "Il dit oui sans regarder, et il serra la barre.", BASE[2]];
    const { ctx } = scene(BASE);
    const { changes, unplaced } = changesFor(BASE, proposed, ctx);
    expect(unplaced).toBe(0);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ file: "01-depart.md", before: "non", after: "oui" });
    expect(changes[0].paragraphs).toBeUndefined();
    expect(acceptAll(BASE, changes)).toEqual(proposed);
  });

  it("makes a change of an addition, and of a deletion", () => {
    const proposed = [BASE[0], "Il dit non sans regarder.", "La nuit tomba sur le port, lourde et noire."];
    const { ctx } = scene(BASE);
    const { changes } = changesFor(BASE, proposed, ctx);
    expect(changes).toHaveLength(2);
    expect(changes.map((c) => [c.before, c.after])).toEqual([
      [", et il serra la barre", ""],
      ["", ", lourde et noire"]
    ]);
    expect(acceptAll(BASE, changes)).toEqual(proposed);
  });

  it("tells apart the same words that are in two places", () => {
    const base = ["Il dit non. Elle dit non. Ils dirent non."];
    const proposed = ["Il dit non. Elle dit oui. Ils dirent non."];
    const { ctx } = scene(base);
    const { changes, unplaced } = changesFor(base, proposed, ctx);
    expect(unplaced).toBe(0);
    expect(changes).toHaveLength(1);
    expect(acceptAll(base, changes)).toEqual(proposed);
  });

  it("keeps the emphasis of what was put in", () => {
    const { ctx } = scene(BASE);
    const { changes } = changesFor(BASE, [BASE[0], "Il dit non sans regarder, et il serra la barre *fort*.", BASE[2]], ctx);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ before: "", after: " *fort*" });
  });

  it("puts in and takes out whole paragraphs", () => {
    const { ctx } = scene(BASE);
    const added = changesFor(BASE, [BASE[0], "Un cri retentit.", BASE[1], BASE[2]], ctx);
    expect(added.changes).toHaveLength(1);
    expect(added.changes[0]).toMatchObject({ paragraphs: true, before: "", after: "Un cri retentit." });
    expect(acceptAll(BASE, added.changes)).toEqual([BASE[0], "Un cri retentit.", BASE[1], BASE[2]]);

    const gone = changesFor(BASE, [BASE[0], BASE[2]], ctx);
    expect(gone.changes).toHaveLength(1);
    expect(gone.changes[0]).toMatchObject({ paragraphs: true, before: BASE[1], after: "" });
    expect(acceptAll(BASE, gone.changes)).toEqual([BASE[0], BASE[2]]);
  });

  it("makes the changes in several paragraphs at once", () => {
    const proposed = ["Le vent tourna après midi.", BASE[1], "La nuit tomba sur la ville.", "Fin."];
    const { ctx } = scene(BASE);
    const { changes, unplaced } = changesFor(BASE, proposed, ctx);
    expect(unplaced).toBe(0);
    expect(acceptAll(BASE, changes).map((p) => blockText(p))).toEqual(proposed.map((p) => blockText(p)));
  });

  it("makes nothing when nothing changed", () => {
    const { ctx } = scene(BASE);
    expect(changesFor(BASE, [...BASE], ctx).changes).toEqual([]);
  });
});

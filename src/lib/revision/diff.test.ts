import { describe, expect, it } from "vitest";
import { SceneMap, diffBlocks, hasChanges, wordDiff } from "./diff";

describe("the words that changed in a paragraph", () => {
  it("gives what was kept, what was taken out and what was put in", () => {
    expect(wordDiff("Il dit non.", "Il dit oui.")).toEqual([
      { kind: "keep", text: "Il dit " },
      { kind: "del", text: "non" },
      { kind: "ins", text: "oui" },
      { kind: "keep", text: "." }
    ]);
    expect(wordDiff("Il dit.", "Il dit tout bas.")).toEqual([
      { kind: "keep", text: "Il dit" },
      { kind: "ins", text: " tout bas" },
      { kind: "keep", text: "." }
    ]);
    expect(wordDiff("Il dit tout bas.", "Il dit.")).toEqual([
      { kind: "keep", text: "Il dit" },
      { kind: "del", text: " tout bas" },
      { kind: "keep", text: "." }
    ]);
  });

  it("makes one change of two with only spaces between them", () => {
    expect(wordDiff("a c", "x z")).toEqual([
      { kind: "del", text: "a c" },
      { kind: "ins", text: "x z" }
    ]);
    // but not of two that have a word between them
    expect(wordDiff("a b c", "x b z").map((s) => s.kind)).toEqual(["del", "ins", "keep", "del", "ins"]);
  });

  it("keeps an apostrophe in its word", () => {
    expect(wordDiff("Il l’a vu.", "Il l’a revu.")).toEqual([
      { kind: "keep", text: "Il l’a " },
      { kind: "del", text: "vu" },
      { kind: "ins", text: "revu" },
      { kind: "keep", text: "." }
    ]);
  });
});

describe("the paragraphs of a scene, before and after", () => {
  const base = ["Le vent tourna avant midi.", "Il dit non sans regarder.", "La nuit tomba."];

  it("sees nothing when nothing changed", () => {
    const pairs = diffBlocks(base, [...base]);
    expect(pairs.every((p) => p.kind === "same")).toBe(true);
    expect(hasChanges(pairs)).toBe(false);
  });

  it("sees a paragraph that was changed, one that was put in and one that was taken out", () => {
    const pairs = diffBlocks(base, ["Le vent tourna avant midi.", "Il dit oui sans regarder.", "Un cri retentit.", "La nuit tomba."]);
    expect(pairs.map((p) => p.kind)).toEqual(["same", "mod", "ins", "same"]);
    const gone = diffBlocks(base, ["Le vent tourna avant midi.", "La nuit tomba."]);
    expect(gone.map((p) => p.kind)).toEqual(["same", "del", "same"]);
    expect(hasChanges(gone)).toBe(true);
  });

  it("takes a paragraph that was written again entirely for one taken out and one put in", () => {
    const pairs = diffBlocks(base, ["Le vent tourna avant midi.", "Rien à voir avec le reste.", "La nuit tomba."]);
    expect(pairs.map((p) => p.kind)).toEqual(["same", "del", "ins", "same"]);
  });

  it("is not troubled by the emphasis, which is not followed", () => {
    const pairs = diffBlocks(["Il *dit* non."], ["Il dit non."]);
    expect(pairs.map((p) => p.kind)).toEqual(["same"]);
  });
});

describe("the places of the files in the editor, and back", () => {
  const map = new SceneMap(diffBlocks(["Le vent tourna avant midi.", "Il dit non sans regarder.", "La nuit tomba."], ["Le vent tourna avant midi.", "Un cri retentit.", "Il dit tout bas, sans regarder.", "La nuit tomba."]));

  it("moves a place to where the text is now", () => {
    expect(map.identity).toBe(false);
    expect(map.toProposed(0, 3)).toEqual({ block: 0, offset: 3 });
    // « sans » of the second paragraph is now in the third, after what was put in
    const base = "Il dit non sans regarder.";
    const wanted = base.indexOf("sans");
    const moved = map.toProposed(1, wanted)!;
    expect(moved.block).toBe(2);
    expect("Il dit tout bas, sans regarder.".slice(moved.offset, moved.offset + 4)).toBe("sans");
    expect(map.toProposed(2, 2)).toEqual({ block: 3, offset: 2 });
  });

  it("brings a place of the editor back to the files, and nothing for what was put in", () => {
    expect(map.toBase(1, 2)).toBeNull(); // « Un cri retentit. » is a paragraph that was put in
    const prop = "Il dit tout bas, sans regarder.";
    const back = map.toBase(2, prop.indexOf("regarder"))!;
    expect(back.block).toBe(1);
    expect("Il dit non sans regarder.".slice(back.offset, back.offset + 8)).toBe("regarder");
  });

  it("is the identity when nothing changed", () => {
    const same = new SceneMap(diffBlocks(["a", "b"], ["a", "b"]));
    expect(same.identity).toBe(true);
    expect(same.toProposed(1, 0)).toEqual({ block: 1, offset: 0 });
  });
});

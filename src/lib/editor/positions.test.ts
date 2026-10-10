import { describe, expect, it } from "vitest";
import { blocksToDoc } from "./convert";
import { offsetIn, positionIn, textblocks } from "./positions";

describe("the offset of a position in a block", () => {
  it("is the inverse of the position of an offset, with emphasis, a break and the call of a note", () => {
    const doc = blocksToDoc(["Il dit *non* puis[^n1] **vite**  \nfin."]);
    const { node } = textblocks(doc)[0];
    const text = "Il dit non puis vite\nfin.";
    for (let offset = 0; offset <= text.length; offset++) {
      const rel = positionIn(node, offset, false);
      expect(offsetIn(node, rel), `offset ${offset}`).toBe(offset);
    }
  });

  it("counts a position inside a text node and at the end of the block", () => {
    const doc = blocksToDoc(["abcdef"]);
    const { node } = textblocks(doc)[0];
    expect(offsetIn(node, 0)).toBe(0);
    expect(offsetIn(node, 3)).toBe(3);
    expect(offsetIn(node, 6)).toBe(6);
    expect(offsetIn(node, 99)).toBe(6);
  });
});

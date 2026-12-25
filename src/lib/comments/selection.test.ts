import { describe, expect, it } from "vitest";
import { blocksToDoc } from "$lib/editor/convert";
import { textblocks } from "$lib/editor/positions";
import { selectedSpan } from "./selection";

const doc = blocksToDoc(["Le vent tourna.", "« Reste là », dit-il.", "Puis rien."]);
const blocks = textblocks(doc);
/** The position of the offset `offset` of the paragraph `block` (plain text: one position per character). */
const at = (block: number, offset: number) => blocks[block].pos + 1 + offset;

describe("the passage a selection is about", () => {
  it("is the words of one paragraph, without the spaces at its ends", () => {
    expect(selectedSpan(doc, at(0, 0), at(0, 15))).toEqual({ block: 0, start: 0, end: 15 });
    expect(selectedSpan(doc, at(0, 2), at(0, 8))).toEqual({ block: 0, start: 3, end: 7 });
  });

  it("runs over several paragraphs, from the first word to the last", () => {
    expect(selectedSpan(doc, at(0, 3), at(2, 4))).toEqual({ block: 0, start: 3, endBlock: 2, end: 4 });
  });

  it("does not count a paragraph that is only touched, at either end", () => {
    expect(selectedSpan(doc, at(0, 0), at(1, 0))).toEqual({ block: 0, start: 0, end: 15 }); // (dragged one step too far)
    expect(selectedSpan(doc, at(0, 15), at(1, 7))).toEqual({ block: 1, start: 0, end: 7 }); // (started at the end of the one before)
    expect(selectedSpan(doc, at(0, 15), at(2, 0))).toEqual({ block: 1, start: 0, end: 21 });
  });

  it("takes all the paragraphs when the whole text is selected", () => {
    expect(selectedSpan(doc, 0, doc.content.size)).toEqual({ block: 0, start: 0, endBlock: 2, end: 10 });
  });

  it("is nothing when the selection holds no word, or nothing", () => {
    expect(selectedSpan(doc, at(0, 4), at(0, 4))).toBeNull();
    expect(selectedSpan(doc, at(0, 2), at(0, 3))).toBeNull();
    expect(selectedSpan(doc, at(0, 15), at(1, 0))).toBeNull();
  });

  it("counts a line break as a character, and the call of a footnote as none", () => {
    const other = blocksToDoc(["Un[^n1] vers,  \nun autre."]);
    const block = textblocks(other)[0];
    const span = selectedSpan(other, block.pos + 1, block.pos + block.node.nodeSize - 1);
    // (as in the text of the files, where the two spaces before the break stay)
    expect(span).toEqual({ block: 0, start: 0, end: "Un vers,  \nun autre.".length });
  });
});

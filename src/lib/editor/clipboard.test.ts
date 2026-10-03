import { describe, expect, it } from "vitest";
import { EditorState, TextSelection } from "prosemirror-state";
import { blocksToDoc, docToBlocks } from "./convert";
import { cutTransaction, pasteTransaction, selectedPlainText } from "./clipboard";

const stateWith = (blocks: string[], from?: number, to?: number): EditorState => {
  const doc = blocksToDoc(blocks);
  const state = EditorState.create({ doc });
  return from === undefined ? state : state.apply(state.tr.setSelection(TextSelection.create(doc, from, to ?? from)));
};

describe("copy, cut and paste from the menu", () => {
  it("copies the selected text without styles, paragraphs apart by a blank line", () => {
    expect(selectedPlainText(stateWith(["Il dit *non* sans regarder."], 8, 11))).toBe("non");
    expect(selectedPlainText(stateWith(["Un *mot*.", "Deux."], 5, 14))).toBe("ot.\n\nDeux");
    expect(selectedPlainText(stateWith(["Rien."], 3))).toBe("");
  });

  it("cuts what is selected, and does nothing without a selection", () => {
    const state = stateWith(["Il dit non sans regarder."], 8, 12);
    const tr = cutTransaction(state)!;
    expect(docToBlocks(tr.doc)).toEqual(["Il dit sans regarder."]);
    expect(cutTransaction(stateWith(["Rien."], 3))).toBeNull();
  });

  it("pastes plain text in place of the selection: a line in the paragraph, several lines as paragraphs", () => {
    const one = pasteTransaction(stateWith(["Il dit non."], 8, 11), "oui")!;
    expect(docToBlocks(one.doc)).toEqual(["Il dit oui."]);
    const several = pasteTransaction(stateWith(["Début fin"], 7), "A\r\nB\r\nC")!;
    expect(docToBlocks(several.doc).length).toBe(3);
    expect(pasteTransaction(stateWith(["Rien."], 3), "")).toBeNull();
  });
});

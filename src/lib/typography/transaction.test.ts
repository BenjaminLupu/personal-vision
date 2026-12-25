import { describe, expect, it } from "vitest";
import { EditorState, TextSelection } from "prosemirror-state";
import { history, undo } from "prosemirror-history";
import { blocksToDoc, docToBlocks } from "$lib/editor/convert";
import { textblocks } from "$lib/editor/positions";
import { nbspDecorations } from "$lib/editor/nbspPlugin";
import { NBSP, THIN } from "./french";
import { spacingTransaction } from "./transaction";

const stateOf = (blocks: string[]) => EditorState.create({ doc: blocksToDoc(blocks), plugins: [history()] });
const blocksOf = (state: EditorState) => docToBlocks(state.doc);

describe("the no-break spaces put in a document", () => {
  it("are put in every paragraph, as one step of the history", () => {
    let state = stateOf(["Il dit : « non ! »", "Quoi ? Rien."]);
    const made = spacingTransaction(state)!;
    expect(made.count).toBe(5);
    state = state.apply(made.tr);
    expect(blocksOf(state)).toEqual([`Il dit${NBSP}: «${NBSP}non${THIN}!${NBSP}»`, `Quoi${THIN}? Rien.`]);
    expect(spacingTransaction(state)).toBeNull(); // (nothing left to do)
    let undone = state;
    undo(state, (tr) => (undone = state.apply(tr)));
    expect(blocksOf(undone)).toEqual(["Il dit : « non ! »", "Quoi ? Rien."]);
  });

  it("keep the emphasis of the text they are in, and the calls of the notes", () => {
    const state = stateOf(["Elle *sourit* ? Oui[^n1] !"]);
    const done = state.apply(spacingTransaction(state)!.tr);
    expect(blocksOf(done)).toEqual([`Elle *sourit*${THIN}? Oui[^n1]${THIN}!`]);
  });

  it("are put only in the selection when there is one, and not at its edge", () => {
    const state = stateOf(["Un ? deux ?", "Trois ? quatre ?"]);
    const [first, second] = textblocks(state.doc);
    // from the start of the first paragraph to the middle of the second: the second "?" of the second paragraph is out
    const selected = state.apply(state.tr.setSelection(TextSelection.create(state.doc, first.pos + 1, second.pos + 1 + "Trois ?".length)));
    const done = selected.apply(spacingTransaction(selected, { from: selected.selection.from, to: selected.selection.to })!.tr);
    expect(blocksOf(done)).toEqual([`Un${THIN}? deux${THIN}?`, `Trois${THIN}? quatre ?`]);
    // a selection with nothing to change
    expect(spacingTransaction(state, { from: first.pos + 1, to: first.pos + 3 })).toBeNull();
  });
});

describe("the marks of the no-break spaces", () => {
  it("are one decoration per space: thin ones and ordinary ones apart", () => {
    const doc = blocksToDoc([`Quoi${THIN}? Oui${NBSP}: ${THIN}fin`]);
    const found = nbspDecorations(doc).find();
    expect(found).toHaveLength(3);
    expect(found.map((d) => (d as unknown as { type: { attrs: { class: string } } }).type.attrs.class)).toEqual(["nb nb-thin", "nb nb-plain", "nb nb-thin"]);
  });

  it("are none in a text without them", () => {
    expect(nbspDecorations(blocksToDoc(["Quoi ? Oui."])).find()).toHaveLength(0);
  });
});

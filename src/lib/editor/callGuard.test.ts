import { describe, expect, it } from "vitest";
import { EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import { blocksToDoc, docToBlocks } from "./convert";
import { callArrowTransaction, callKeyTransaction } from "./callGuard";

// "mot" + a call + " suite": the call is at position 4 (the paragraph starts at 1)
const stateWith = (selection: (doc: EditorState["doc"]) => NodeSelection | TextSelection) => {
  const state = EditorState.create({ doc: blocksToDoc(["mot[^n1] suite"]) });
  return state.apply(state.tr.setSelection(selection(state.doc)));
};

describe("the keys next to the call of a note", () => {
  it("Backspace after the call puts the cursor before it, and deletes nothing", () => {
    const state = stateWith((d) => TextSelection.create(d, 5));
    const tr = callKeyTransaction(state, "Backspace")!;
    expect(tr.selection.from).toBe(4);
    expect(tr.docChanged).toBe(false);
    expect(docToBlocks(state.apply(tr).doc)).toEqual(["mot[^n1] suite"]);
  });

  it("Delete before the call puts the cursor after it", () => {
    const tr = callKeyTransaction(stateWith((d) => TextSelection.create(d, 4)), "Delete")!;
    expect(tr.selection.from).toBe(5);
    expect(tr.docChanged).toBe(false);
  });

  it("a selected call is not deleted: the cursor goes before it (Backspace) or after it (Delete)", () => {
    const state = stateWith((d) => NodeSelection.create(d, 4));
    expect(callKeyTransaction(state, "Backspace")!.selection.from).toBe(4);
    expect(callKeyTransaction(state, "Delete")!.selection.from).toBe(5);
    expect(callKeyTransaction(state, "Delete")!.selection.empty).toBe(true);
  });

  it("leave every other place alone", () => {
    expect(callKeyTransaction(stateWith((d) => TextSelection.create(d, 3)), "Backspace")).toBeNull();
    expect(callKeyTransaction(stateWith((d) => TextSelection.create(d, 5)), "Delete")).toBeNull();
    expect(callKeyTransaction(stateWith((d) => TextSelection.create(d, 2, 7)), "Backspace")).toBeNull(); // (a range: it is deleted as usual)
  });
});

describe("the arrow keys next to the call of a note", () => {
  it("go across the call in one step, in both directions", () => {
    expect(callArrowTransaction(stateWith((d) => TextSelection.create(d, 5)), "ArrowLeft")!.selection.from).toBe(4);
    expect(callArrowTransaction(stateWith((d) => TextSelection.create(d, 4)), "ArrowRight")!.selection.from).toBe(5);
    const tr = callArrowTransaction(stateWith((d) => TextSelection.create(d, 5)), "ArrowLeft")!;
    expect(tr.selection instanceof TextSelection).toBe(true);
  });

  it("leave every other place and a selected call alone", () => {
    expect(callArrowTransaction(stateWith((d) => TextSelection.create(d, 3)), "ArrowLeft")).toBeNull();
    expect(callArrowTransaction(stateWith((d) => TextSelection.create(d, 5)), "ArrowRight")).toBeNull();
    expect(callArrowTransaction(stateWith((d) => NodeSelection.create(d, 4)), "ArrowLeft")).toBeNull();
    expect(callArrowTransaction(stateWith((d) => TextSelection.create(d, 2, 7)), "ArrowLeft")).toBeNull();
  });
});

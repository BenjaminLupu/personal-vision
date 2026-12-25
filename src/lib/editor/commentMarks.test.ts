import { describe, expect, it } from "vitest";
import { EditorState, TextSelection } from "prosemirror-state";
import { history, undo, redo } from "prosemirror-history";
import { schema } from "./schema";
import { blocksToDoc, docToBlocks } from "./convert";
import { commentRanges, reconcileMarks } from "./commentMarks";
import { positionIn, textblocks } from "./positions";

const create = (blocks: string[]) => EditorState.create({ doc: blocksToDoc(blocks), plugins: [history()] });
const apply = (state: EditorState, tr: ReturnType<typeof reconcileMarks>) => (tr ? state.apply(tr) : state);
const at = (state: EditorState, block: number, offset: number, end = false) => {
  const b = textblocks(state.doc)[block];
  return b.pos + 1 + positionIn(b.node, offset, end);
};

describe("the passages of the comments, as marks of the editor", () => {
  it("are put in from the places wanted, read back, and taken off when they are not wanted any more", () => {
    let state = create(["Il dit non. Elle sourit.", "Fin."]);
    state = apply(state, reconcileMarks(state, [{ id: "c1", block: 0, start: 3, end: 11 }, { id: "c2", block: 1, start: 0, end: 4 }]));
    expect(commentRanges(state.doc)).toEqual([
      { id: "c1", block: 0, start: 3, end: 11 },
      { id: "c2", block: 1, start: 0, end: 4 }
    ]);
    // nothing to do when they are there
    expect(reconcileMarks(state, [{ id: "c1", block: 0, start: 3, end: 11 }, { id: "c2", block: 1, start: 0, end: 4 }])).toBeNull();
    // one is not wanted any more
    state = apply(state, reconcileMarks(state, [{ id: "c2", block: 1, start: 0, end: 4 }]));
    expect(commentRanges(state.doc).map((r) => r.id)).toEqual(["c2"]);
  });

  it("are never written to the files", () => {
    let state = create(["Il dit non."]);
    state = apply(state, reconcileMarks(state, [{ id: "c1", block: 0, start: 3, end: 6 }]));
    expect(docToBlocks(state.doc)).toEqual(["Il dit non."]);
  });

  it("follow the typing: retouched inside stays, typed at the end does not extend, erased in whole is gone, undone comes back", () => {
    let state = create(["Il dit non. Elle sourit."]);
    state = apply(state, reconcileMarks(state, [{ id: "c1", block: 0, start: 3, end: 11 }])); // "dit non."
    const text = (s: EditorState) => s.doc.textContent;

    // a word retouched inside the passage: it stays, and is longer
    let tr = state.tr.insertText("toujours ", at(state, 0, 7));
    state = state.apply(tr);
    expect(commentRanges(state.doc)).toEqual([{ id: "c1", block: 0, start: 3, end: 20 }]);

    // typing right after the passage does not extend it
    const end = at(state, 0, 20, true);
    state = state.apply(state.tr.insertText("!", end));
    expect(commentRanges(state.doc)).toEqual([{ id: "c1", block: 0, start: 3, end: 20 }]);

    // erased in whole: the comment has no passage
    const erase = state.tr.delete(at(state, 0, 3), at(state, 0, 20, true));
    const before = state;
    state = state.apply(erase);
    expect(commentRanges(state.doc)).toEqual([]);
    expect(text(state)).not.toContain("toujours");

    // undone: the text comes back with its mark
    let undone: EditorState = state;
    undo(state, (t) => (undone = state.apply(t)));
    expect(commentRanges(undone.doc)).toEqual([{ id: "c1", block: 0, start: 3, end: 20 }]);
    expect(text(undone)).toContain("dit toujours non.");
    expect(text(before)).toContain("toujours");
    // and redone: gone again
    let redone: EditorState = undone;
    redo(undone, (t) => (redone = undone.apply(t)));
    expect(commentRanges(redone.doc)).toEqual([]);
  });

  it("stay on what is left when a part of the passage is erased, and are kept when the whole paragraph is split", () => {
    let state = create(["Il dit non. Elle sourit."]);
    state = apply(state, reconcileMarks(state, [{ id: "c1", block: 0, start: 3, end: 11 }]));
    state = state.apply(state.tr.delete(at(state, 0, 3), at(state, 0, 7, true))); // "dit " erased: "non." is left
    expect(commentRanges(state.doc)).toEqual([{ id: "c1", block: 0, start: 3, end: 7 }]);
  });

  it("put a point on the character after it, or before it at the end of the paragraph", () => {
    let state = create(["abc"]);
    state = apply(state, reconcileMarks(state, [{ id: "p", block: 0, start: 1, end: 1 }]));
    expect(commentRanges(state.doc)).toEqual([{ id: "p", block: 0, start: 1, end: 2 }]);
    let end = create(["abc"]);
    end = apply(end, reconcileMarks(end, [{ id: "q", block: 0, start: 3, end: 3 }]));
    expect(commentRanges(end.doc)).toEqual([{ id: "q", block: 0, start: 2, end: 3 }]);
  });

  it("allow two comments on the same words", () => {
    let state = create(["Il dit non."]);
    state = apply(state, reconcileMarks(state, [{ id: "a", block: 0, start: 3, end: 6 }, { id: "b", block: 0, start: 3, end: 6 }]));
    expect(commentRanges(state.doc).map((r) => r.id).sort()).toEqual(["a", "b"]);
  });

  it("keep the selection and the other marks (bold, italic) where they are", () => {
    let state = create(["Il dit *non* et **oui**."]);
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 2)));
    state = apply(state, reconcileMarks(state, [{ id: "c1", block: 0, start: 3, end: 11 }]));
    expect(state.selection.from).toBe(2);
    expect(docToBlocks(state.doc)).toEqual(["Il dit *non* et **oui**."]);
    expect(schema.marks.comment).toBeTruthy();
  });
});

describe("a passage over several paragraphs", () => {
  it("is put in from its first paragraph to its last one, and read back", () => {
    let state = create(["Il dit non.", "Elle sourit.", "Fin."]);
    const wanted = [{ id: "c1", block: 0, start: 3, endBlock: 2, end: 3 }];
    state = apply(state, reconcileMarks(state, wanted));
    expect(commentRanges(state.doc)).toEqual(wanted);
    expect(reconcileMarks(state, wanted)).toBeNull();
    expect(docToBlocks(state.doc)).toEqual(["Il dit non.", "Elle sourit.", "Fin."]);
  });

  it("is what a passage becomes when its paragraph is cut in two, and what stays when a part is erased", () => {
    let state = create(["Il dit non. Elle sourit."]);
    state = apply(state, reconcileMarks(state, [{ id: "c1", block: 0, start: 3, end: 24 }]));
    state = state.apply(state.tr.split(at(state, 0, 12)));
    expect(commentRanges(state.doc)).toEqual([{ id: "c1", block: 0, start: 3, endBlock: 1, end: 12 }]);
    state = state.apply(state.tr.delete(at(state, 1, 0), at(state, 1, 12, true)));
    expect(commentRanges(state.doc)).toEqual([{ id: "c1", block: 0, start: 3, end: 12 }]);
  });
});

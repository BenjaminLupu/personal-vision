import { describe, expect, it } from "vitest";
import { EditorState } from "prosemirror-state";
import { history, undo } from "prosemirror-history";
import { blocksToDoc, docToBlocks } from "$lib/editor/convert";
import { apostropheEdits, typedApostrophe } from "./apostrophe";
import { apostropheTransaction } from "./transaction";

const fixed = (text: string) => {
  let out = text;
  for (const e of apostropheEdits(text).reverse()) out = out.slice(0, e.from) + e.text + out.slice(e.to);
  return out;
};

describe("the typographic apostrophe", () => {
  it("is typed after a letter or a digit, and not at the start or after a space", () => {
    expect(typedApostrophe("l")).toBe(true);
    expect(typedApostrophe("Il dit qu")).toBe(true);
    expect(typedApostrophe("aujourd")).toBe(true);
    expect(typedApostrophe("é")).toBe(true);
    expect(typedApostrophe("n°3")).toBe(true);
    expect(typedApostrophe("")).toBe(false);
    expect(typedApostrophe("un ")).toBe(false);
    expect(typedApostrophe("« ")).toBe(false);
    expect(typedApostrophe("(")).toBe(false);
  });

  it("is written by the tool for every apostrophe of the keyboard, quotes included", () => {
    expect(fixed("l'arbre, qu'elle dit aujourd'hui")).toBe("l’arbre, qu’elle dit aujourd’hui");
    expect(fixed("Il dit 'oui' puis 'non.'")).toBe("Il dit ‘oui’ puis ‘non.’");
    expect(fixed("les années 90' et l'an 2000's")).toBe("les années 90’ et l’an 2000’s");
    expect(fixed("'Allons-y', dit-il.")).toBe("‘Allons-y’, dit-il.");
    expect(fixed("fin '")).toBe("fin ’");
    expect(fixed("déjà l’autre, rien à faire")).toBe("déjà l’autre, rien à faire");
    expect(fixed("")).toBe("");
  });

  it("is idempotent", () => {
    const once = fixed("l'un dit 'oui' à l'autre");
    expect(fixed(once)).toBe(once);
  });
});

describe("the apostrophes put in a document", () => {
  const stateOf = (blocks: string[]) => EditorState.create({ doc: blocksToDoc(blocks), plugins: [history()] });

  it("are one step of the history, and keep the emphasis", () => {
    let state = stateOf(["L'été *d'un* ami", "Qu'est-ce ?"]);
    const made = apostropheTransaction(state)!;
    expect(made.count).toBe(3);
    state = state.apply(made.tr);
    expect(docToBlocks(state.doc)).toEqual(["L’été *d’un* ami", "Qu’est-ce ?"]);
    expect(apostropheTransaction(state)).toBeNull();
    let undone = state;
    undo(state, (tr) => (undone = state.apply(tr)));
    expect(docToBlocks(undone.doc)).toEqual(["L'été *d'un* ami", "Qu'est-ce ?"]);
  });
});

import { describe, expect, it } from "vitest";
import { EditorState, TextSelection } from "prosemirror-state";
import { history, undo } from "prosemirror-history";
import { blocksToDoc, docToBlocks } from "./convert";
import { absorbsSpace, closingQuoteEdit, dotsTransaction, ellipsisEdit, ellipsize, isDelimiter, ligatureEdit, starEdit, starTransaction, typedEdit, wordTransaction } from "./accents";

const NBSP = " ";

describe("the capitals and the ligatures, from the text before the cursor", () => {
  it("make a capital of an accented letter followed by a star", () => {
    expect(starEdit("Il dit é")).toEqual({ from: 7, to: 8, text: "É" });
    for (const [small, capital] of [["à", "À"], ["â", "Â"], ["ä", "Ä"], ["è", "È"], ["ê", "Ê"], ["ë", "Ë"], ["î", "Î"], ["ï", "Ï"], ["ô", "Ô"], ["ö", "Ö"], ["ù", "Ù"], ["û", "Û"], ["ü", "Ü"], ["ÿ", "Ÿ"], ["ç", "Ç"], ["œ", "Œ"], ["æ", "Æ"]]) {
      expect(starEdit("x" + small)?.text).toBe(capital);
    }
    // a letter written as a base letter and an accent
    expect(starEdit("x" + "é")).toEqual({ from: 1, to: 3, text: "É" });
  });

  it("leave a letter without accent, a capital and a star after anything else alone", () => {
    expect(starEdit("Il dit e")).toBeNull();
    expect(starEdit("É")).toBeNull();
    expect(starEdit("")).toBeNull();
    expect(starEdit("un mot ")).toBeNull();
  });

  it("make the ligatures of oe and ae, with a capital when the first letter is one", () => {
    expect(starEdit("un coe")).toEqual({ from: 4, to: 6, text: "œ" });
    expect(starEdit("Oe")).toEqual({ from: 0, to: 2, text: "Œ" });
    expect(starEdit("OE")).toEqual({ from: 0, to: 2, text: "Œ" });
    expect(starEdit("ae")).toEqual({ from: 0, to: 2, text: "æ" });
    expect(starEdit("Ae")).toEqual({ from: 0, to: 2, text: "Æ" });
  });

  it("give the ligature to the words that take it, and only to them", () => {
    const fix = (word: string) => {
      const edit = ligatureEdit("Il dit " + word);
      return edit ? word.slice(0, edit.from - 7) + edit.text + word.slice(edit.to - 7) : word;
    };
    for (const [typed, written] of [
      ["coeur", "cœur"], ["Coeur", "Cœur"], ["COEUR", "CŒUR"], ["coeurs", "cœurs"], ["rancoeur", "rancœur"], ["contrecoeur", "contrecœur"],
      ["soeur", "sœur"], ["choeur", "chœur"], ["boeuf", "bœuf"], ["noeud", "nœud"], ["voeux", "vœux"], ["moeurs", "mœurs"],
      ["oeil", "œil"], ["Oeil", "Œil"], ["oeillet", "œillet"], ["oeuf", "œuf"], ["oeuvre", "œuvre"], ["Oeuvre", "Œuvre"], ["OEUVRE", "ŒUVRE"],
      ["manoeuvre", "manœuvre"], ["désoeuvré", "désœuvré"], ["oesophage", "œsophage"], ["oedème", "œdème"], ["Oedipe", "Œdipe"],
      ["oenologie", "œnologie"], ["foetus", "fœtus"], ["coelacanthe", "cœlacanthe"]
    ]) {
      expect(fix(typed)).toBe(written);
    }
    // the words that are written with the two letters
    for (const word of ["coefficient", "coexister", "coercition", "moelle", "moelleux", "Joe", "Poe", "does", "shoe", "Boeing", "poème", "Noël", "co"]) {
      expect(ligatureEdit("Il dit " + word)).toBeNull();
    }
  });

  it("look at the word right before the cursor, not at the line", () => {
    expect(ligatureEdit("le chef-d'oeuvre")).toEqual({ from: 10, to: 12, text: "œ" });
    expect(ligatureEdit("un coeur, la")).toBeNull();
  });

  it("end a word with anything that is not a letter or a digit", () => {
    for (const c of [" ", ".", ",", "!", "?", "…", "»", "’", "-", " ", " "]) expect(isDelimiter(c)).toBe(true);
    for (const c of ["a", "é", "5", "_"]) expect(isDelimiter(c)).toBe(false);
  });
});

describe("the dashes and the guillemets", () => {
  it("make an en dash of \"-*\" and an em dash of \"--*\"", () => {
    expect(starEdit("un mot-")).toEqual({ from: 6, to: 7, text: "–" });
    expect(starEdit("un mot--")).toEqual({ from: 6, to: 8, text: "—" });
    expect(starEdit("un mot ")).toBeNull();
  });

  it("give the em dash of a line of dialogue, at the start of the paragraph, its no-break space", () => {
    expect(starEdit("--")).toEqual({ from: 0, to: 2, text: "—" + NBSP });
    expect(starEdit(" --")?.text).toBe("—"); // (not at the start)
  });

  it("do not write the space that is typed by habit after the dash of dialogue or after an opening guillemet", () => {
    expect(absorbsSpace("—" + NBSP, " ")).toBe(true);
    expect(absorbsSpace("Il dit «" + NBSP, " ")).toBe(true);
    expect(absorbsSpace("Il dit — " + NBSP, " ")).toBe(false);
    expect(absorbsSpace("Un mot" + NBSP, " ")).toBe(false);
    expect(absorbsSpace("—" + NBSP, "a")).toBe(false);
  });

  it("make an opening guillemet and its space of '\"*'", () => {
    expect(starEdit('Il dit "')).toEqual({ from: 7, to: 8, text: "«" + NBSP });
  });

  it("make a closing guillemet, with a space before, of '*\"'", () => {
    expect(closingQuoteEdit("fin*")).toEqual({ from: 3, to: 4, text: NBSP + "»" });
    // a space typed before the star is the one that is used
    expect(closingQuoteEdit("fin *")).toEqual({ from: 3, to: 5, text: NBSP + "»" });
    expect(closingQuoteEdit("fin" + NBSP + "*")).toEqual({ from: 3, to: 5, text: NBSP + "»" });
    expect(closingQuoteEdit("fin")).toBeNull();
    expect(typedEdit("fin*", '"')).toEqual(closingQuoteEdit("fin*"));
    expect(typedEdit("fin*", "x")).toBeNull();
  });

  it("are written in the editor in one step that undoing takes back", () => {
    const state = EditorState.create({ doc: blocksToDoc(["Il dit fin *"]), plugins: [history()] });
    let s = state.apply(state.tr.setSelection(TextSelection.atEnd(state.doc)));
    s = s.apply(starTransaction(s, s.selection.from, '"')!);
    expect(docToBlocks(s.doc)).toEqual(["Il dit fin" + NBSP + "»"]);
    let undone = s;
    undo(s, (t) => (undone = s.apply(t)));
    expect(docToBlocks(undone.doc)).toEqual(["Il dit fin \\*"]); // (the star is back, written escaped in the file)
  });
});

describe("in the editor", () => {
  const stateWith = (text: string, marks = false) => {
    const doc = blocksToDoc([marks ? "*" + text + "*" : text]);
    const state = EditorState.create({ doc, plugins: [history()] });
    return state.apply(state.tr.setSelection(TextSelection.atEnd(state.doc)));
  };
  const caret = (s: EditorState) => s.selection.from;

  it("the star turns the letter before it into a capital, in one step that undoing takes back", () => {
    let state = stateWith("Il dit é");
    const tr = starTransaction(state, caret(state));
    expect(tr).not.toBeNull();
    state = state.apply(tr!);
    expect(docToBlocks(state.doc)).toEqual(["Il dit É"]);
    expect(caret(state)).toBe(state.doc.content.size - 1);
    let undone = state;
    undo(state, (t) => (undone = state.apply(t)));
    expect(docToBlocks(undone.doc)).toEqual(["Il dit é"]);
  });

  it("the star keeps the italic of the letter, and does nothing after a letter without accent", () => {
    let state = stateWith("é", true);
    state = state.apply(starTransaction(state, caret(state))!);
    expect(docToBlocks(state.doc)).toEqual(["*É*"]);
    expect(starTransaction(stateWith("e"), 2)).toBeNull();
  });

  it("a finished word takes its ligature, and undoing gives the two letters back", () => {
    let state = stateWith("Mon coeur");
    state = state.apply(wordTransaction(state, caret(state))!);
    expect(docToBlocks(state.doc)).toEqual(["Mon cœur"]);
    expect(caret(state)).toBe(state.doc.content.size - 1);
    let undone = state;
    undo(state, (t) => (undone = state.apply(t)));
    expect(docToBlocks(undone.doc)).toEqual(["Mon coeur"]);
    const other = stateWith("Mon coefficient");
    expect(wordTransaction(other, caret(other))).toBeNull();
  });

  it("three dots become the ellipsis character, and undoing gives the three dots back", () => {
    let state = stateWith("Il hésite...");
    state = state.apply(dotsTransaction(state, caret(state))!);
    expect(docToBlocks(state.doc)).toEqual(["Il hésite…"]);
    expect(caret(state)).toBe(state.doc.content.size - 1);
    let undone = state;
    undo(state, (t) => (undone = state.apply(t)));
    expect(docToBlocks(undone.doc)).toEqual(["Il hésite..."]);
    const none = stateWith("Il hésite..");
    expect(dotsTransaction(none, caret(none))).toBeNull();
  });
});

describe("the ellipsis", () => {
  it("is made by the third dot, and only by three dots that nothing joins", () => {
    expect(ellipsisEdit("Il hésite...")).toEqual({ from: 9, to: 12, text: "…" });
    expect(ellipsisEdit("Il hésite..")).toBeNull();
    expect(ellipsisEdit("Il hésite....")).toBeNull(); // (a fourth dot after the three of a text that was there)
    expect(ellipsisEdit("...")).toEqual({ from: 0, to: 3, text: "…" });
    expect(ellipsisEdit("Et alors…..")).toBeNull();
    expect(ellipsisEdit("Et alors….")).toBeNull();
  });

  it("is made of the three dots of a text that comes from outside, and of nothing else", () => {
    expect(ellipsize("Il hésite... puis part...")).toBe("Il hésite… puis part…");
    expect(ellipsize("Quoi ?...")).toBe("Quoi ?…");
    expect(ellipsize("Quatre.... points, deux.. points, un. point")).toBe("Quatre.... points, deux.. points, un. point");
  });
});

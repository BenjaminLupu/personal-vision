import { describe, expect, it } from "vitest";
import { EditorState, TextSelection } from "prosemirror-state";
import { blocksToDoc, docToBlocks, textToSlice } from "$lib/editor/convert";
import { parseChapter } from "./markdown";
import { serializeChapter } from "./serialize";
import { tidyEmpties } from "./paragraphs";
import { DEFAULT_NUMBERING } from "./styles";
import { replaceInBlock } from "$lib/search/replace";
import { signsOf } from "$lib/stores/document.svelte";
import { buildExport } from "$lib/export/docx";
import { enterIsRedundant } from "$lib/editor/emptyParagraph";

describe("tidying the empty paragraphs", () => {
  it("makes a run of them one, and drops those at either end", () => {
    expect(tidyEmpties(["", "a", "", "", "b", ""])).toEqual(["a", "", "b"]);
    expect(tidyEmpties(["", ""])).toEqual([]);
    expect(tidyEmpties(["a", "b"])).toEqual(["a", "b"]);
  });
});

describe("the empty paragraph in a chapter file", () => {
  const FILE = ["# Chapitre 1 – Titre", "", "## -1- Une", "", "Avant.", "", "&nbsp;", "", "Après.", ""].join("\n");

  it("is a line &nbsp; of its own, read as an empty paragraph", () => {
    const parsed = parseChapter(FILE, DEFAULT_NUMBERING);
    expect(parsed.scenes[0].paragraphs).toEqual(["Avant.", "", "Après."]);
  });

  it("is written back as it was read", () => {
    expect(serializeChapter(parseChapter(FILE, DEFAULT_NUMBERING), DEFAULT_NUMBERING, 1, 1)).toBe(FILE);
  });

  it("is tidied when read: several in a row make one, and one at the end of a scene is dropped", () => {
    const text = ["# C", "", "## S", "", "A", "", "&nbsp;", "", "&nbsp;", "", "B", "", "&nbsp;", ""].join("\n");
    expect(parseChapter(text, DEFAULT_NUMBERING).scenes[0].paragraphs).toEqual(["A", "", "B"]);
  });

  it("is not made of the text “&nbsp;”, which is escaped", () => {
    const doc = blocksToDoc(["avant", "\\&nbsp;"]);
    expect(doc.textContent).toContain("&nbsp;");
    expect(docToBlocks(doc)).toEqual(["avant", "\\&nbsp;"]);
  });
});

describe("the empty paragraph in the editor", () => {
  it("goes through the editor and back, one at a time", () => {
    expect(docToBlocks(blocksToDoc(["A", "", "B"]))).toEqual(["A", "", "B"]);
    // two in a row in the editor, or one at the end, are tidied when the text is reported
    const doc = blocksToDoc(["A", "", "", "B", ""]);
    expect(docToBlocks(doc)).toEqual(["A", "", "B"]);
    expect(docToBlocks(doc, { empty: false })).toEqual(["A", "B"]);
  });

  it("is not made by a paste: blank lines are not kept", () => {
    const state = EditorState.create({ doc: blocksToDoc(["Début fin"]) });
    const tr = state.tr.setSelection(TextSelection.create(state.doc, 7)).replaceSelection(textToSlice("A\n\nB\n\nC\n"));
    expect(docToBlocks(tr.doc)).toEqual(["Début A", "B", "C" + "fin"].map((b, i) => (i === 2 ? "Cfin" : b)));
  });

  it("is gone when a replacement empties a paragraph", () => {
    expect(replaceInBlock("mot", [{ start: 0, end: 3, text: "" }])).toEqual([]);
  });
});

describe("the empty paragraph in the counts and the export", () => {
  it("counts for nothing", () => {
    expect(signsOf({ scenes: [{ id: "s", title: "S", paragraphs: ["abc", "", "de"] }] })).toBe(5);
  });

  it("is an empty paragraph in the Word file", () => {
    const scene = { id: "s", title: "S", paragraphs: ["A", "", "B"] };
    const out = buildExport({
      projectTitle: "",
      author: "",
      chapters: [{ id: "c", name: "C", scenes: [scene] }],
      numbering: DEFAULT_NUMBERING,
      chapterTitles: true,
      noChapters: false,
      language: "fr"
    } as never);
    const normal = out.blocks.filter((b) => b.style === "Normal");
    expect(normal.map((b) => b.runs.length)).toEqual([1, 0, 1]);
  });
});

describe("the Enter key", () => {
  const stateAt = (blocks: string[], index: number): EditorState => {
    const doc = blocksToDoc(blocks);
    let pos = 1;
    for (let i = 0; i < index; i++) pos += doc.child(i).nodeSize;
    return EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
  };

  it("does nothing in an empty paragraph that follows another empty one, and works elsewhere", () => {
    expect(enterIsRedundant(stateAt(["A", "", ""], 2))).toBe(true);
    expect(enterIsRedundant(stateAt(["A", "", "B"], 1))).toBe(false); // one empty paragraph: Enter may go on
    expect(enterIsRedundant(stateAt(["A", "B"], 1))).toBe(false); // a paragraph with text
    expect(enterIsRedundant(stateAt(["", "A"], 0))).toBe(false); // the first of the text
  });
});

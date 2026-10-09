import { describe, expect, it } from "vitest";
import { EditorState, TextSelection } from "prosemirror-state";
import { chainCommands, liftEmptyBlock } from "prosemirror-commands";
import { liftListItem, splitListItem, wrapInList } from "prosemirror-schema-list";
import { blocksToDoc, docToBlocks, textToSlice } from "$lib/editor/convert";
import { schema } from "$lib/editor/schema";
import { positionIn, textblocks } from "$lib/editor/positions";
import { blockText, makeMatcher, searchChapters } from "$lib/search/engine";
import { replaceInBlock } from "$lib/search/replace";
import { replaceRange } from "$lib/exchange/locate";
import { signsOf } from "$lib/stores/document.svelte";
import { buildExport } from "$lib/export/docx";
import { parseChapter } from "./markdown";
import { serializeChapter } from "./serialize";
import { blocksToLines, isListItem } from "./paragraphs";
import { DEFAULT_NUMBERING } from "./styles";

const FILE = ["# Chapitre 1 – Titre", "", "## -1- Une", "", "Avant la liste.", "", "- Premier élément", "- Deuxième *élément*", "  sur deux lignes  ", "  avec un retour.", "", "Après la liste.", ""].join("\n");

describe("a list of bullets in a chapter file", () => {
  const parsed = parseChapter(FILE, DEFAULT_NUMBERING);

  it("is a run of lines that start with “- ”: each one is a block of its own", () => {
    expect(parsed.scenes[0].paragraphs).toEqual(["Avant la liste.", "- Premier élément", "- Deuxième *élément* sur deux lignes\navec un retour.", "Après la liste."]);
    expect(parsed.scenes[0].paragraphs.filter(isListItem)).toHaveLength(2);
  });

  it("is written tight, the lines after the first of an item indented, and read again the same", () => {
    const written = serializeChapter(parsed, DEFAULT_NUMBERING, 1, 1);
    expect(written).toContain("Avant la liste.\n\n- Premier élément\n- Deuxième *élément* sur deux lignes  \n  avec un retour.\n\nAprès la liste.");
    expect(parseChapter(written, DEFAULT_NUMBERING).scenes[0].paragraphs).toEqual(parsed.scenes[0].paragraphs);
  });

  it("is read when it is written with blank lines between its items, and a paragraph that merely starts with a hyphen is escaped", () => {
    expect(parseChapter("# C\n\n## S\n\n- a\n\n- b\n", DEFAULT_NUMBERING).scenes[0].paragraphs).toEqual(["- a", "- b"]);
    expect(docToBlocks(blocksToDoc(["\\- pas une puce"]))).toEqual(["\\- pas une puce"]);
    expect(blocksToLines(["- a", "- b", "texte"])).toEqual(["- a", "- b", "", "texte", ""]);
  });
});

describe("a list in the editor", () => {
  it("is a list of items for the blocks that start with the bullet, and goes back to the same blocks", () => {
    const blocks = ["Avant.", "- un", "- deux **fort**", "Après."];
    const doc = blocksToDoc(blocks);
    expect(doc.childCount).toBe(3);
    expect(doc.child(1).type).toBe(schema.nodes.bullet_list);
    expect(doc.child(1).childCount).toBe(2);
    expect(docToBlocks(doc)).toEqual(blocks);
  });

  it("drops an item with nothing in it, and the list that has no item left", () => {
    const doc = schema.nodes.doc.create(null, [
      schema.nodes.bullet_list.create(null, [schema.nodes.list_item.create(null, schema.nodes.paragraph.create(null, schema.text("a"))), schema.nodes.list_item.create(null, schema.nodes.paragraph.create())]),
      schema.nodes.bullet_list.create(null, [schema.nodes.list_item.create(null, schema.nodes.paragraph.create())])
    ]);
    expect(docToBlocks(doc)).toEqual(["- a"]);
  });

  it("is not made in the text of a note", () => {
    expect(blocksToDoc(["- pas une liste"], { lists: false }).child(0).type).toBe(schema.nodes.paragraph);
  });

  const at = (blocks: string[], pos: number) => {
    const doc = blocksToDoc(blocks);
    return EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
  };

  it("is made by the button from the paragraph of the cursor, and ended by it", () => {
    let state = at(["Un élément"], 4);
    const wrap = wrapInList(schema.nodes.bullet_list);
    expect(wrap(state, (tr) => (state = state.apply(tr)))).toBe(true);
    expect(docToBlocks(state.doc)).toEqual(["- Un élément"]);
    const lift = liftListItem(schema.nodes.list_item);
    expect(lift(state, (tr) => (state = state.apply(tr)))).toBe(true);
    expect(docToBlocks(state.doc)).toEqual(["Un élément"]);
  });

  it("goes on with Enter: a new item, and on an empty item the list is over", () => {
    let state = at(["- un"], 5); // at the end of "un"
    // (what the editor does: the list's own Enter first, then the base keymap, which takes an empty block out of its parent)
    const split = chainCommands(splitListItem(schema.nodes.list_item), liftEmptyBlock);
    expect(split(state, (tr) => (state = state.apply(tr)))).toBe(true);
    expect(state.doc.child(0).childCount).toBe(2);
    expect(split(state, (tr) => (state = state.apply(tr)))).toBe(true); // the new item is empty: it leaves the list
    expect(state.doc.childCount).toBe(2);
    expect(state.doc.child(1).type).toBe(schema.nodes.paragraph);
    expect(docToBlocks(state.doc)).toEqual(["- un"]);
  });

  it("is pasted as text: the lines stay paragraphs", () => {
    const state = at(["Début"], 6);
    const doc = state.apply(state.tr.replaceSelection(textToSlice("- a\n- b"))).doc;
    expect(docToBlocks(doc).map((b) => isListItem(b))).toEqual([false, false]);
  });

  it("has a textblock for each item, wherever it is", () => {
    const doc = blocksToDoc(["Avant.", "- un", "- deux"]);
    expect(textblocks(doc).map((b) => b.node.textContent)).toEqual(["Avant.", "un", "deux"]);
    const [, , second] = textblocks(doc);
    expect(doc.textBetween(second.pos + 1 + positionIn(second.node, 1, false), second.pos + 1 + positionIn(second.node, 3, true))).toBe("eu");
  });
});

describe("a list in the counts, the search and the replacement", () => {
  it("counts a bullet for one sign, and does not search it", () => {
    expect(signsOf({ scenes: [{ id: "s", title: "S", paragraphs: ["Avant.", "- un", "- deux"] }] })).toBe("Avant.".length + (1 + 2) + (1 + 4));
    expect(blockText("- un deux")).toBe("un deux");
    const hits = searchChapters([{ id: "c", unloaded: false, scenes: [{ id: "s", paragraphs: ["- un tiret - deux", "Un - autre"] }] }], makeMatcher("-", { caseSensitive: false, wholeWord: false, ignoreAccents: true }));
    expect(hits.map((h) => [h.block, h.start])).toEqual([[0, 9], [1, 3]]); // (the hyphen of the bullet is not found)
  });

  it("replaces in the text of an item, keeping the bullet", () => {
    expect(replaceInBlock("- un *mot* ici", [{ start: 3, end: 6, text: "terme" }])).toEqual(["- un *terme* ici"]);
    expect(replaceRange("- un mot ici", 3, 6, "autre")).toEqual(["- un autre ici"]);
    expect(replaceInBlock("- tout", [{ start: 0, end: 4, text: "" }])).toEqual([]); // nothing left: no item
  });
});

describe("a list in the Word export", () => {
  it("is exported as paragraphs with the text of its items (the bullets of Word are made by the export)", () => {
    const out = buildExport({
      projectTitle: "",
      chapters: [{ name: "A", scenes: [{ title: "S", paragraphs: ["Avant", "- un", "- deux"] }] }],
      numbering: DEFAULT_NUMBERING,
      chapterTitles: true,
      noChapters: false
    });
    const normal = out.blocks.filter((b) => b.style !== "Heading1" && b.style !== "Heading2");
    expect(normal.map((b) => [b.runs.map((r) => r.text).join(""), !!b.bullet])).toEqual([["Avant", false], ["un", true], ["deux", true]]);
  });
});

describe("a list in an imported Word document", () => {
  it("is made of the paragraphs that are items of a list of bullets, tight, with the bullet kept as the start of the block", async () => {
    const { buildImport } = await import("$lib/import/docx");
    const run = (text: string) => ({ text, em: false, strong: false });
    const result = buildImport(
      {
        language: "fr-FR",
        paragraphs: [
          { styles: ["heading 1"], runs: [run("Chapitre")] },
          { styles: [], runs: [run("Avant.")] },
          { styles: ["List Paragraph"], runs: [run("un")], bullet: true },
          { styles: ["List Paragraph"], runs: [run("deux")], bullet: true },
          { styles: [], runs: [run("Après.")] }
        ],
        notes: {},
        styles: [],
        ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: 0, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 }
      },
      { interfaceLanguage: "fr" }
    )!;
    expect(parseChapter(result.files[0].text, DEFAULT_NUMBERING).scenes[0].paragraphs).toEqual(["Avant.", "- un", "- deux", "Après."]);
    expect(result.files[0].text).toContain("Avant.\n\n- un\n- deux\n\nAprès.");
    expect(result.report.counts.listItems).toBe(2);
  });
});

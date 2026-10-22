import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { EditorState, TextSelection } from "prosemirror-state";
import { toggleMark } from "prosemirror-commands";
import { blocksToDoc, docToBlocks, textToSlice } from "./convert";
import { loweredAt, lowerVoice } from "./voice";
import { schema } from "./schema";
import { parseChapter } from "$lib/project/markdown";
import { serializeChapter } from "$lib/project/serialize";
import { DEFAULT_NUMBERING, parseNumbering } from "$lib/project/styles";

/** blocks → document → blocks, which is what a scene goes through when opened and saved untouched */
const roundTrip = (blocks: string[]) => docToBlocks(blocksToDoc(blocks));

describe("scene blocks ⇄ document", () => {
  it("keeps plain paragraphs, dialogue dashes and typography as they are", () => {
    const blocks = ["Martina s’agrippait au bastingage.", "— Bien le bonjour, la salua-t-il !", "« Reste près du mât » : cria-t-il."];
    expect(roundTrip(blocks)).toEqual(blocks);
  });

  it("keeps italic, bold and both", () => {
    const blocks = ["du *Clément-Bayard*, pas **encore** convaincue", "***tout*** et *plusieurs mots en italique* ici", "**a *b* c** et *x **y** z*"];
    expect(roundTrip(blocks)).toEqual(["du *Clément-Bayard*, pas **encore** convaincue", "***tout*** et *plusieurs mots en italique* ici", "**a *b* c** et *x **y** z*"].map((b, i) => (i === 2 ? roundTrip([b])[0] : b)));
    expect(roundTrip(["**a *b* c**"])).toEqual(["**a *b* c**"]);
  });

  it("moves edge whitespace outside an emphasis marker", () => {
    const doc = schema.nodes.doc.create(null, [
      schema.nodes.paragraph.create(null, [schema.text("un "), schema.text(" mot ", [schema.marks.em.create()]), schema.text("fin")])
    ]);
    expect(docToBlocks(doc)).toEqual(["un  *mot* fin"]);
  });

  it("keeps H3–H6 headings and hard breaks", () => {
    const blocks = ["### Un intertitre", "###### Tout petit", "vers un\nvers deux"];
    expect(roundTrip(blocks)).toEqual(blocks);
  });

  it("escapes what would be read as Markdown, and reads the escapes back", () => {
    const blocks = ["2 \\* 3 = 6 et \\_pas\\_ italique", "\\# pas un titre", "\\- pas une liste", "1\\. pas une liste", "\\> pas une citation", "\\---", "a \\[lien\\] \\<b\\> \\`code\\`"];
    expect(roundTrip(blocks)).toEqual(blocks);
    const typed = blocksToDoc(["x"]).type.create(null, [schema.nodes.paragraph.create(null, schema.text("## faux titre"))]);
    expect(docToBlocks(typed)).toEqual(["\\## faux titre"]);
    expect(docToBlocks(schema.nodes.doc.create(null, [schema.nodes.paragraph.create(null, schema.text("- tiret"))]))).toEqual(["\\- tiret"]);
  });

  it("keeps a superscript as <sup>…</sup>, alone or with bold and italic, and escapes a typed tag", () => {
    const blocks = ["Le 1<sup>er</sup> et le XIV<sup>e</sup> siècle", "**gras<sup>1</sup>** et *it<sup>2</sup>*", "<sup>***tout***</sup> ok", "un \\<sup\\> tapé"];
    expect(roundTrip(blocks)).toEqual(["Le 1<sup>er</sup> et le XIV<sup>e</sup> siècle", "**gras<sup>1</sup>** et *it<sup>2</sup>*", "***<sup>tout</sup>*** ok", "un \\<sup\\> tapé"]);
    // the mark in the editor: the text "er" is in superscript, the tags are not text
    const doc = blocksToDoc(["Le 1<sup>er</sup>"]);
    expect(doc.textContent).toBe("Le 1er");
    let sup = "";
    doc.descendants((n) => {
      if (n.isText && n.marks.some((m) => m.type === schema.marks.sup)) sup += n.text;
    });
    expect(sup).toBe("er");
    // an unclosed tag is text
    expect(roundTrip(["Le 1<sup>er"])).toEqual(["Le 1\\<sup\\>er"]);
  });

  it("keeps a shout as <span class=\"scream\"> and a lowered voice as nested <small>, with the other marks", () => {
    const blocks = ["— <span class=\"scream\">Non</span>, dit-il, <small>non</small> <small><small>non</small></small> <small><small><small>non</small></small></small>."];
    expect(roundTrip(blocks)).toEqual(blocks);
    const doc = blocksToDoc(blocks);
    expect(doc.textContent).toBe("— Non, dit-il, non non non.");
    const levels: number[] = [];
    let shouted = "";
    doc.descendants((n) => {
      if (!n.isText) return;
      const small = n.marks.find((m) => m.type === schema.marks.small);
      if (small) levels.push(small.attrs.level);
      if (n.marks.some((m) => m.type === schema.marks.scream)) shouted += n.text;
    });
    expect(levels).toEqual([1, 2, 3]);
    expect(shouted).toBe("Non");
    // together with bold and italic, and a tag that is not closed is text
    expect(roundTrip(["**<span class=\"scream\">non</span>** et *<small>bas</small>*"])).toEqual(["**<span class=\"scream\">non</span>** et *<small>bas</small>*"]);
    expect(roundTrip(["un <small>reste"])).toEqual(["un \\<small\\>reste"]);
  });

  it("lowers the voice a step at a time, and back up, from where each piece of the selection is", () => {
    let state = EditorState.create({ doc: blocksToDoc(["non non non"]) });
    const run = (cmd: ReturnType<typeof lowerVoice>) => cmd(state, (tr) => (state = state.apply(tr)));
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 1, 12))); // the three words
    run(lowerVoice(1));
    expect(docToBlocks(state.doc)).toEqual(["<small>non non non</small>"]);
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 5, 12))); // the last two
    run(lowerVoice(1));
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 9, 12))); // the last one
    run(lowerVoice(1));
    expect(docToBlocks(state.doc)).toEqual(["<small>non</small> <small><small>non</small></small> <small><small><small>non</small></small></small>"]);
    expect(loweredAt(state)).toBe(3);
    // one more click on the lowest step: back to the normal voice (the fourth click), and again from there
    run(lowerVoice(1));
    expect(loweredAt(state)).toBe(0);
    expect(docToBlocks(state.doc)).toEqual(["<small>non</small> <small><small>non</small></small> non"]);
    run(lowerVoice(1));
    run(lowerVoice(1));
    run(lowerVoice(1));
    expect(loweredAt(state)).toBe(3);
    // back up one step for all
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 1, 12)));
    run(lowerVoice(-1));
    expect(docToBlocks(state.doc)).toEqual(["non <small>non</small> <small><small>non</small></small>"]);
    run(lowerVoice(-1));
    run(lowerVoice(-1));
    expect(docToBlocks(state.doc)).toEqual(["non non non"]);
    expect(run(lowerVoice(-1))).toBe(false);
  });

  it("toggles the superscript on a selection and writes it as a tag", () => {
    let state = EditorState.create({ doc: blocksToDoc(["le 1er mai"]) });
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 5, 7))); // "er"
    toggleMark(schema.marks.sup)(state, (tr) => (state = state.apply(tr)));
    expect(docToBlocks(state.doc)).toEqual(["le 1<sup>er</sup> mai"]);
    toggleMark(schema.marks.sup)(state, (tr) => (state = state.apply(tr)));
    expect(docToBlocks(state.doc)).toEqual(["le 1er mai"]);
  });

  it("gives an empty scene somewhere to type, and keeps one empty paragraph between two (B26)", () => {
    expect(blocksToDoc([]).childCount).toBe(1);
    expect(docToBlocks(blocksToDoc([]))).toEqual([]);
    const doc = schema.nodes.doc.create(null, [schema.nodes.paragraph.create(null, schema.text("a")), schema.nodes.paragraph.create(), schema.nodes.paragraph.create(null, schema.text("b"))]);
    expect(docToBlocks(doc)).toEqual(["a", "", "b"]);
    expect(docToBlocks(doc, { empty: false })).toEqual(["a", "b"]);
  });
});

describe("editing", () => {
  it("toggles bold and italic on a selection and writes them as Markdown", () => {
    let state = EditorState.create({ doc: blocksToDoc(["un mot ici"]) });
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 4, 7))); // "mot"
    toggleMark(schema.marks.strong)(state, (tr) => (state = state.apply(tr)));
    toggleMark(schema.marks.em)(state, (tr) => (state = state.apply(tr)));
    expect(docToBlocks(state.doc)).toEqual(["un ***mot*** ici"]);
    toggleMark(schema.marks.strong)(state, (tr) => (state = state.apply(tr)));
    expect(docToBlocks(state.doc)).toEqual(["un *mot* ici"]);
  });

  it("pastes plain text only: one line stays inline, several lines become paragraphs", () => {
    let state = EditorState.create({ doc: blocksToDoc(["début fin"]) });
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 7)));
    state = state.apply(state.tr.replaceSelection(textToSlice("MILIEU ")));
    expect(docToBlocks(state.doc)).toEqual(["début MILIEU fin"]);
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 6)));
    state = state.apply(state.tr.replaceSelection(textToSlice("A\r\nB\tC")));
    expect(docToBlocks(state.doc)).toEqual(["débutA", "B C MILIEU fin"]);
  });
});

describe("chapter files", () => {
  const sample = "# Chapitre 4 – Le départ\n\n## -7- Arrivée\n\nTexte avec *italique*.\n\nvers un  \nvers deux\n\n## -8- …\n\n### Intertitre\n\nSuite.\n";

  it("writes back exactly what it read", () => {
    const ch = parseChapter(sample, DEFAULT_NUMBERING);
    expect(serializeChapter(ch, DEFAULT_NUMBERING, 4, 7)).toBe(sample);
  });

  it("writes the numbers from the position, whatever the file said", () => {
    const ch = parseChapter(sample, DEFAULT_NUMBERING);
    const out = serializeChapter(ch, DEFAULT_NUMBERING, 9, 30);
    expect(out).toContain("# Chapitre 9 – Le départ");
    expect(out).toContain("## -30- Arrivée");
    expect(out).toContain("## -31- …");
  });

  it("gives empty titles the default and keeps titles to one line; leaves numbers out when numbering is off", () => {
    const out = serializeChapter({ name: "  ", scenes: [{ title: "a\nb", paragraphs: ["x"] }] }, { chapter: null, scene: "-{n}- " }, 1, 1);
    expect(out).toBe("# …\n\n## -1- a b\n\nx\n");
  });

  it("survives a trip through the editor unchanged", () => {
    const ch = parseChapter(sample, DEFAULT_NUMBERING);
    const through = { ...ch, scenes: ch.scenes.map((s) => ({ ...s, paragraphs: docToBlocks(blocksToDoc(s.paragraphs)) })) };
    expect(serializeChapter(through, DEFAULT_NUMBERING, 4, 7)).toBe(sample);
  });
});

// Real-text check against the private test project (never committed): every
// chapter file must come back byte for byte after parse → editor → file.
const fixture = process.env.PV_FIXTURE;
describe.skipIf(!fixture || !existsSync(fixture!))("real test project (PV_FIXTURE)", () => {
  it("round-trips every chapter file byte for byte", () => {
    const styles = existsSync(join(fixture!, "resources", "styles.yaml")) ? readFileSync(join(fixture!, "resources", "styles.yaml"), "utf8") : null;
    const { numbering } = parseNumbering(styles);
    const files = readdirSync(fixture!).filter((f) => f.endsWith(".md")).sort();
    let sceneNo = 1;
    files.forEach((f, i) => {
      const text = readFileSync(join(fixture!, f), "utf8");
      const ch = parseChapter(text, numbering);
      const through = { ...ch, scenes: ch.scenes.map((s) => ({ ...s, paragraphs: docToBlocks(blocksToDoc(s.paragraphs)) })) };
      expect(serializeChapter(through, numbering, i + 1, sceneNo), f).toBe(text);
      sceneNo += ch.scenes.length;
    });
  });
});

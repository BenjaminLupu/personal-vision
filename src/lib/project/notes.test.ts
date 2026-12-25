import { describe, expect, it } from "vitest";
import { EditorState } from "prosemirror-state";
import { signsOf, type Chapter } from "$lib/stores/document.svelte";
import { makeMatcher, makeReplacer, searchChapters } from "$lib/search/engine";
import { replaceInScene } from "$lib/search/replace";
import { blocksToDoc, docToBlocks } from "$lib/editor/convert";
import { positionIn } from "$lib/editor/positions";
import { schema } from "$lib/editor/schema";
import { parseInline, plainText } from "./inline";
import { parseChapter } from "./markdown";
import { serializeChapter } from "./serialize";
import { callLabels, newLabel, relabel, splitNotes, withNotesForCalls, withoutCall } from "./notes";
import { planStructure, type Plan } from "./plan";
import { DEFAULT_NUMBERING } from "./styles";

const FILE = [
  "# Chapitre 1 – Titre",
  "",
  "## -1- Une",
  "",
  "Il partit[^a] sans un mot[^b].",
  "",
  "[^a]: Une note *simple*.",
  "",
  "[^b]: Premier paragraphe  ",
  "    sur deux lignes.",
  "",
  "    Second paragraphe.",
  "",
  "## -2- Deux",
  "",
  "Fin.",
  ""
].join("\n");

describe("the call of a footnote in a paragraph", () => {
  it("is a span of its own with no text", () => {
    expect(parseInline("a[^x1]b")).toEqual([{ text: "a" }, { text: "", note: "x1" }, { text: "b" }].map((s) => expect.objectContaining(s)));
    expect(plainText("a[^x1]b")).toBe("ab");
  });

  it("is plain text when escaped, when unfinished or when notes are turned off", () => {
    expect(plainText("a\\[^x]b")).toBe("a[^x]b");
    expect(plainText("a[^x b")).toBe("a[^x b");
    expect(parseInline("a[^x]", { notes: false }).some((s) => s.note)).toBe(false);
  });

  it("is found with its label, in reading order", () => {
    expect(callLabels(["un[^a] deux[^b]", "trois[^c]"])).toEqual(["a", "b", "c"]);
  });
});

describe("the notes of a chapter file", () => {
  const parsed = parseChapter(FILE, DEFAULT_NUMBERING);

  it("belong to the scene that holds their definition, with several paragraphs and a hard break", () => {
    expect(parsed.scenes[0].paragraphs).toEqual(["Il partit[^a] sans un mot[^b]."]);
    expect(parsed.scenes[0].notes).toEqual([
      { label: "a", paragraphs: ["Une note *simple*."] },
      { label: "b", paragraphs: ["Premier paragraphe\nsur deux lignes.", "Second paragraphe."] }
    ]);
    expect(parsed.scenes[1].notes).toBeUndefined();
  });

  it("are written back as they were read", () => {
    expect(serializeChapter(parsed, DEFAULT_NUMBERING, 1, 1)).toBe(FILE);
  });

  it("get an empty note for a call that has none, which is written as a bare definition", () => {
    const one = parseChapter("# C\n\n## S\n\nTexte[^z].\n", DEFAULT_NUMBERING);
    expect(one.scenes[0].notes).toEqual([{ label: "z", paragraphs: [] }]);
    expect(serializeChapter(one, DEFAULT_NUMBERING, 1, 1)).toContain("[^z]:\n");
  });

  it("do not swallow the text that follows them", () => {
    const text = "# C\n\n## S\n\nTexte[^z].\n\n[^z]: La note.\n\nLa suite du texte.\n";
    const one = parseChapter(text, DEFAULT_NUMBERING);
    expect(one.scenes[0].paragraphs).toEqual(["Texte[^z].", "La suite du texte."]);
    expect(one.scenes[0].notes).toEqual([{ label: "z", paragraphs: ["La note."] }]);
  });
});

describe("labels", () => {
  it("are new, and unlike the ones taken", () => {
    const taken = new Set(["a", "b"]);
    const label = newLabel(taken);
    expect(label).toMatch(/^n[0-9a-z]{4}$/);
    expect(taken.has(label)).toBe(false);
  });

  it("are renamed together in the text and in the notes of a copy", () => {
    const copy = relabel(["un[^a] \\[^a] deux[^b]"], [{ label: "a", paragraphs: ["x"] }], ["a", "b"]);
    const [first, second] = callLabels(copy.paragraphs);
    expect(first).not.toBe("a");
    expect(second).not.toBe("b");
    expect(copy.notes).toEqual([{ label: first, paragraphs: ["x"] }]);
    expect(copy.paragraphs[0]).toContain("\\[^a]"); // an escaped call is text, left alone
  });

  it("go with the text on each side of a cut", () => {
    const notes = withNotesForCalls(["a[^a]", "b[^b]"], [{ label: "a", paragraphs: ["x"] }]);
    const { head, tail } = splitNotes(notes, ["a[^a]"], ["b[^b]"]);
    expect(head.map((n) => n.label)).toEqual(["a"]);
    expect(tail.map((n) => n.label)).toEqual(["b"]);
  });
});

describe("the call of a footnote in the editor", () => {
  it("makes an atom that goes back to the same Markdown", () => {
    const blocks = ["Il partit[^a] sans un mot[^b], *vraiment*[^c].", "[^d]"];
    const doc = blocksToDoc(blocks);
    expect(doc.firstChild!.childCount).toBeGreaterThan(3);
    expect(docToBlocks(doc)).toEqual(blocks);
  });

  it("is only text in the note of a footnote, where calls are not allowed", () => {
    const doc = blocksToDoc(["voir[^a]"], { notes: false });
    expect(doc.textContent).toBe("voir[^a]");
    expect(docToBlocks(doc)).toEqual(["voir\\[^a\\]"]);
  });

  it("takes a position but no character in a search", () => {
    const block = blocksToDoc(["ab[^a]cd"]).firstChild!;
    expect(block.textContent).toBe("abcd");
    expect(block.textBetween(0, block.content.size, "\n", () => "")).toBe("abcd");
    expect(positionIn(block, 2, true)).toBe(2); // the end of "ab" is before the call
    expect(positionIn(block, 2, false)).toBe(3); // the start of "cd" is after it
    expect(positionIn(block, 4, true)).toBe(block.content.size);
  });

  it("is a selectable atom that deleting removes as a whole", () => {
    const doc = blocksToDoc(["a[^a]b"]);
    const state = EditorState.create({ doc });
    const tr = state.tr.delete(2, 3);
    expect(docToBlocks(tr.doc)).toEqual(["ab"]);
    expect(schema.nodes.footnote_ref.isAtom).toBe(true);
  });
});

const chapter = (): Chapter => ({
  id: "c1",
  filename: "01-a.md",
  name: "A",
  unloaded: false,
  mounted: false,
  savedText: "on disk",
  scenes: [
    { id: "s1", title: "Une", paragraphs: ["avant[^a]", "après[^b]"], notes: [{ label: "a", paragraphs: ["Note A"] }, { label: "b", paragraphs: ["Note B"] }] }
  ]
});
const ctx = { numbering: DEFAULT_NUMBERING, real: true, now: new Date(2026, 9, 3, 14, 32) };
const plan = (chapters: Chapter[], op: Parameters<typeof planStructure>[1]) => {
  const p = planStructure(chapters, op, ctx);
  if ("error" in p || "noop" in p) throw new Error(JSON.stringify(p));
  return p as Plan;
};

describe("footnotes in structure operations", () => {
  it("an asterism in the middle of a scene shares the notes between the two parts", () => {
    const p = plan([chapter()], { kind: "insert-asterism", id: "s1", before: ["avant[^a]"], after: ["après[^b]"] });
    const [head, , next] = p.chapters[0].scenes;
    expect(head.notes!.map((n) => n.label)).toEqual(["a"]);
    expect(next.notes!.map((n) => n.label)).toEqual(["b"]);
    const written = p.write[0].text;
    expect(written).toContain("[^a]: Note A");
    expect(written).toContain("[^b]: Note B");
  });

  it("a copy of a scene has labels of its own, and the same text", () => {
    const p = plan([chapter()], { kind: "copy-scene", id: "s1", target: "s1", where: "after" });
    const [original, copy] = p.chapters[0].scenes;
    const labels = callLabels(copy.paragraphs);
    expect(labels).toHaveLength(2);
    expect(labels).not.toContain("a");
    expect(copy.notes!.map((n) => n.label)).toEqual(labels);
    expect(copy.notes!.map((n) => n.paragraphs)).toEqual(original.notes!.map((n) => n.paragraphs));
  });

  it("a scene whose notes have text asks before it goes, and keeps them in the archive", () => {
    const c = chapter();
    c.scenes = [{ id: "s1", title: "Une", paragraphs: [], notes: [{ label: "a", paragraphs: ["Note A"] }] }, ...c.scenes.map((s) => ({ ...s, id: "s2" }))];
    const p = plan([c], { kind: "delete", id: "s1" });
    expect(p.archive[0].text).toContain("[^a]: Note A");
  });
});

describe("keeping the notes in step with the calls", () => {
  it("drops an empty note whose call is gone, keeps one with text, and follows the order of the calls", () => {
    const notes = [
      { label: "gone", paragraphs: [] },
      { label: "kept", paragraphs: ["Du texte."] },
      { label: "b", paragraphs: ["B"] },
      { label: "a", paragraphs: [] }
    ];
    expect(withNotesForCalls(["x[^a] y[^b]", "z[^c]"], notes).map((n) => n.label)).toEqual(["a", "b", "c", "kept"]);
  });

  it("drops a note with text whose call is gone, when the author took the call out", () => {
    const notes = [
      { label: "kept", paragraphs: ["Du texte."] },
      { label: "a", paragraphs: ["A"] }
    ];
    expect(withNotesForCalls(["x[^a]"], notes, false).map((n) => n.label)).toEqual(["a"]);
  });
});

describe("taking a call out of the text", () => {
  it("removes that call only, and leaves an escaped one alone", () => {
    expect(withoutCall(["a[^x]b[^y] \\[^x]"], "x")).toEqual(["ab[^y] \\[^x]"]);
  });
});

describe("footnotes in the counts and the search", () => {
  const scene = { id: "s", title: "S", paragraphs: ["Un mot[^a] et fin."], notes: [{ label: "a", paragraphs: ["Le mot de la note.", "Autre mot."] }, { label: "z", paragraphs: ["mot sans appel"] }] };

  it("counts the text of the notes that have a call, and the digits of their numbers", () => {
    expect(signsOf({ scenes: [scene] })).toBe("Un mot et fin.".length + 1 + "Le mot de la note.".length + "Autre mot.".length);
  });

  it("finds the occurrences in the notes after those of the scene, and not in a note without a call", () => {
    const hits = searchChapters([{ id: "c", unloaded: false, scenes: [scene] }], makeMatcher("mot", { caseSensitive: false, wholeWord: true, ignoreAccents: true }));
    expect(hits.map((h) => [h.note ?? "text", h.part, h.block, h.start, h.ordinal])).toEqual([
      ["text", 0, 0, 3, 0],
      ["a", 1, 0, 3, 0],
      ["a", 1, 1, 6, 1]
    ]);
  });

  it("replaces inside a note, where a call is only text", () => {
    const run = makeReplacer("mot", { caseSensitive: false, wholeWord: false, ignoreAccents: true }, "terme");
    expect(replaceInScene(["Le mot de la note."], run!, undefined, false)).toEqual({ paragraphs: ["Le terme de la note."], count: 1 });
  });
});

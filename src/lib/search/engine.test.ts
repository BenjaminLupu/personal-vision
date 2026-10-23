import { describe, expect, it } from "vitest";
import { blockText, makeMatcher, searchChapters, type SearchOptions } from "./engine";

const NB = String.fromCharCode(0xa0); // a no-break space
const NNB = String.fromCharCode(0x202f); // a narrow no-break space
const base: SearchOptions = { caseSensitive: false, wholeWord: false, ignoreAccents: false };
const find = (query: string, text: string, o: Partial<SearchOptions> = {}) => {
  const matcher = makeMatcher(query, { ...base, ...o });
  return matcher ? matcher(text) : null;
};

describe("matching", () => {
  it("takes the ligatures for the two letters they hold, in the query and in the text", () => {
    expect(find("coeur", "Son cœur bat. Le coeur aussi.")).toEqual([[4, 8], [17, 22]]);
    expect(find("cœur", "Son cœur bat. Le coeur aussi.")).toEqual([[4, 8], [17, 22]]);
    expect(find("oeuvre", "Une ŒUVRE")).toEqual([[4, 9]]);
    expect(find("Œuvre", "Une oeuvre", { caseSensitive: true })).toEqual([]);
    expect(find("æ", "cæcum")).toEqual([[1, 2]]);
    expect(find("coeur", "Son cœur", { ignoreAccents: true, wholeWord: true })).toEqual([[4, 8]]);
  });

  it("finds every occurrence, ignoring the case unless asked", () => {
    expect(find("mer", "La mer, la Mer, la MER.")).toEqual([[3, 6], [11, 14], [19, 22]]);
    expect(find("mer", "La mer, la Mer, la MER.", { caseSensitive: true })).toEqual([[3, 6]]);
  });

  it("takes the query literally: no character has a special meaning", () => {
    expect(find("a.c", "a.c abc")).toEqual([[0, 3]]);
    expect(find("(", "(")).toEqual([[0, 1]]);
    expect(find("a*", "baab a*")).toEqual([[5, 7]]);
    expect(find("[x]", "un [x] et x")).toEqual([[3, 6]]);
    expect(find("\\d", "1 \\d")).toEqual([[2, 4]]);
  });

  it("an apostrophe of the keyboard finds the typographic one of the text, and the other way round", () => {
    expect(find("qu'elle", "Qu’elle dit que qu'elle vient.")).toEqual([[0, 7], [16, 23]]);
    expect(find("qu’elle", "Qu’elle dit que qu'elle vient.")).toEqual([[0, 7], [16, 23]]);
    expect(find("qu'elle", "Qu’elle", { caseSensitive: true })).toEqual([]); // (the case still counts)
    expect(find("l'été", "L’ete d’avant", { ignoreAccents: true })).toEqual([[0, 5]]);
    expect(find("qu'elle", "Qu’elle", { wholeWord: true })).toEqual([[0, 7]]);
  });

  it("a space of the keyboard finds the no-break spaces of the text (before « ? » and « : »), and the other way round", () => {
    expect(find("tranquilles ?", `Il dit tranquilles${NB}? Et tranquilles${NNB}? Et tranquilles ?`)).toEqual([[7, 20], [24, 37], [41, 54]]);
    expect(find(`tranquilles${NB}?`, "tranquilles ?")).toEqual([[0, 13]]);
    expect(find("dit : non", `Il dit${NB}: non`)).toEqual([[3, 12]]);
    expect(find("a b", "a  b")).toEqual([]); // (one space is one space)
    expect(find("mot ?", "motif ?", { wholeWord: true })).toEqual([]);
  });

  it("an empty query is no search", () => {
    expect(makeMatcher("", base)).toBeNull();
  });

  it("whole word: not inside another word, accents and apostrophes count as boundaries as they should", () => {
    expect(find("mer", "mer, mère, merci, la mer", { wholeWord: true })).toEqual([[0, 3], [21, 24]]);
    expect(find("jeu", "l’enjeu, le jeu", { wholeWord: true })).toEqual([[12, 15]]);
    expect(find("l", "l’air", { wholeWord: true })).toEqual([[0, 1]]);
  });

  it("ignores accents on both sides and gives ranges in the original text", () => {
    expect(find("ete", "Un été très été", { ignoreAccents: true })).toEqual([[3, 6], [12, 15]]);
    expect(find("été", "ete et été", { ignoreAccents: true })).toEqual([[0, 3], [7, 10]]);
    expect(find("été", "ete et été")).toEqual([[7, 10]]);
  });

  it("ignores accents also when they are written as separate marks", () => {
    const text = "e\u0301te\u0301 et"; // "été" in decomposed form
    expect(find("ete", text, { ignoreAccents: true })).toEqual([[0, 5]]);
  });

});

describe("what is searched", () => {
  it("is the text as the reader sees it, without the Markdown marks", () => {
    expect(blockText("Un *mot* et **deux** \* étoile")).toBe("Un mot et deux * étoile");
    expect(blockText("### Un intertitre")).toBe("Un intertitre");
    expect(blockText("ligne un\nligne deux")).toBe("ligne un\nligne deux");
  });

  it("covers every loaded chapter and scene in reading order, with a position inside each scene", () => {
    const chapters = [
      { id: "c1", unloaded: false, scenes: [{ id: "s1", paragraphs: ["un chat", "pas de bête", "chat et chat"] }, { id: "s2", paragraphs: ["rien"] }] },
      { id: "c2", unloaded: true, scenes: [] },
      { id: "c3", unloaded: false, scenes: [{ id: "s3", paragraphs: ["le *chat*"] }] }
    ];
    const hits = searchChapters(chapters, makeMatcher("chat", base));
    expect(hits.map((h) => [h.sceneId, h.ordinal, h.block, h.start])).toEqual([
      ["s1", 0, 0, 3],
      ["s1", 1, 2, 0],
      ["s1", 2, 2, 8],
      ["s3", 0, 0, 3]
    ]);
    expect(searchChapters(chapters, null)).toEqual([]);
  });
});

import { makeReplacer } from "./engine";
import { replaceInBlock, replaceInScene } from "./replace";

describe("what replaces an occurrence", () => {
  it("is the text as typed: nothing in it has a special meaning", () => {
    const replacer = makeReplacer("a", base, "$&$1$$")!;
    expect(replacer("a").map((r) => r.text)).toEqual(["$&$1$$"]);
    expect(makeReplacer("", base, "x")).toBeNull();
  });
});

describe("replacing in a scene", () => {
  const replacer = (q: string, t: string, o: Partial<SearchOptions> = {}) => makeReplacer(q, { ...base, ...o }, t)!;

  it("keeps the emphasis of the text it replaces, and the Markdown around it", () => {
    expect(replaceInBlock("Un *chat* noir, un chat.", replacer("chat", "chien")("Un chat noir, un chat."))).toEqual(["Un *chien* noir, un chien."]);
    expect(replaceInBlock("**chat** et chat", replacer("chat", "chien")("chat et chat"))).toEqual(["**chien** et chien"]);
  });

  it("replaces everywhere, counting what it replaced", () => {
    const r = replaceInScene(["un chat", "rien", "chat chat"], replacer("chat", "chien"));
    expect(r).toEqual({ paragraphs: ["un chien", "rien", "chien chien"], count: 3 });
  });

  it("replaces only the occurrence asked for", () => {
    const r = replaceInScene(["chat chat", "chat"], replacer("chat", "chien"), { block: 0, start: 5 });
    expect(r).toEqual({ paragraphs: ["chat chien", "chat"], count: 1 });
  });

  it("can replace with nothing, and drops a block that is left empty", () => {
    expect(replaceInScene(["a", "bab"], replacer("a", ""))).toEqual({ paragraphs: ["bb"], count: 2 });
  });

  it("writes characters that are special in Markdown so that they stay text", () => {
    expect(replaceInScene(["un mot"], replacer("mot", "*x*"))).toEqual({ paragraphs: ["un \\*x\\*"], count: 1 });
  });

  it("leaves a block alone when nothing matches, hard breaks included", () => {
    expect(replaceInScene(["ligne un\nligne deux"], replacer("deux", "trois"))).toEqual({ paragraphs: ["ligne un\nligne trois"], count: 1 });
    expect(replaceInScene(["ligne un\nligne deux"], replacer("zzz", "x"))).toEqual({ paragraphs: ["ligne un\nligne deux"], count: 0 });
  });
});

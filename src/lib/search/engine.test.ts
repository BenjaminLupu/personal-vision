import { describe, expect, it } from "vitest";
import { blockText, makeMatcher, searchChapters, type SearchOptions } from "./engine";

const base: SearchOptions = { caseSensitive: false, wholeWord: false, regex: false, ignoreAccents: false };
const find = (query: string, text: string, o: Partial<SearchOptions> = {}) => {
  const { matcher } = makeMatcher(query, { ...base, ...o });
  return matcher ? matcher(text) : null;
};

describe("matching", () => {
  it("finds every occurrence, ignoring the case unless asked", () => {
    expect(find("mer", "La mer, la Mer, la MER.")).toEqual([[3, 6], [11, 14], [19, 22]]);
    expect(find("mer", "La mer, la Mer, la MER.", { caseSensitive: true })).toEqual([[3, 6]]);
  });

  it("takes the query literally unless it is a regular expression", () => {
    expect(find("a.c", "a.c abc")).toEqual([[0, 3]]);
    expect(find("a.c", "a.c abc", { regex: true })).toEqual([[0, 3], [4, 7]]);
    expect(find("(", "(")).toEqual([[0, 1]]);
  });

  it("reports a regular expression that cannot be read, and an empty query as no search", () => {
    expect(makeMatcher("(", { ...base, regex: true }).error).toBeTruthy();
    expect(makeMatcher("", base).matcher).toBeNull();
    expect(makeMatcher("", base).error).toBeUndefined();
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

  it("never loops on a pattern that matches nothing", () => {
    expect(find("a*", "bbb", { regex: true })).toEqual([]);
    expect(find("a*", "baab", { regex: true })).toEqual([[1, 3]]);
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
    const { matcher } = makeMatcher("chat", base);
    const hits = searchChapters(chapters, matcher);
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

const replacing = (query: string, template: string, text: string, o: Partial<SearchOptions> = {}) => {
  const { replacer } = makeReplacer(query, { ...base, ...o }, template);
  return replacer ? replacer(text).map((r) => r.text) : null;
};

describe("what replaces an occurrence", () => {
  it("is the text as typed, unless the search is a regular expression", () => {
    expect(replacing("a", "$&$&", "a")).toEqual(["$&$&"]);
    expect(replacing("(a)(b)?", "[$1|$2|$&|$$|$3]", "a", { regex: true })).toEqual(["[a||a|$|$3]"]);
    expect(replacing("(?<x>\\w+)", "<$<x>>", "mot", { regex: true })).toEqual(["<mot>"]);
  });

  it("gives the groups and the match with their accents even when accents are ignored", () => {
    expect(replacing("(e)te", "$1-$&", "été", { regex: true, ignoreAccents: true })).toEqual(["é-été"]);
  });
});

describe("replacing in a scene", () => {
  const replacer = (q: string, t: string, o: Partial<SearchOptions> = {}) => makeReplacer(q, { ...base, ...o }, t).replacer!;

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

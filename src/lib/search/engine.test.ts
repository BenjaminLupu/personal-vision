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

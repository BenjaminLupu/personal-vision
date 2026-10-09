import { describe, expect, it } from "vitest";
import { DEFAULT_NUMBERING, archiveWords, bareLabel, chapterWord, newChapterSlug, numberingFor, parseNumbering, prefixFor, stylesFor } from "./styles";

describe("the words of the headings of a new project", () => {
  it("are French by default and English for an English project", () => {
    expect(numberingFor("fr")).toEqual(DEFAULT_NUMBERING);
    expect(numberingFor(undefined)).toEqual(DEFAULT_NUMBERING);
    expect(numberingFor("en").chapter).toBe("Chapter {n} – ");
    expect(numberingFor("en-US").chapter).toBe("Chapter {n} – ");
    expect(prefixFor(numberingFor("en").chapter, 3)).toBe("Chapter 3 – ");
  });

  it("are written in the project's styles file, which reads back as the same numbering", () => {
    expect(stylesFor("fr")).toBeNull(); // the defaults are French: nothing to write
    const styles = stylesFor("en");
    expect(styles).not.toBeNull();
    expect(parseNumbering(styles).numbering).toEqual(numberingFor("en"));
  });

  it("name a plain chapter label and a new chapter file in the language of the text", () => {
    expect(chapterWord("en")).toBe("Chapter");
    expect(chapterWord("en-US")).toBe("Chapter");
    expect(chapterWord("fr")).toBe("Chapitre");
    expect(bareLabel("", 2, "Chapter")).toBe("Chapter 2");
    expect(bareLabel("", 2)).toBe("Chapitre 2");
    expect(bareLabel("Chapter 2 – ", 2, "Chapter")).toBe("Chapter 2");
    expect(newChapterSlug("en")).toBe("untitled");
    expect(newChapterSlug("fr")).toBe("sans-titre");
  });

  it("name the files kept in little-darlings in the language of the text", () => {
    expect(archiveWords("fr")).toEqual({ chapter: "chapitre", scene: "scène", raw: "texte brut" });
    expect(archiveWords(undefined)).toEqual({ chapter: "chapitre", scene: "scène", raw: "texte brut" });
    expect(archiveWords("en")).toEqual({ chapter: "chapter", scene: "scene", raw: "raw text" });
  });
});

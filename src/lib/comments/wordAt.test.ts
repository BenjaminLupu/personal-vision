import { describe, expect, it } from "vitest";
import { wordAt } from "./wordAt";

const word = (text: string, offset: number) => {
  const s = wordAt(text, offset);
  return s ? text.slice(s.start, s.end) : null;
};

describe("the word that a comment takes when nothing is selected (as Word)", () => {
  const text = "Il dit non, peut-être l’article.";

  it("is the word when the cursor is inside it", () => {
    expect(word(text, 4)).toBe("dit"); // d|it
    expect(word(text, 15)).toBe("peut-être"); // inside the hyphenated word
    expect(word(text, 22)).toBe("l’article"); // a word with an apostrophe
  });

  it("is the word before when the cursor touches its end, and the word after when it touches its start", () => {
    expect(word(text, 6)).toBe("dit"); // dit|␣non
    expect(word(text, 7)).toBe("non"); // dit␣|non
    expect(word(text, 0)).toBe("Il");
    expect(word(text, 10)).toBe("non"); // non|,
  });

  it("goes to the nearest word when it touches none, the one before first", () => {
    expect(word("un  deux", 3)).toBe("un"); // between two spaces
    expect(word("  deux", 0)).toBe("deux");
    expect(word("Fin. ", 5)).toBe("Fin");
  });

  it("is nothing in a paragraph without a word", () => {
    expect(wordAt("", 0)).toBeNull();
    expect(wordAt(" … ", 1)).toBeNull();
  });
});

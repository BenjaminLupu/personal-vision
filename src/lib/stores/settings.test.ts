import { describe, expect, it } from "vitest";
import { languageOf } from "./settings.svelte";

describe("the language the interface starts in", () => {
  it("is French when the system speaks French, in any of its forms", () => {
    expect(languageOf(["fr"])).toBe("fr");
    expect(languageOf(["fr-FR"])).toBe("fr");
    expect(languageOf(["fr-CA", "en-US"])).toBe("fr");
    expect(languageOf(["FR-be"])).toBe("fr");
  });

  it("is English when the system speaks English, or a language the interface does not have", () => {
    expect(languageOf(["en-US"])).toBe("en");
    expect(languageOf(["en-GB", "fr"])).toBe("en"); // the first language counts
    expect(languageOf(["de-DE"])).toBe("en");
    expect(languageOf(["frisian"])).toBe("en"); // only French, not a language that begins with the same letters
  });

  it("is English when the system gives nothing", () => {
    expect(languageOf(undefined)).toBe("en");
    expect(languageOf([])).toBe("en");
    expect(languageOf([""])).toBe("en");
  });
});

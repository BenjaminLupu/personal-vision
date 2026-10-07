import { afterEach, describe, expect, it } from "vitest";
import { catalogOf, pluralIndex, t, tn } from "./index";
import { settings } from "$lib/stores/settings.svelte";

afterEach(() => (settings.language = "fr"));

describe("the texts of the interface", () => {
  it("are the English of the code in English, with their values filled in", () => {
    settings.language = "en";
    expect(t("Close")).toBe("Close");
    expect(t("Page {page} of {total}", { page: 2, total: 9 })).toBe("Page 2 of 9");
    expect(t("Text {unknown}", { page: 1 })).toBe("Text {unknown}");
  });

  it("are looked up in the catalog of the language chosen", () => {
    settings.language = "fr";
    expect(t("Close")).toBe("Fermer");
  });

  it("French counts 0 and 1 as one, English only 1", () => {
    expect([0, 1, 2].map((n) => pluralIndex("fr", n))).toEqual([0, 0, 1]);
    expect([0, 1, 2].map((n) => pluralIndex("en", n))).toEqual([1, 0, 1]);
    settings.language = "fr";
    expect(tn(0, "{n} change", "{n} changes")).toBe("0 modification");
    expect(tn(3, "{n} change", "{n} changes")).toBe("3 modifications");
    settings.language = "en";
    expect(tn(0, "{n} change", "{n} changes")).toBe("0 changes");
    expect(tn(1, "{n} change", "{n} changes")).toBe("1 change");
  });

  it("a text with no translation stays English in French, and the catalog is read", () => {
    settings.language = "fr";
    expect(t("A text that exists in no catalog")).toBe("A text that exists in no catalog");
    expect(tn(1, "{n} unknown thing", "{n} unknown things")).toBe("1 unknown thing");
    expect(tn(2, "{n} unknown thing", "{n} unknown things")).toBe("2 unknown things");
    expect(catalogOf("fr").size).toBeGreaterThan(200);
    expect(catalogOf("en").size).toBe(0);
  });
});

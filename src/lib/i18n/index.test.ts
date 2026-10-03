import { afterEach, describe, expect, it } from "vitest";
import { catalogOf, pluralIndex, t, tn } from "./index";
import { settings } from "$lib/stores/settings.svelte";

afterEach(() => (settings.language = "fr"));

describe("the texts of the interface", () => {
  it("are the French of the code in French, with their values filled in", () => {
    expect(t("Fermer")).toBe("Fermer");
    expect(t("Page {page} sur {total}", { page: 2, total: 9 })).toBe("Page 2 sur 9");
    expect(t("Texte {inconnu}", { page: 1 })).toBe("Texte {inconnu}");
  });

  it("French counts 0 and 1 as one, English only 1", () => {
    expect([0, 1, 2].map((n) => pluralIndex("fr", n))).toEqual([0, 0, 1]);
    expect([0, 1, 2].map((n) => pluralIndex("en", n))).toEqual([1, 0, 1]);
    expect(tn(0, "{n} modification", "{n} modifications")).toBe("0 modification");
    expect(tn(3, "{n} modification", "{n} modifications")).toBe("3 modifications");
  });

  it("a text with no translation stays French in English, and the catalog is read", () => {
    settings.language = "en";
    expect(t("Un texte qui n’existe dans aucun catalogue")).toBe("Un texte qui n’existe dans aucun catalogue");
    expect(catalogOf("en")).toBeInstanceOf(Map);
  });
});

import { describe, expect, it } from "vitest";
import { needsFile, parseProjectMeta, proofingOf, serializeProjectMeta } from "./meta";

describe("the project's settings", () => {
  it("have the defaults when the file is missing, empty, unreadable or incomplete", () => {
    const defaults = { title: "", chapterTitles: true, partTitles: true, noChapters: false, chapterCounter: false, partCounter: false, sceneCounter: false, countSigns: true, countWords: false, language: "fr", spellcheck: true, frenchTypography: true };
    expect(parseProjectMeta(null)).toEqual(defaults);
    expect(parseProjectMeta("")).toEqual(defaults);
    expect(parseProjectMeta("autre: 1\n")).toEqual(defaults);
    expect(parseProjectMeta("title: [oups\n")).toEqual(defaults);
    expect(parseProjectMeta("title: 12\nchapterTitles: maybe\n")).toEqual(defaults);
    expect(parseProjectMeta("- une\n- liste\n")).toEqual(defaults);
  });

  it("keep a title as typed, whatever it holds", () => {
    for (const title of ["Le Grand Jeu", "Un « titre »: avec deux-points # et guillemets \"x\"", "  espaces  ", "ligne\nsuite", "yes", "123"]) {
      expect(parseProjectMeta(serializeProjectMeta({ title, chapterTitles: true, noChapters: false })).title).toBe(title);
    }
  });

  it("write the part counter option only when it is on", () => {
    expect(serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, partCounter: false })).not.toContain("partCounter");
    const on = serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, partCounter: true });
    expect(on).toContain("partCounter: true");
    expect(parseProjectMeta(on).partCounter).toBe(true);
    expect(serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, partCounter: false }, on)).not.toContain("partCounter");
    expect(needsFile({ title: "", chapterTitles: true, noChapters: false, partCounter: true })).toBe(true);
  });

  it("write the part titles option only when it is off", () => {
    expect(serializeProjectMeta({ title: "T", chapterTitles: true, partTitles: true, noChapters: false })).not.toContain("partTitles");
    const off = serializeProjectMeta({ title: "T", chapterTitles: true, partTitles: false, noChapters: false });
    expect(off).toContain("partTitles: false");
    expect(parseProjectMeta(off).partTitles).toBe(false);
    expect(parseProjectMeta("title: T" + String.fromCharCode(10)).partTitles).toBe(true);
    expect(needsFile({ title: "", chapterTitles: true, partTitles: false, noChapters: false })).toBe(true);
  });

  it("write the chapter titles option only when it is off", () => {
    expect(serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false })).not.toContain("chapterTitles");
    const off = serializeProjectMeta({ title: "T", chapterTitles: false, noChapters: false });
    expect(parseProjectMeta(off)).toEqual({ title: "T", chapterTitles: false, partTitles: true, noChapters: false, chapterCounter: false, partCounter: false, sceneCounter: false, countSigns: true, countWords: false, language: "fr", spellcheck: true, frenchTypography: true });
    expect(parseProjectMeta(serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false }, off)).chapterTitles).toBe(true);
    const none = serializeProjectMeta({ title: "", chapterTitles: true, noChapters: true });
    expect(parseProjectMeta(none).noChapters).toBe(true);
    expect(serializeProjectMeta({ title: "", chapterTitles: true, noChapters: false }, none)).not.toContain("noChapters");
  });

  it("keep the keys it does not know when the file is rewritten", () => {
    const text = serializeProjectMeta({ title: "Nouveau", chapterTitles: true, noChapters: false }, "auteur: Quelqu'un\ntitle: Ancien\n");
    expect(text).toContain("auteur: Quelqu'un");
    expect(parseProjectMeta(text).title).toBe("Nouveau");
  });

  it("choose the signs and the words apart: signs on and words off by default, a key written only when it differs", () => {
    const base = { title: "T", chapterTitles: true, noChapters: false };
    expect(parseProjectMeta("title: T\n")).toMatchObject({ countSigns: true, countWords: false });
    expect(serializeProjectMeta(base)).not.toContain("count");
    const words = serializeProjectMeta({ ...base, countWords: true });
    expect(words).toContain("countWords: true");
    expect(parseProjectMeta(words)).toMatchObject({ countSigns: true, countWords: true });
    const wordsOnly = serializeProjectMeta({ ...base, countSigns: false, countWords: true });
    expect(parseProjectMeta(wordsOnly)).toMatchObject({ countSigns: false, countWords: true });
    const none = serializeProjectMeta({ ...base, countSigns: false });
    expect(parseProjectMeta(none)).toMatchObject({ countSigns: false, countWords: false });
    expect(serializeProjectMeta(base, wordsOnly)).not.toContain("count");
    expect(needsFile({ ...base, title: "", countWords: true })).toBe(true);
    expect(needsFile({ ...base, title: "", countSigns: false })).toBe(true);
    expect(needsFile({ ...base, title: "" })).toBe(false);
  });

  it("write the scene counter option only when it is on, and it is off by default", () => {
    expect(parseProjectMeta("title: T\n").sceneCounter).toBe(false);
    const on = serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, sceneCounter: true });
    expect(on).toContain("sceneCounter: true");
    expect(parseProjectMeta(on).sceneCounter).toBe(true);
    expect(serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, sceneCounter: false }, on)).not.toContain("sceneCounter");
    expect(needsFile({ title: "", chapterTitles: true, noChapters: false, sceneCounter: true })).toBe(true);
  });

  it("write the chapter counter option only when it is on, and it is off by default", () => {
    expect(parseProjectMeta("title: T\n").chapterCounter).toBe(false);
    expect(parseProjectMeta("chapterCounter: yes please\n").chapterCounter).toBe(false);
    const on = serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, chapterCounter: true });
    expect(on).toContain("chapterCounter: true");
    expect(parseProjectMeta(on).chapterCounter).toBe(true);
    expect(serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, chapterCounter: false }, on)).not.toContain("chapterCounter");
  });

  it("write the language of the text only when it is not French, and a project that says nothing is French", () => {
    expect(parseProjectMeta("title: T\n").language).toBe("fr");
    expect(parseProjectMeta("language: de\n").language).toBe("fr"); // a language the application does not have yet
    const en = serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, language: "en" });
    expect(en).toContain("language: en");
    expect(parseProjectMeta(en).language).toBe("en");
    expect(serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, language: "fr" }, en)).not.toContain("language");
    expect(serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, language: "en" }, "title: T\nfoo: bar\n")).toContain("foo: bar");
  });

  it("write spell checking only when it is off, and it is on by default", () => {
    expect(parseProjectMeta("title: T\n").spellcheck).toBe(true);
    expect(parseProjectMeta("spellcheck: maybe\n").spellcheck).toBe(true);
    const off = serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, spellcheck: false });
    expect(off).toContain("spellcheck: false");
    expect(parseProjectMeta(off).spellcheck).toBe(false);
    expect(serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, spellcheck: true }, off)).not.toContain("spellcheck");
  });

  it("write French typography as you type only when it is off, and it is on by default", () => {
    expect(parseProjectMeta("title: T\n").frenchTypography).toBe(true);
    expect(parseProjectMeta("frenchTypography: maybe\n").frenchTypography).toBe(true);
    const off = serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, frenchTypography: false });
    expect(off).toContain("frenchTypography: false");
    expect(parseProjectMeta(off).frenchTypography).toBe(false);
    expect(serializeProjectMeta({ title: "T", chapterTitles: true, noChapters: false, frenchTypography: true }, off)).not.toContain("frenchTypography");
    expect(needsFile({ title: "", chapterTitles: true, noChapters: false, frenchTypography: false })).toBe(true);
  });

  it("know the proofing language of Word for each language of the text", () => {
    expect(proofingOf("fr")).toBe("fr-FR");
    expect(proofingOf("en")).toBe("en-US");
    expect(proofingOf(undefined)).toBe("fr-FR");
  });

  it("need a file only when something differs from the defaults", () => {
    expect(needsFile({ title: "", chapterTitles: true, noChapters: false })).toBe(false);
    expect(needsFile({ title: "T", chapterTitles: true, noChapters: false })).toBe(true);
    expect(needsFile({ title: "", chapterTitles: false, noChapters: false })).toBe(true);
    expect(needsFile({ title: "", chapterTitles: true, noChapters: true })).toBe(true);
    expect(needsFile({ title: "", chapterTitles: true, noChapters: false, language: "en" })).toBe(true);
    expect(needsFile({ title: "", chapterTitles: true, noChapters: false, language: "fr" })).toBe(false);
    expect(needsFile({ title: "", chapterTitles: true, noChapters: false, spellcheck: false })).toBe(true);
    expect(needsFile({ title: "", chapterTitles: true, noChapters: false, chapterCounter: true })).toBe(true);
  });
});

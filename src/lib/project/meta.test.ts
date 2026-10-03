import { describe, expect, it } from "vitest";
import { needsFile, parseProjectMeta, serializeProjectMeta } from "./meta";

describe("the project's settings", () => {
  it("have the defaults when the file is missing, empty, unreadable or incomplete", () => {
    const defaults = { title: "", chapterTitles: true };
    expect(parseProjectMeta(null)).toEqual(defaults);
    expect(parseProjectMeta("")).toEqual(defaults);
    expect(parseProjectMeta("autre: 1\n")).toEqual(defaults);
    expect(parseProjectMeta("title: [oups\n")).toEqual(defaults);
    expect(parseProjectMeta("title: 12\nchapterTitles: maybe\n")).toEqual(defaults);
    expect(parseProjectMeta("- une\n- liste\n")).toEqual(defaults);
  });

  it("keep a title as typed, whatever it holds", () => {
    for (const title of ["Le Grand Jeu", "Un « titre »: avec deux-points # et guillemets \"x\"", "  espaces  ", "ligne\nsuite", "yes", "123"]) {
      expect(parseProjectMeta(serializeProjectMeta({ title, chapterTitles: true })).title).toBe(title);
    }
  });

  it("write the chapter titles option only when it is off", () => {
    expect(serializeProjectMeta({ title: "T", chapterTitles: true })).not.toContain("chapterTitles");
    const off = serializeProjectMeta({ title: "T", chapterTitles: false });
    expect(parseProjectMeta(off)).toEqual({ title: "T", chapterTitles: false });
    expect(parseProjectMeta(serializeProjectMeta({ title: "T", chapterTitles: true }, off)).chapterTitles).toBe(true);
  });

  it("keep the keys it does not know when the file is rewritten", () => {
    const text = serializeProjectMeta({ title: "Nouveau", chapterTitles: true }, "auteur: Quelqu'un\ntitle: Ancien\n");
    expect(text).toContain("auteur: Quelqu'un");
    expect(parseProjectMeta(text).title).toBe("Nouveau");
  });

  it("need a file only when something differs from the defaults", () => {
    expect(needsFile({ title: "", chapterTitles: true })).toBe(false);
    expect(needsFile({ title: "T", chapterTitles: true })).toBe(true);
    expect(needsFile({ title: "", chapterTitles: false })).toBe(true);
  });
});

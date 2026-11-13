import { describe, expect, it } from "vitest";
import { parseChapter } from "$lib/project/markdown";
import { DEFAULT_NUMBERING } from "$lib/project/styles";
import { buildImport, type DocxModel, type DocxPara } from "./docx";
import { guessRole, hasStructure, rowsFromModel, styleMapFromRows } from "./styleRoles";

const run = (text: string) => ({ text, em: false, strong: false });
const para = (text: string, ...styles: string[]): DocxPara => ({ styles, runs: text ? [run(text)] : [] });
const model = (paragraphs: DocxPara[]): DocxModel => {
  const counts = new Map<string, number>();
  for (const p of paragraphs) counts.set(p.styles[0] ?? "Normal", (counts.get(p.styles[0] ?? "Normal") ?? 0) + 1);
  return {
    language: "fr-FR",
    paragraphs,
    notes: {},
    styles: [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: 0, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 }
  };
};

describe("the first guess of the role of a style", () => {
  it("knows Word's own styles, whatever the language they are shown in", () => {
    expect(guessRole(["Title", "Normal"])).toEqual({ role: "title", toCheck: false });
    expect(guessRole(["Titre 1"]).role).toBe("chapter");
    expect(guessRole(["heading 1", "Normal"]).role).toBe("chapter");
    expect(guessRole(["heading 2"]).role).toBe("scene");
    expect(guessRole(["Überschrift 2"]).role).toBe("scene");
  });

  it("knows the usual names of the other roles", () => {
    expect(guessRole(["Prologue"]).role).toBe("unnumbered");
    expect(guessRole(["Partie"]).role).toBe("part");
    expect(guessRole(["Préface"]).role).toBe("sceneless");
    expect(guessRole(["Épigraphe"]).role).toBe("epigraph");
    expect(guessRole(["Chapitre"]).role).toBe("chapter");
    expect(guessRole(["Scène"]).role).toBe("scene");
  });

  it("follows the styles that a style is based on", () => {
    expect(guessRole(["Mon chapitre à moi", "heading 1", "Normal"])).toEqual({ role: "chapter", toCheck: false });
  });

  it("takes the other styles for text, and tells the ones that are not Word's own text styles to check", () => {
    expect(guessRole(["Normal"])).toEqual({ role: "text", toCheck: false });
    expect(guessRole(["Corps de texte", "Normal"])).toEqual({ role: "text", toCheck: false });
    expect(guessRole(["Dialogue", "Normal"])).toEqual({ role: "text", toCheck: true });
    expect(guessRole(["heading 3", "Normal"])).toEqual({ role: "text", toCheck: true });
  });
});

describe("the rows of the window", () => {
  const book = model([
    para("Le livre", "Title", "Normal"),
    para("Le port", "heading 1", "Normal"),
    para("Une scène", "heading 2", "Normal"),
    para("Texte."),
    para("Encore du texte."),
    para("Un intertitre", "Intertitre", "Normal"),
    para("Mon chapitre", "Chapitre libre", "heading 1", "Normal")
  ]);
  const rows = rowsFromModel(book);

  it("list the styles that the document uses, with their guess", () => {
    expect(rows.map((r) => [r.name, r.count, r.role])).toEqual([
      ["Intertitre", 1, "text"],
      ["Normal", 2, "text"],
      ["Chapitre libre", 1, "chapter"],
      ["heading 1", 1, "chapter"],
      ["heading 2", 1, "scene"],
      ["Title", 1, "title"]
    ]);
  });

  it("put the styles to check first", () => {
    expect(rows.filter((r) => r.toCheck).map((r) => r.name)).toEqual(["Intertitre"]);
    expect(rows[0].toCheck).toBe(true);
  });

  it("have a structure when a style is a chapter or a scene, and none when all is text", () => {
    expect(hasStructure(rows)).toBe(true);
    expect(hasStructure(rows.map((r) => ({ ...r, role: "text" as const })))).toBe(false);
    expect(hasStructure(rows.map((r) => ({ ...r, role: r.role === "chapter" || r.role === "scene" ? ("text" as const) : r.role })))).toBe(false);
  });
});

describe("the correspondence that the rows make", () => {
  const book = model([
    para("Le livre", "Title", "Normal"),
    para("Le port", "Chapitre libre", "heading 1", "Normal"),
    para("La nuit", "heading 2", "Normal"),
    para("Il dit non."),
    para("***"),
    para("Il partit."),
    para("Un intertitre", "Intertitre", "Normal"),
    para("Une fin."),
    para("Le dernier", "Chapitre libre", "heading 1", "Normal"),
    para("La fin", "heading 2", "Normal"),
    para("Fin.")
  ]);
  const build = (change?: (rows: ReturnType<typeof rowsFromModel>) => void) => {
    const rows = rowsFromModel(book);
    change?.(rows);
    return buildImport(book, { interfaceLanguage: "fr", styleMap: styleMapFromRows(rows) })!;
  };
  const chapter = (r: ReturnType<typeof build>, i: number) => parseChapter(r.files[i].text, DEFAULT_NUMBERING);

  it("make the book as the guess says", () => {
    const r = build();
    expect(r.projectTitle).toBe("Le livre");
    expect(r.counts).toMatchObject({ chapters: 2, scenes: 3 });
    expect(chapter(r, 0).name).toBe("Le port");
    expect(chapter(r, 0).scenes.map((s) => [s.kind ?? "scene", s.title])).toEqual([["scene", "La nuit"], ["asterism", "*"], ["scene", "…"]]); // (the asterisms are found whatever the style)
    expect(chapter(r, 0).scenes[2].paragraphs).toEqual(["Il partit.", "Un intertitre", "Une fin."]); // (a style to check is text)
  });

  it("give a role to a style that the author chooses", () => {
    const r = build((rows) => {
      rows.find((x) => x.name === "Intertitre")!.role = "scene";
    });
    expect(chapter(r, 0).scenes.map((s) => s.title)).toContain("Un intertitre");
  });

  it("let a style that is text stay text, though it is based on a chapter", () => {
    const r = build((rows) => {
      rows.find((x) => x.name === "Chapitre libre")!.role = "text";
    });
    expect(r.noChapters).toBe(true); // (no chapter any more: the scenes alone)
    expect(r.files.map((f) => f.text).join("\n")).toContain("\nLe port\n"); // (and the title of the chapter is text)
  });

  it("do not apply the known names to a style that the author left out of a role", () => {
    const r = build((rows) => {
      rows.find((x) => x.name === "heading 2")!.role = "text";
    });
    expect(chapter(r, 0).scenes.map((s) => s.title)).not.toContain("La nuit");
    expect(chapter(r, 0).scenes[0].paragraphs).toContain("La nuit");
  });

  it("make the title of a chapter that is on a line of its own, after a chapter that is empty", () => {
    const b = model([
      para("", "Chapitre", "Titre1", "Normal"),
      para("Le grand départ", "Intitulé", "Normal"),
      para("Texte."),
      para("", "Chapitre", "Titre1", "Normal"),
      para("Texte sans titre.")
    ]);
    const rows = rowsFromModel(b);
    rows.find((x) => x.name === "Intitulé")!.role = "chapter-title";
    const r = buildImport(b, { interfaceLanguage: "fr", styleMap: styleMapFromRows(rows) })!;
    expect(r.files.map((f) => parseChapter(f.text, DEFAULT_NUMBERING).name)).toEqual(["Le grand départ", "…"]);
    expect(r.report.titlesJoined).toBe(1);
  });

  it("keep a number that is written in the title of a chapter out of the title (the application numbers by itself)", () => {
    const b = model([para("Chapitre 3 – Le port", "heading 1", "Normal"), para("Texte.")]);
    const r = buildImport(b, { interfaceLanguage: "fr", styleMap: styleMapFromRows(rowsFromModel(b)) })!;
    expect(parseChapter(r.files[0].text, DEFAULT_NUMBERING).name).toBe("Le port");
    expect(r.report.numbersRemoved).toBe(1);
  });
});

import { describe, expect, it } from "vitest";
import { parseChapter } from "$lib/project/markdown";
import { DEFAULT_NUMBERING } from "$lib/project/styles";
import { buildImport, type DocxModel, type DocxPara } from "./docx";
import { DEFAULT_STYLE_MAP, canonicalStyle, parseStyleMap } from "./styleMap";

describe("the names of the styles", () => {
  it("are the same whatever the language Word shows them in", () => {
    expect(canonicalStyle("Titre 2")).toBe("heading 2");
    expect(canonicalStyle("heading 2")).toBe("heading 2");
    expect(canonicalStyle("Heading 2")).toBe("heading 2");
    expect(canonicalStyle("Überschrift 3")).toBe("heading 3");
    expect(canonicalStyle("Título 1")).toBe("heading 1");
    expect(canonicalStyle("Titre")).toBe("title");
    expect(canonicalStyle("Sous-titre")).toBe("subtitle");
    expect(canonicalStyle("  Prologue/Épilogue ")).toBe("prologue/épilogue");
  });
});

describe("a file of correspondence", () => {
  it("names the styles of each role, one or several", () => {
    const { map, problems } = parseStyleMap(['project-title: ["Titre"]', 'chapter: ["Titre 2", "Prologue/Épilogue"]', "scene: Titre 3", 'asterism: ["Astérisque"]'].join("\n"));
    expect(map).toEqual({ title: ["Titre"], chapter: ["Titre 2", "Prologue/Épilogue"], scene: ["Titre 3"], asterism: ["Astérisque"] });
    expect(problems).toEqual([]);
  });

  it("leaves Word's style to a role that it does not mention, unless the file gave that style to another role", () => {
    expect(parseStyleMap('scene: ["Titre 1"]').map).toEqual({ title: ["title"], chapter: [], scene: ["Titre 1"], asterism: [] });
    expect(parseStyleMap('chapter: ["Titre 2"]').map).toEqual({ title: ["title"], chapter: ["Titre 2"], scene: [], asterism: [] });
    expect(parseStyleMap("").map).toEqual(DEFAULT_STYLE_MAP);
  });

  it("tells a word that is not a role, and refuses a style that is two roles or a file that is not YAML", () => {
    expect(parseStyleMap('chapters: ["Titre 2"]').problems).toEqual(["« chapters » n’est pas un rôle (project-title, chapter, chapter-title, scene, asterism, epigraph, unnumbered, sceneless, part)"]);
    expect(() => parseStyleMap('chapter: ["Titre 2"]\nscene: ["heading 2"]')).toThrow(/est à la fois chapter et scene/);
    expect(() => parseStyleMap("chapter: [unclosed")).toThrow(/n’est pas du YAML valide/);
    expect(() => parseStyleMap("- a\n- b")).toThrow(/doit lister des rôles/);
  });
});

const run = (text: string) => ({ text, em: false, strong: false });
const para = (text: string, ...styles: string[]): DocxPara => ({ styles, runs: text ? [run(text)] : [] });
const model = (paragraphs: DocxPara[]): DocxModel => ({
  language: "fr-FR",
  paragraphs,
  notes: {},
  styles: [],
  ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: 0, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 }
});

describe("a book whose chapters are Heading 2 and whose scenes are Heading 3", () => {
  const { map } = parseStyleMap(['project-title: ["Titre"]', 'chapter: ["Titre 2"]', 'scene: ["Titre 3"]', 'asterism: ["Astérisque"]'].join("\n"));
  const book = model([
    para("Note de l’auteur."),
    para("Le livre", "Title", "Normal"),
    para("Avertissements", "heading 3"),
    para("Au lecteur."),
    para("Prologue", "Prologue/Épilogue", "heading 2", "Normal"),
    para("Le duel", "heading 3"),
    para("Ils se battirent."),
    para("", "Astérisque"),
    para("La suite", "heading 3"),
    para("Ils rentrèrent."),
    para("", "Astérisque"),
    para("Après l’astérisque."),
    para("", "heading 2"),
    para("Une autre scène", "heading 3"),
    para("Texte."),
    para("Une réplique mal stylée", "Astérisque"),
    para("Fin.")
  ]);
  const r = buildImport(book, { interfaceLanguage: "fr", styleMap: map })!;
  const chapter = (i: number) => parseChapter(r.files[i].text, DEFAULT_NUMBERING);

  it("makes chapters of the Heading 2 and scenes of the Heading 3, with the text before the first chapter as a raw text", () => {
    expect(r.files.map((f) => f.filename)).toEqual(["01-raw-text.md", "02-prologue.md", "03-untitled.md"]);
    expect(chapter(0).raw).toBe(true);
    expect(chapter(0).scenes[0].paragraphs).toEqual(["Note de l’auteur.", "Avertissements", "Au lecteur."]);
    expect(chapter(1).name).toBe("Prologue");
    expect(chapter(1).scenes.map((s) => [s.kind ?? "scene", s.title])).toEqual([["scene", "Le duel"], ["asterism", "*"], ["scene", "La suite"], ["asterism", "*"], ["scene", "…"]]);
    expect(chapter(2).name).toBe("…");
    expect(chapter(2).scenes[0].paragraphs).toEqual(["Texte.", "Une réplique mal stylée", "Fin."]); // a paragraph of the asterism style with text is text
    expect(r.counts).toEqual({ chapters: 2, scenes: 4, rawTexts: 1, notes: 0 }); // (what follows an asterism is a scene "…", not a raw text)
    expect(r.projectTitle).toBe("Le livre");
    expect(r.notFound).toEqual([]);
  });

  it("numbers the chapters and the scenes through the book", () => {
    expect(r.files[1].text).toContain("# Chapitre 1 – Prologue");
    expect(r.files[1].text).toContain("## -2- La suite");
    expect(r.files[2].text).toContain("# Chapitre 2 – …");
    expect(r.files[2].text).toContain("## -4- Une autre scène");
  });

  it("tells the styles of the file that the document does not have", () => {
    const wrong = parseStyleMap('chapter: ["Titre 2"]\nscene: ["Titre 4"]\nasterism: ["Séparateur"]');
    expect(buildImport(book, { interfaceLanguage: "fr", styleMap: wrong.map })!.notFound).toEqual(["Titre 4", "Séparateur"]);
  });
});

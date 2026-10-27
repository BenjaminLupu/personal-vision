import { describe, expect, it } from "vitest";
import { parseChapter } from "$lib/project/markdown";
import { parseProjectMeta } from "$lib/project/meta";
import { DEFAULT_NUMBERING } from "$lib/project/styles";
import { buildImport, languageOf, stripImportedNumber, tidyRuns, type DocxModel, type DocxPara, type ImportResult } from "./docx";

const run = (text: string, em = false, strong = false) => ({ text, em, strong });
const para = (text: string, ...styles: string[]): DocxPara => ({ styles, runs: text ? [run(text)] : [] });
const model = (paragraphs: DocxPara[], language: string | null = "fr-FR"): DocxModel => ({
  language,
  paragraphs,
  notes: {},
  styles: [],
  ignored: { images: 0, tables: 0, list_paragraphs: 0, toc_paragraphs: 0, comments: 0, footnotes: 0, endnotes: 0, insertions: 0, deletions: 0, headers_and_footers: 0 }
});
const build = (m: DocxModel, options: Partial<Parameters<typeof buildImport>[1]> = {}): ImportResult => buildImport(m, { interfaceLanguage: "fr", ...options })!;
const chapterOf = (r: ImportResult, i: number) => parseChapter(r.files[i].text, DEFAULT_NUMBERING);

describe("importing a Word document by its default styles", () => {
  const r = build(
    model([
      para("Le livre", "Title"),
      para("Chapitre 1 – Le port", "heading 1", "Normal"),
      para("Avant la première scène."),
      para("-1- Arrivée", "heading 2"),
      para("Il arriva."),
      para("", "Normal"),
      para(""),
      para("Il repartit."),
      para("2. Départ", "heading 2"),
      para("Fin."),
      para("Un intertitre", "heading 3"),
      para("III. La mer", "heading 1"),
      para("Texte de la mer.")
    ])
  );

  it("makes the title of the project, the chapters and the scenes, and takes the numbers out of their titles", () => {
    expect(r.projectTitle).toBe("Le livre");
    expect(r.files.map((f) => f.filename)).toEqual(["01-le-port.md", "02-la-mer.md"]);
    const first = chapterOf(r, 0);
    expect(first.name).toBe("Le port");
    expect(first.scenes.map((s) => [s.kind ?? "scene", s.title])).toEqual([["raw", ""], ["scene", "Arrivée"], ["scene", "Départ"]]);
    expect(chapterOf(r, 1).name).toBe("La mer");
  });

  it("puts the text that is not in a scene in a raw text, and keeps one empty paragraph where there were several", () => {
    const first = chapterOf(r, 0);
    expect(first.scenes[0].paragraphs).toEqual(["Avant la première scène."]);
    expect(first.scenes[1].paragraphs).toEqual(["Il arriva.", "", "Il repartit."]);
  });

  it("does not take the other headings for titles: they are text", () => {
    expect(chapterOf(r, 0).scenes[2].paragraphs).toEqual(["Fin.", "Un intertitre"]);
  });

  it("numbers the scenes over the whole book, hides the titles of the chapters and says the language", () => {
    expect(r.files[0].text).toContain("# Chapitre 1 – Le port");
    expect(r.files[0].text).toContain("## -1- Arrivée");
    expect(r.files[1].text).toContain("# Chapitre 2 – La mer");
    expect(parseProjectMeta(r.meta)).toMatchObject({ title: "Le livre", chapterTitles: false, noChapters: false, language: "fr" });
    expect(r.counts).toEqual({ chapters: 2, scenes: 2, rawTexts: 2, notes: 0 }); // (the text of the second chapter is in no scene)
  });
});

describe("a document with scenes but no chapters", () => {
  it("is a project without chapters: one file, the text before the first scene a raw text", () => {
    const r = build(model([para("Avant."), para("Une scène", "heading 2"), para("Texte."), para("Une autre", "heading 2"), para("Suite.")]));
    expect(r.files).toHaveLength(1);
    expect(chapterOf(r, 0).scenes.map((s) => [s.kind ?? "scene", s.title, s.paragraphs])).toEqual([
      ["raw", "", ["Avant."]],
      ["scene", "Une scène", ["Texte."]],
      ["scene", "Une autre", ["Suite."]]
    ]);
    expect(parseProjectMeta(r.meta).noChapters).toBe(true);
  });
});

describe("a document with no structure", () => {
  it("is one raw text, with its bold and italic", () => {
    const r = build(model([{ styles: [], runs: [run("Un "), run("mot", true), run(" fort", false, true)] }, para("Deux.")]));
    expect(r.files.map((f) => f.filename)).toEqual(["01-raw-text.md"]);
    const parsed = chapterOf(r, 0);
    expect(parsed.raw).toBe(true);
    expect(parsed.scenes[0].paragraphs).toEqual(["Un *mot* **fort**", "Deux."]);
    expect(r.counts).toEqual({ chapters: 0, scenes: 0, rawTexts: 1, notes: 0 });
  });

  it("is nothing when there is no text", () => {
    expect(buildImport(model([para(""), para("")]), { interfaceLanguage: "fr" })).toBeNull();
  });
});

describe("text outside any chapter", () => {
  const r = build(model([para("Page de titre."), para("Une scène avant", "heading 2"), para("Son texte."), para("Un chapitre", "heading 1"), para("Dedans.")]));

  it("is a raw text between the files, with the titles of its scenes as text", () => {
    expect(r.files.map((f) => f.filename)).toEqual(["01-raw-text.md", "02-un-chapitre.md"]);
    const lead = chapterOf(r, 0);
    expect(lead.raw).toBe(true);
    expect(lead.scenes[0].paragraphs).toEqual(["Page de titre.", "Une scène avant", "Son texte."]);
  });

  it("does not count as a chapter in the numbering", () => {
    expect(r.files[1].text).toContain("# Chapitre 1 – Un chapitre");
    expect(r.counts.chapters).toBe(1);
  });
});

describe("the styles that mean a role", () => {
  it("count when the style they are based on does", () => {
    const r = build(model([para("Un chapitre", "heading 1"), para("Prologue", "Prologue/Épilogue", "heading 2", "Normal"), para("Texte.")]));
    expect(chapterOf(r, 0).scenes.map((s) => [s.title, s.paragraphs])).toEqual([["Prologue", ["Texte."]]]);
  });

  it("can be chosen: the names of the styles of an author, an asterism being an empty paragraph", () => {
    const styleMap = { title: ["Titre livre"], chapter: ["Titre 2"], scene: ["Titre 3"], asterism: ["Astérisque"] };
    const r = build(
      model([para("Mon roman", "Titre livre"), para("", "Titre 2"), para("Une scène", "Titre 3"), para("Texte."), para("", "Astérisque"), para("Autre", "Titre 3"), para("Une réplique", "Astérisque"), para("Fin.")]),
      { styleMap }
    );
    expect(r.projectTitle).toBe("Mon roman");
    const parsed = chapterOf(r, 0);
    expect(parsed.name).toBe("…");
    expect(parsed.scenes.map((s) => [s.kind ?? "scene", s.title, s.paragraphs])).toEqual([
      ["scene", "Une scène", ["Texte."]],
      ["asterism", "*", []],
      ["scene", "Autre", ["Une réplique", "Fin."]] // a paragraph with text in the style of the asterism is text
    ]);
  });
});

describe("an asterism written as a lone asterisk", () => {
  it("is an asterism whatever its style: no style of its own is needed in Word", () => {
    const r = build(model([para("Un chapitre", "heading 1"), para("Une scène", "heading 2"), para("Texte."), para("*"), para("Suite."), para("* * *"), para("Fin."), para("2 * 3")]));
    const parsed = chapterOf(r, 0);
    expect(parsed.scenes.map((s) => [s.kind ?? "scene", s.paragraphs])).toEqual([
      ["scene", ["Texte."]],
      ["asterism", []],
      ["scene", ["Suite."]],
      ["asterism", []],
      ["scene", ["Fin.", "2 \\* 3"]]
    ]);
    expect(r.report.counts.asterisms).toBe(2);
  });

  it("is not counted as a paragraph of the style it is in", () => {
    const r = build(model([para("Un chapitre", "heading 1"), para("Une scène", "heading 2"), para("*", "Normal"), para("Texte.", "Normal")]));
    expect(r.report.styles.find((s) => s.name === "Normal")?.count).toBe(1);
  });

  it("is what the export writes: a lone asterisk in a paragraph of its own", async () => {
    const { buildExport } = await import("$lib/export/docx");
    const built = buildExport({
      projectTitle: "Le Livre",
      chapters: [{ name: "Départ", scenes: [{ title: "Une", paragraphs: ["Texte."] }, { kind: "asterism", title: "*", paragraphs: [] }, { title: "Deux", paragraphs: ["Suite."] }] }],
      numbering: DEFAULT_NUMBERING,
      chapterTitles: true,
      noChapters: false
    });
    const stars = built.blocks.filter((b) => b.runs.map((x) => x.text).join("") === "*");
    expect(stars).toHaveLength(1);
    // read back with no style for the asterism
    const back = build(model(built.blocks.map((b) => para(b.runs.map((x) => x.text).join(""), b.heading ? (b.heading.kind === "chapter" ? "heading 1" : b.heading.kind === "scene" ? "heading 2" : "title") : "Normal"))));
    expect(chapterOf(back, 0).scenes.map((s) => s.kind ?? "scene")).toEqual(["scene", "asterism", "scene"]);
  });
});

describe("the details of the text", () => {
  it("has no stray space: none doubled, none at either end", () => {
    expect(tidyRuns([run("  un  "), run(" deux ", true), run(" ")]).map((r) => r.text)).toEqual(["un ", "deux"]);
  });

  it("writes three dots as the ellipsis character, in the text and in the titles", () => {
    expect(tidyRuns([run("Il hésite... "), run("puis part....", true)]).map((r) => r.text)).toEqual(["Il hésite… ", "puis part...."]);
    const r = build(model([para("Quoi ?...", "heading 1"), para("Il dit... rien.")]));
    expect(r.files[0].text).toContain("Quoi ?…");
    expect(chapterOf(r, 0).scenes[0].paragraphs).toEqual(["Il dit… rien."]);
  });

  it("gives a no-break space to the guillemets and to the dash of a line of dialogue", () => {
    const nb = " ";
    const text = (runs: ReturnType<typeof run>[]) => tidyRuns(runs).map((r) => r.text).join("");
    expect(text([run("Il dit « Bonjour » puis « non ».")])).toBe(`Il dit «${nb}Bonjour${nb}» puis «${nb}non${nb}».`);
    expect(text([run("— Bonjour, dit-il — et il partit.")])).toBe(`—${nb}Bonjour, dit-il — et il partit.`); // (only the dash that opens the paragraph)
    expect(text([run("«Bonjour»")])).toBe("«Bonjour»"); // (no space: nothing is added)
    expect(text([run("Il dit «"), run(" Bonjour", true), run(" »")])).toBe(`Il dit «${nb}Bonjour${nb}»`);
    expect(text([run("—"), run(" Bonjour", true)])).toBe(`—${nb}Bonjour`);
    expect(text([run("Un mot — un autre")])).toBe("Un mot — un autre");
  });

  it("escapes what means something in Markdown", () => {
    const r = build(model([para("# pas un titre"), para("2 * 3 = 6")]));
    expect(chapterOf(r, 0).scenes[0].paragraphs).toEqual(["\\# pas un titre", "2 \\* 3 = 6"]);
    expect(r.files[0].text).toContain("\\# pas un titre");
  });

  it("takes the number out of a title only when it is a number", () => {
    expect(stripImportedNumber("Chapitre 3 – Le port")).toBe("Le port");
    expect(stripImportedNumber("Chapter IV: The sea")).toBe("The sea");
    expect(stripImportedNumber("Scène 12.")).toBe("");
    expect(stripImportedNumber("-3- Départ")).toBe("Départ");
    expect(stripImportedNumber("3. Départ")).toBe("Départ");
    expect(stripImportedNumber("XII – Départ")).toBe("Départ");
    expect(stripImportedNumber("M. Dupont rentre")).toBe("M. Dupont rentre");
    expect(stripImportedNumber("1914 – La guerre")).toBe("1914 – La guerre");
    expect(stripImportedNumber("Civil. Une vie")).toBe("Civil. Une vie");
  });

  it("takes the language of the document when it is French or English, else the interface's", () => {
    expect(languageOf("en-GB", "fr")).toBe("en");
    expect(languageOf("fr-CA", "en")).toBe("fr");
    expect(languageOf("it-IT", "en")).toBe("en");
    expect(languageOf(null, "fr")).toBe("fr");
  });

  it("writes an English project with its own words", () => {
    const r = build(model([para("A chapter", "heading 1"), para("A scene", "heading 2"), para("Text.")], "en-US"));
    expect(r.language).toBe("en");
    expect(r.files[0].filename).toBe("01-a-chapter.md");
    expect(r.files[0].text).toContain("# Chapter 1 – A chapter");
    expect(r.styles).toContain("Chapter {n}");
  });
});

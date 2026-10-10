import { describe, expect, it } from "vitest";
import { buildExport } from "./docx";
import { conformance, guessRoles, parseRoles, resolveTemplate, serializeRoles, templateName, type TemplateStyle } from "./template";
import { DEFAULT_NUMBERING } from "$lib/project/styles";
import { LIST_MARK } from "$lib/project/paragraphs";

// the styles of the template of the author (“Modèle pour écrire”): the numbers of the chapters and of the scenes are Word's
const style = (id: string, name: string, kind = "paragraph", numbered = false, basedOn: string | null = null): TemplateStyle => ({ id, name, kind, basedOn, numbered });
const MODEL: TemplateStyle[] = [
  style("Normal", "Normal"),
  style("Titre", "Title", "paragraph", false, "Normal"),
  style("Titre1", "heading 1", "paragraph", false, "Normal"),
  style("Titre2", "heading 2", "paragraph", false, "Normal"),
  style("Chapitre", "Chapitre", "paragraph", true, "Titre1"),
  style("Scne", "Scène", "paragraph", true, "Titre2"),
  style("Listepuces", "List Bullet", "paragraph", true, "Normal"),
  style("Notedebasdepage", "footnote text", "paragraph", false, "Normal"),
  style("Appelnotedebasdep", "footnote reference", "character")
];

describe("the roles of the styles of the template", () => {
  it("are guessed from the names: the author's own chapter and scene styles, and the built-in ones", () => {
    expect(guessRoles(MODEL)).toEqual({
      title: "Title",
      chapter: "Chapitre", // (its title is written in the same paragraph: the style gives the number, Word puts the text after it)
      scene: "Scène",
      text: "Normal",
      bullet: "List Bullet",
      "footnote-text": "footnote text",
      "footnote-reference": "footnote reference"
    });
    // a template of Word's built-in styles only: the headings are the chapter and the scene
    const plain = [style("Normal", "Normal"), style("Titre1", "heading 1"), style("Titre2", "heading 2"), style("Titre", "Title")];
    expect(guessRoles(plain)).toMatchObject({ title: "Title", chapter: "heading 1", scene: "heading 2", text: "Normal" });
    expect(guessRoles(plain)["chapter-title"]).toBeUndefined();
    // "List Bullet" before "List Paragraph", whatever the order of the file
    const lists = [style("Normal", "Normal"), style("Paragraphedeliste", "List Paragraph"), style("Listepuces", "List Bullet", "paragraph", true)];
    expect(guessRoles(lists).bullet).toBe("List Bullet");
  });

  it("are written in the project and read back, with the name of the Word file", () => {
    const text = serializeRoles(guessRoles(MODEL), "Modèle pour écrire.docx");
    expect(templateName(text)).toBe("Modèle pour écrire.docx");
    expect(parseRoles(text)).toEqual(guessRoles(MODEL));
    expect(parseRoles("")).toEqual({});
    expect(() => parseRoles("- a\n- b")).toThrow();
  });

  it("find their styles by id, by name or by the name in the language of Word, and say what is missing", () => {
    const { template, report } = resolveTemplate(MODEL, { title: "Titre", chapter: "Chapitre", "chapter-title": "Titre 1", scene: "Scène", asterism: "Astérisme", bullet: "Liste à puces" });
    expect(template).toMatchObject({ title: "Titre", chapter: "Chapitre", chapterTitle: "Titre1", scene: "Scne", text: "Normal", bullet: "Listepuces", bulletNumbered: true, chapterNumbered: true, sceneNumbered: true });
    expect(template.footnoteText).toBe("FootnoteText"); // (not named: ours is added to the file)
    expect(report.missing).toEqual([{ role: "asterism", wanted: "Astérisme" }]);
    expect(conformance(report)).toHaveLength(1);
  });

  it("note a chapter or scene style that does not number by itself", () => {
    const { report } = resolveTemplate([style("Normal", "Normal"), style("Titre1", "heading 1"), style("Titre2", "heading 2")], { chapter: "Titre 1", scene: "Titre 2" });
    expect(report.notNumbered).toEqual(["chapter", "scene"]);
  });
});

describe("the novel written with the styles of the template", () => {
  const scenes = [
    { title: "La nuit", paragraphs: ["Il dit non.", `${LIST_MARK}une puce`, "### Un intertitre", "Fin."] },
    { title: "…", paragraphs: ["Sans titre."] },
    { kind: "asterism", title: "*", paragraphs: [] }
  ];
  const input = (chapterTitles: boolean, roles: Parameters<typeof resolveTemplate>[1]) => ({
    projectTitle: "Mon roman",
    numbering: DEFAULT_NUMBERING,
    chapterTitles,
    noChapters: false,
    chapters: [
      { name: "Le port", scenes },
      { name: "…", scenes: [{ title: "Là", paragraphs: ["Autre."] }] }
    ],
    template: resolveTemplate(MODEL, roles).template
  });
  const roles = { title: "Titre", chapter: "Chapitre", "chapter-title": "Titre 1", scene: "Scène", text: "Normal", bullet: "List Bullet", "footnote-text": "footnote text", "footnote-reference": "footnote reference" };
  const shape = (doc: ReturnType<typeof buildExport>) => doc.blocks.map((b) => `${b.style}${b.bullet ? "*" : ""}${b.center ? "^" : ""}:${b.runs.map((r) => r.text).join("")}`);

  it("leaves the numbers to Word: the chapter paragraph is empty and its title follows in a paragraph of its own", () => {
    const doc = buildExport(input(true, roles));
    expect(shape(doc)).toEqual([
      "Titre:Mon roman",
      "Chapitre:", // (the number is Word's)
      "Titre1:Le port",
      "Scne:La nuit", // (no "-1- " in front of it)
      "Normal:Il dit non.",
      "Listepuces:une puce", // (the style carries the list)
      "Titre3:" + "Un intertitre", // (no style for the third level in this template: the text style)
      "Normal:Fin.",
      "Scne:", // (a scene without a title: its number alone)
      "Normal:Sans titre.",
      "Normal^:*", // (no style for the asterism: centred text)
      "Chapitre:", // (a chapter without a title: no line after it)
      "Scne:Là",
      "Normal:Autre."
    ].map((l) => l.replace("Titre3:", "Normal:")));
    expect(doc.template).toEqual({ footnoteText: "Notedebasdepage", footnoteReference: "Appelnotedebasdep" });
    // the title of the chapter and of the scene are found again by a proposal, without a number in front
    expect(doc.blocks.find((b) => b.heading?.kind === "chapter")?.heading).toEqual({ kind: "chapter", chapter: 0, prefix: "" });
    expect(doc.blocks.find((b) => b.heading?.kind === "scene")?.heading).toEqual({ kind: "scene", chapter: 0, scene: 0, prefix: "" });
  });

  it("writes no title when the titles of the chapters are hidden, and the title in the chapter paragraph without a style for it", () => {
    expect(shape(buildExport(input(false, roles))).slice(0, 4)).toEqual(["Titre:Mon roman", "Chapitre:", "Scne:La nuit", "Normal:Il dit non."]);
    const { "chapter-title": _gone, ...without } = roles;
    expect(shape(buildExport(input(true, without))).slice(0, 4)).toEqual(["Titre:Mon roman", "Chapitre:Le port", "Scne:La nuit", "Normal:Il dit non."]);
  });

  it("writes the numbers, as the default export does, when the style of the chapter does not number by itself", () => {
    const flat = [style("Normal", "Normal"), style("Titre1", "heading 1"), style("Titre2", "heading 2")];
    const doc = buildExport({ ...input(true, {}), template: resolveTemplate(flat, { chapter: "Titre 1", scene: "Titre 2" }).template });
    expect(shape(doc).slice(0, 3)).toEqual(["Normal:Mon roman", "Titre1:Chapitre 1 – Le port", "Titre2:-1- La nuit"]);
  });

  it("gives a bullet its own list when the style of the bullets does not carry one", () => {
    const plainBullet = [...MODEL.filter((s) => s.id !== "Listepuces"), style("Paragraphedeliste", "List Paragraph", "paragraph", false, "Normal")];
    const doc = buildExport({ ...input(true, {}), template: resolveTemplate(plainBullet, { bullet: "List Paragraph" }).template });
    const bullet = doc.blocks.find((b) => b.bullet)!;
    expect(bullet.style).toBe("Paragraphedeliste");
  });
});

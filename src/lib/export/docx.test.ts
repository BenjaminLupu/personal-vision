import { describe, expect, it } from "vitest";
import { buildExport, runsOf, type ExportInput } from "./docx";
import { DEFAULT_NUMBERING } from "$lib/project/styles";

const novel = (over: Partial<ExportInput> = {}): ExportInput => ({
  projectTitle: "",
  numbering: DEFAULT_NUMBERING,
  chapterTitles: true,
  noChapters: false,
  chapters: [
    {
      name: "L’arrivée",
      scenes: [
        { title: "Le port", paragraphs: ["Un *mot* et du **gras**.", "Deux."] },
        { kind: "asterism", title: "*", paragraphs: [] },
        { title: "La lettre", paragraphs: ["Trois."] }
      ]
    },
    { name: "…", scenes: [{ title: "…", paragraphs: ["Quatre.", "### Un titre libre"] }] }
  ],
  ...over
});

const summary = (input: ExportInput) =>
  buildExport(input).blocks.map((b) => `${b.style}${b.center ? "^c" : ""}${b.pageBreakBefore ? "^p" : ""}:${b.runs.map((r) => r.text).join("")}`);

describe("the exported document", () => {
  it("has a Heading 1 per chapter, without page breaks, Heading 2 per scene, the text as Normal and the asterism centred", () => {
    expect(summary(novel())).toEqual([
      "Heading1:Chapitre 1 – L’arrivée",
      "Heading2:-1- Le port",
      "Normal:Un mot et du gras.",
      "Normal:Deux.",
      "Normal^c:*",
      "Heading2:-2- La lettre",
      "Normal:Trois.",
      "Heading1:Chapitre 2 – …",
      "Heading2:-3- …",
      "Normal:Quatre.",
      "Heading3:Un titre libre"
    ]);
  });

  it("keeps italic and bold, and hard breaks", () => {
    expect(runsOf("Un *mot* et du **gras**.")).toEqual([{ text: "Un " }, { text: "mot", em: true }, { text: " et du " }, { text: "gras", strong: true }, { text: "." }]);
    expect(runsOf("ligne\nsuite")).toEqual([{ text: "ligne" }, { text: "", br: true }, { text: "suite" }]);
    // a superscript is a flag of the run, the tags are not text
    expect(runsOf("Le 1<sup>er</sup> **XIV<sup>e</sup>**")).toEqual([{ text: "Le 1" }, { text: "er", sup: true }, { text: " " }, { text: "XIV", strong: true }, { text: "e", strong: true, sup: true }]);
    // a shout and a lowered voice are flags of the run
    expect(runsOf('— <span class="scream">Non</span>, <small>non</small> <small><small>non</small></small>')).toEqual([
      { text: "— " },
      { text: "Non", scream: true },
      { text: ", " },
      { text: "non", small: 1 },
      { text: " " },
      { text: "non", small: 2 }
    ]);
  });

  it("puts the title first when the project has one, and the first chapter follows it with no page break", () => {
    const out = summary(novel({ projectTitle: "Le Grand Jeu" }));
    expect(out.slice(0, 2)).toEqual(["Title:Le Grand Jeu", "Heading1:Chapitre 1 – L’arrivée"]);
    expect(out.some((l) => l.includes("^p"))).toBe(false);
    expect(buildExport(novel({ projectTitle: "  " })).blocks[0].style).toBe("Heading1"); // a blank title is none
    expect(buildExport(novel({ projectTitle: "Le Grand Jeu" })).title).toBe("Le Grand Jeu");
  });

  it('hidden chapter titles leave only "Chapitre n" in the Heading 1', () => {
    const out = summary(novel({ chapterTitles: false }));
    expect(out).toContain("Heading1:Chapitre 1");
    expect(out).toContain("Heading1:Chapitre 2");
    expect(out.some((l) => l.includes("L’arrivée"))).toBe(false);
  });

  it("without chapters there is no Heading 1: the scenes follow one another", () => {
    const out = summary(novel({ noChapters: true }));
    expect(out.some((l) => l.startsWith("Heading1"))).toBe(false);
    expect(out.some((l) => l.includes("^p"))).toBe(false);
    expect(out.filter((l) => l.startsWith("Heading2"))).toEqual(["Heading2:-1- Le port", "Heading2:-2- La lettre", "Heading2:-3- …"]);
    expect(summary(novel({ noChapters: true, projectTitle: "T" })).slice(0, 2)).toEqual(["Title:T", "Heading2:-1- Le port"]);
  });

  it('a title "…" is exported as it is', () => {
    const out = summary(novel());
    expect(out).toContain("Heading1:Chapitre 2 – …");
    expect(out).toContain("Heading2:-3- …");
  });

  it("follows the numbering of the project, or none", () => {
    const out = summary(novel({ numbering: { chapter: "Partie {n} : ", scene: null } }));
    expect(out[0]).toBe("Heading1:Partie 1 : L’arrivée");
    expect(out[1]).toBe("Heading2:Le port");
    const hidden = summary(novel({ numbering: { chapter: null, scene: null }, chapterTitles: false }));
    expect(hidden[0]).toBe("Heading1:Chapitre 1"); // nothing to take the number from: a plain label
  });

  it("tells Word the language of the text, and calls a plain chapter label by its word in that language", () => {
    expect(buildExport(novel(), "", "fr-FR").language).toBe("fr-FR");
    expect(buildExport(novel(), "", "en-US").language).toBe("en-US");
    const noNumbers = { numbering: { chapter: null, scene: null }, chapterTitles: false } as const;
    expect(buildExport(novel(noNumbers), "", "en-US").blocks[0].runs[0].text).toBe("Chapter 1");
    expect(buildExport(novel(noNumbers), "", "fr-FR").blocks[0].runs[0].text).toBe("Chapitre 1");
  });

  it("numbers the scenes through the whole novel, not chapter by chapter", () => {
    const out = summary(novel());
    expect(out.filter((l) => l.startsWith("Heading2")).map((l) => l.split(":")[1].split(" ")[0])).toEqual(["-1-", "-2-", "-3-"]);
  });

  it("carries the author, without the blanks around it", () => {
    expect(buildExport(novel(), "  Benjamin  ").author).toBe("Benjamin");
    expect(buildExport(novel()).author).toBe("");
  });

  it("writes an empty paragraph (B26) as an empty paragraph", () => {
    const out = summary(novel({ chapters: [{ name: "A", scenes: [{ title: "B", paragraphs: ["Avant", "", "Texte"] }] }] }));
    expect(out).toEqual(["Heading1:Chapitre 1 – A", "Heading2:-1- B", "Normal:Avant", "Normal:", "Normal:Texte"]);
  });

  it("numbers the footnotes through the whole novel and takes their text from the scene that calls them", () => {
    const input = novel({
      chapters: [
        {
          name: "A",
          scenes: [
            { title: "B", paragraphs: ["Un[^a] mot.", "- puce[^b]"], notes: [{ label: "a", paragraphs: ["Texte *un*.", "Suite."] }, { label: "b", paragraphs: [] }] },
            { title: "C", paragraphs: ["Autre[^a]."], notes: [{ label: "a", paragraphs: ["Note de C."] }] }
          ]
        }
      ]
    });
    const doc = buildExport(input);
    const calls = doc.blocks.map((b) => b.runs.filter((r) => r.note).map((r) => r.note));
    expect(calls).toEqual([[], [], [1], [2], [], [3]]); // (the headings have none); a label belongs to its scene: both scenes say "a"
    expect(doc.blocks[2].runs.map((r) => r.text).join("")).toBe("Un mot."); // the call has no text of its own
    expect(doc.notes.map((n) => n.id)).toEqual([1, 2, 3]);
    expect(doc.notes[0].paragraphs).toEqual([[{ text: "Texte " }, { text: "un", em: true }, { text: "." }], [{ text: "Suite." }]]);
    expect(doc.notes[1].paragraphs).toEqual([]); // an empty note is exported empty, as the editor shows it
    expect(doc.notes[2].paragraphs).toEqual([[{ text: "Note de C." }]]);
    expect(buildExport(novel()).notes).toEqual([]);
  });
});

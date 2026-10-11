import { describe, expect, it } from "vitest";
import { neighbourWord } from "./neighbourWord";
import type { ChapterLike } from "$lib/exchange/locate";

const chapters = (): ChapterLike[] => [
  {
    id: "c1",
    name: "Départ",
    filename: "01-depart.md",
    unloaded: false,
    scenes: [
      { id: "s1", title: "Le port", paragraphs: ["Il dit non.", "", "…"] },
      { id: "s2", title: "…", paragraphs: ["", "Fin du jour."] }
    ]
  }
];
const options = { projectTitle: "La mer", chapterTitles: true };

describe("the word that a comment takes where the paragraph has none", () => {
  it("is the last word of the paragraphs before", () => {
    expect(neighbourWord(chapters(), { sceneId: "s1", block: 2 }, options)).toMatchObject({ sceneId: "s1", block: 0, word: "non" });
    expect(neighbourWord(chapters(), { sceneId: "s1", block: 1 }, options)).toMatchObject({ sceneId: "s1", block: 0, word: "non" });
  });

  it("goes up to the title of the scene, then of the chapter, then of the project, and to the scenes before", () => {
    const c = chapters();
    c[0].scenes[0].paragraphs = ["", ""];
    expect(neighbourWord(c, { sceneId: "s1", block: 1 }, options)).toMatchObject({ title: "scene", sceneId: "s1", word: "port" });
    c[0].scenes[0].title = "…";
    expect(neighbourWord(c, { sceneId: "s1", block: 0 }, options)).toMatchObject({ title: "chapter", sceneId: "s1", word: "Départ" });
    c[0].name = "";
    expect(neighbourWord(c, { sceneId: "s1", block: 0 }, options)).toMatchObject({ title: "project", word: "mer" });
    // the first paragraph of the second scene, whose title has no word: back to the scenes before
    expect(neighbourWord(chapters(), { sceneId: "s2", block: 0 }, options)).toMatchObject({ sceneId: "s1", block: 0, word: "non" });
  });

  it("starts from a title that has no word, and takes the word after only when nothing precedes", () => {
    expect(neighbourWord(chapters(), { title: "scene", sceneId: "s2" }, options)).toMatchObject({ sceneId: "s1", block: 0, word: "non" });
    const c = chapters();
    c[0].name = "";
    c[0].scenes[0].title = "…";
    c[0].scenes[0].paragraphs = [""];
    expect(neighbourWord(c, { sceneId: "s1", block: 0 }, { projectTitle: "", chapterTitles: true })).toMatchObject({ sceneId: "s2", block: 1, word: "Fin" });
  });

  it("is nothing when the novel has no word", () => {
    const c: ChapterLike[] = [{ id: "c", name: "", filename: "a.md", unloaded: false, scenes: [{ id: "s", title: "…", paragraphs: [""] }] }];
    expect(neighbourWord(c, { sceneId: "s", block: 0 }, { projectTitle: "", chapterTitles: true })).toBeNull();
  });
});

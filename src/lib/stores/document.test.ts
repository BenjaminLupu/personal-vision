import { describe, expect, it } from "vitest";
import { doc, signsOf, signsOfScene, wordsOf, wordsOfScene, type Chapter } from "./document.svelte";
import { DEFAULT_NUMBERING } from "$lib/project/styles";

const chapter = (n: number, scenes: number): Chapter => ({
  id: `0${n}.md`,
  filename: `0${n}.md`,
  name: `Ch ${n}`,
  unloaded: false,
  mounted: false,
  scenes: Array.from({ length: scenes }, (_, i) => ({ id: `0${n}.md#${i}`, title: `S ${i}`, paragraphs: ["x"] }))
});

let projects = 0;
/** Opens a fresh five-chapter project (a new path each time, so nothing carries over from the previous test). */
function open(onlineOnly: number[] = []) {
  const chapters = [1, 2, 3, 4, 5].map((n) => chapter(n, 2));
  for (const i of onlineOnly) {
    chapters[i].unloaded = true;
    chapters[i].scenes = [];
  }
  doc.loadProject({ path: `p${++projects}`, name: "p", provider: "plain" }, chapters, DEFAULT_NUMBERING);
}

const mounted = () => doc.chapters.map((c) => c.mounted);

describe("positions in the novel", () => {
  it("shows the file being read, following the scroll, and falls back to the cursor's chapter", () => {
    open();
    expect(doc.currentFilename).toBe("01.md");
    doc.readingId = "03.md#1"; // the page is at a scene of chapter 3
    expect(doc.currentFilename).toBe("03.md");
    doc.readingId = "04.md"; // or at a chapter title
    expect(doc.currentFilename).toBe("04.md");
    doc.readingId = null;
    doc.setCurrentScene("02.md#0");
    expect(doc.currentFilename).toBe("02.md");
  });

  it("moves the cursor's position without touching what is mounted", () => {
    open();
    const before = mounted();
    doc.setCurrentScene("02.md#1");
    expect([doc.currentChapterId, doc.currentSceneId]).toEqual(["02.md", "02.md#1"]);
    doc.setCurrentChapter("01.md");
    expect([doc.currentChapterId, doc.currentSceneId]).toEqual(["01.md", "01.md#0"]);
    expect(mounted()).toEqual(before);
  });

  it("numbers chapters from 1 and scenes over the whole novel", () => {
    open();
    expect(doc.chapterNumber("03.md")).toBe(3);
    expect(doc.sceneNumber("03.md#1")).toBe(6);
    expect(doc.firstSceneNumber("04.md")).toBe(7);
  });
});

describe("which chapters are mounted", () => {
  it("starts with the first chapter and its neighbour", () => {
    open();
    expect(mounted()).toEqual([true, true, false, false, false]);
  });

  it("mounts the target and its neighbours on a jump, and drops what is far", () => {
    open();
    doc.goTo("05.md"); // 1 is 4 away: gone; 2 is 3 away: kept
    expect(mounted()).toEqual([false, true, false, true, true]);
  });

  it("does not remove the chapter above the page when moving one chapter on (it would bring it straight back)", () => {
    open();
    doc.goTo("02.md");
    expect(mounted()).toEqual([true, true, true, false, false]);
    doc.goTo("03.md"); // the window is 2, 3, 4 — chapter 1 is only 2 away and stays
    expect(mounted()).toEqual([true, true, true, true, false]);
    doc.goTo("05.md"); // 1 is now 4 away
    expect(mounted()).toEqual([false, true, true, true, true]);
  });

  it("grows towards both ends as the reader scrolls", () => {
    open();
    doc.chapters.forEach((c, i) => (c.mounted = i === 3)); // only chapter 4
    expect(doc.mountPrevious()).toBe(true);
    expect(doc.mountPrevious()).toBe(true);
    expect(doc.mountPrevious()).toBe(true);
    expect(doc.hasUnmountedBefore).toBe(false);
    expect(doc.mountPrevious()).toBe(false);
    expect(doc.hasUnmountedAfter).toBe(true);
    expect(doc.mountNext()).toBe(true);
    expect(doc.hasUnmountedAfter).toBe(false);
    expect(mounted()).toEqual([true, true, true, true, true]);
  });

  it("skips online-only chapters when scrolling back, and cannot visit them", () => {
    open([1]); // chapter 2 is online-only
    doc.goTo("05.md");
    expect(mounted()).toEqual([false, false, false, true, true]);
    expect(doc.mountPrevious()).toBe(true); // chapter 3
    expect(doc.mountPrevious()).toBe(true); // chapter 2 is skipped: chapter 1
    expect(mounted()).toEqual([true, false, true, true, true]);
    expect(doc.hasUnmountedBefore).toBe(false);
    expect(doc.goTo("02.md")).toBeNull();
  });
});

describe("the counts of a scene", () => {
  it("are those of its text, and the chapter is the sum of its scenes", () => {
    const a = { id: "a", title: "Un titre", paragraphs: ["Il dit *non*.", "Deux mots."] };
    const star = { id: "b", kind: "asterism" as const, title: "*", paragraphs: [] };
    const raw = { id: "r", kind: "raw" as const, title: "", paragraphs: ["Un texte brut."] };
    expect(signsOfScene(a)).toBe("Il dit non.".length + "Deux mots.".length);
    expect(wordsOfScene(a)).toBe(3 + 2);
    expect(signsOfScene(star)).toBe(1);
    expect(wordsOfScene(star)).toBe(0);
    expect(signsOfScene(raw)).toBe("Un texte brut.".length);
    expect(wordsOfScene(raw)).toBe(3);
    const scenes = [a, star, raw];
    expect(signsOf({ scenes })).toBe(signsOfScene(a) + 1 + signsOfScene(raw));
    expect(wordsOf({ scenes })).toBe(wordsOfScene(a) + wordsOfScene(raw));
  });

  it("count the digits of the numbers of the footnotes that come before it in the novel", () => {
    const s = { id: "a", title: "Un", paragraphs: ["Ab[^x]"] };
    expect(signsOfScene(s, 0)).toBe(2 + 1);
    expect(signsOfScene(s, 9)).toBe(2 + 2);
  });
});

describe("the words of a chapter", () => {
  it("are the pieces of text between spaces that hold a letter or a digit, on the text of the signs", () => {
    const scenes = [
      { id: "a", title: "Un titre en quatre mots", paragraphs: ["Il dit *non* sans regarder.", "Peut-être l’arbre — là ?", "« Oui »  et non ! 12 fois."] },
      { id: "b", kind: "asterism" as const, title: "*", paragraphs: [] },
      { id: "c", title: "Autre", paragraphs: ["- un item de liste", "**Gras** et fin.", "ligne\nsuite"] }
    ];
    // 5 + 4 (peut-être, l'arbre, là: "—" and "?" alone are none) + 5 (oui, et, non, 12, fois) + 4 (un item de liste) + 3 + 2
    expect(wordsOf({ scenes })).toBe(5 + 3 + 5 + 4 + 3 + 2);
    expect(wordsOf({ scenes: [] })).toBe(0);
    expect(wordsOf({ scenes: [{ id: "e", title: "E", paragraphs: ["", "   ", "—", "…"] }] })).toBe(0);
  });

  it("count the text of the notes that have a call, and not the call itself", () => {
    const scenes = [{ id: "a", title: "Un", paragraphs: ["Deux mots[^x]"], notes: [{ label: "x", paragraphs: ["la note a quatre"] }, { label: "z", paragraphs: ["sans appel"] }] }];
    expect(wordsOf({ scenes })).toBe(2 + 4);
  });

  it("add up to the total of the novel", () => {
    open();
    expect(doc.wordCount).toBe(doc.chapters.reduce((n, c) => n + wordsOf(c), 0));
  });
});

describe("the signs of a chapter", () => {
  it("are those of its paragraphs, spaces included, without the marks of Markdown, titles and numbers", () => {
    const scenes = [
      { id: "a", title: "Un titre", paragraphs: ["Il dit *non*.", "Deux."] },
      { id: "b", kind: "asterism" as const, title: "*", paragraphs: [] },
      { id: "c", title: "Autre", paragraphs: ["**Gras** et fin."] }
    ];
    // (the asterism counts for one sign: the "*" is on the page)
    expect(signsOf({ scenes })).toBe("Il dit non.".length + "Deux.".length + 1 + "Gras et fin.".length);
    expect(signsOf({ scenes: [] })).toBe(0);
  });

  it("count the digits of the numbers of the footnotes, which follow the calls before the chapter", () => {
    const scenes = [{ id: "a", title: "Un", paragraphs: ["Ab[^x]", "Cd[^y]"] }];
    expect(signsOf({ scenes })).toBe(4 + 1 + 1); // notes 1 and 2
    expect(signsOf({ scenes }, 8)).toBe(4 + 1 + 2); // notes 9 and 10
  });

  it("add up to the total of the novel", () => {
    open();
    expect(doc.signCount).toBe(doc.chapters.reduce((n, c) => n + doc.signsOfChapter(c), 0));
  });

  it("the counter option is off by default, and is kept apart from the others", () => {
    open();
    expect(doc.chapterCounter).toBe(false);
    doc.setChapterCounter(true);
    expect(doc.chapterCounter).toBe(true);
    expect(doc.metaDirty).toBe(true);
    doc.reset();
    expect(doc.chapterCounter).toBe(false);
  });
});

describe("the notes of a scene", () => {
  it("go with their call when the text is taken out, and come back with it (undo)", () => {
    open();
    const id = doc.chapters[0].scenes[0].id;
    doc.setSceneBlocks(id, ["Un mot[^a] et un autre[^b]."]);
    doc.setNoteText(id, "a", ["Texte de A."]);
    doc.setNoteText(id, "b", ["Texte de B."]);
    expect(doc.chapters[0].scenes[0].notes?.map((n) => n.label)).toEqual(["a", "b"]);
    // the author deletes the words of the call "a"
    doc.setSceneBlocks(id, ["Un autre[^b]."]);
    expect(doc.chapters[0].scenes[0].notes?.map((n) => n.label)).toEqual(["b"]);
    // undo: the call is back, and its note with its text
    doc.setSceneBlocks(id, ["Un mot[^a] et un autre[^b]."]);
    const notes = doc.chapters[0].scenes[0].notes!;
    expect(notes.map((n) => n.label)).toEqual(["a", "b"]);
    expect(notes[0].paragraphs).toEqual(["Texte de A."]);
    expect(notes[1].paragraphs).toEqual(["Texte de B."]);
  });
});

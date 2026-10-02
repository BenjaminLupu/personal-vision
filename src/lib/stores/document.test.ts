import { describe, expect, it } from "vitest";
import { doc, type Chapter } from "./document.svelte";
import { DEFAULT_NUMBERING } from "$lib/project/styles";

const chapter = (n: number, scenes: number): Chapter => ({
  id: `0${n}.md`,
  filename: `0${n}.md`,
  name: `Ch ${n}`,
  unloaded: false,
  mounted: false,
  scenes: Array.from({ length: scenes }, (_, i) => ({ id: `0${n}.md#${i}`, title: `S ${i}`, collapsed: false, paragraphs: ["x"] }))
});

function open() {
  doc.loadProject({ path: "p", name: "p", provider: "plain" }, [1, 2, 3, 4, 5].map((n) => chapter(n, 2)), DEFAULT_NUMBERING);
}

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
    const mounted = doc.chapters.map((c) => c.mounted);
    doc.setCurrentScene("02.md#1");
    expect([doc.currentChapterId, doc.currentSceneId]).toEqual(["02.md", "02.md#1"]);
    doc.setCurrentChapter("01.md");
    expect([doc.currentChapterId, doc.currentSceneId]).toEqual(["01.md", "01.md#0"]);
    expect(doc.chapters.map((c) => c.mounted)).toEqual(mounted);
  });

  it("mounts the current chapter and one neighbour each side, then grows both ways", () => {
    open();
    doc.goTo("04.md");
    expect(doc.chapters.map((c) => c.mounted)).toEqual([false, false, true, true, true]);
    expect(doc.hasUnmountedBefore).toBe(true);
    expect(doc.mountPrevious()).toBe(true);
    expect(doc.mountPrevious()).toBe(true);
    expect(doc.hasUnmountedBefore).toBe(false);
    expect(doc.mountPrevious()).toBe(false);
    expect(doc.hasUnmountedAfter).toBe(false);
  });

  it("skips online-only chapters when going back or forward", () => {
    open();
    doc.chapters[1].unloaded = true; // chapter 2 is online-only
    doc.goTo("03.md");
    expect(doc.chapters.map((c) => c.mounted)).toEqual([false, false, true, true, false]);
    doc.mountPrevious();
    expect(doc.chapters.map((c) => c.mounted)).toEqual([true, false, true, true, false]);
    expect(doc.goTo("02.md")).toBeNull(); // cannot be visited
  });

  it("numbers chapters from 1 and scenes over the whole novel", () => {
    open();
    expect(doc.chapterNumber("03.md")).toBe(3);
    expect(doc.sceneNumber("03.md#1")).toBe(6);
    expect(doc.firstSceneNumber("04.md")).toBe(7);
  });
});

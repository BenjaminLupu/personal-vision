import { beforeEach, describe, expect, it, vi } from "vitest";
import { EditorState } from "prosemirror-state";

// the backend is replaced by a file held in memory
const disk = vi.hoisted(() => ({ text: null as string | null, writes: 0 }));
vi.mock("$lib/project/api", () => ({
  inTauri: () => true,
  describeError: (e: unknown) => String(e),
  readBookmark: async () => disk.text,
  writeBookmark: async (text: string) => {
    disk.text = text;
    disk.writes++;
  }
}));

import { bookmark } from "$lib/stores/bookmark.svelte";
import { doc, type Chapter } from "$lib/stores/document.svelte";
import { DEFAULT_NUMBERING } from "$lib/project/styles";
import { blocksToDoc } from "$lib/editor/convert";
import { bookmarkRange, reconcileBookmark } from "$lib/editor/bookmarkMarks";
import { SceneMap, diffBlocks } from "$lib/revision/diff";
import { parseBookmark, serializeBookmark } from "./format";

function openProject() {
  const chapter: Chapter = {
    id: "c1",
    filename: "01-depart.md",
    name: "Départ",
    unloaded: false,
    mounted: true,
    scenes: [
      { id: "s1", title: "Le port", paragraphs: ["Le vent tourna avant midi.", "Il dit non sans regarder, et il serra la barre."] },
      { id: "s2", title: "La nuit", paragraphs: ["Le vent tourna."] }
    ]
  };
  doc.loadProject({ path: `p${Math.random()}`, name: "p", provider: "plain" }, [chapter], DEFAULT_NUMBERING);
}

beforeEach(() => {
  const memory = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) });
  disk.text = null;
  disk.writes = 0;
  bookmark.reset();
  openProject();
});

describe("the file of the marker", () => {
  it("is written and read back, and a file that says nothing gives no marker", () => {
    const b = { at: "2026-10-12T08:00:00Z", anchor: { file: "01-depart.md", scene: "-1- Le port", aroundBefore: "regarder, ", text: "", aroundAfter: " et il", paragraph: 1 } };
    expect(parseBookmark(serializeBookmark(b))).toEqual(b);
    expect(parseBookmark(serializeBookmark(null))).toBeNull();
    expect(parseBookmark("")).toBeNull();
    expect(parseBookmark("pas du yaml : [")).toBeNull();
  });
});

describe("the marker", () => {
  it("is put at a place of a scene, found again, kept in the file, and taken off", async () => {
    await bookmark.load(doc.project?.path);
    expect(bookmark.place).toBeNull();
    expect(bookmark.put({ sceneId: "s1", block: 1, offset: 20 })).toBe(true);
    expect(bookmark.place).toEqual({ sceneId: "s1", block: 1, offset: 20 });
    expect(bookmark.wantedIn("s1")).toEqual({ block: 1, offset: 20 });
    expect(bookmark.wantedIn("s2")).toBeNull();
    await bookmark.flush();
    expect(disk.text).toContain("bookmark:");
    // another time, the project reads it again
    const saved = disk.text;
    bookmark.reset();
    await bookmark.load(doc.project?.path);
    expect(bookmark.place).toEqual({ sceneId: "s1", block: 1, offset: 20 });
    expect(disk.text).toBe(saved);
    bookmark.clear();
    await bookmark.flush();
    expect(bookmark.place).toBeNull();
    expect(parseBookmark(disk.text)).toBeNull();
  });

  it("is only one: a new place moves it", async () => {
    await bookmark.load(doc.project?.path);
    bookmark.put({ sceneId: "s1", block: 0, offset: 10 });
    bookmark.put({ sceneId: "s2", block: 0, offset: 5 });
    expect(bookmark.place).toEqual({ sceneId: "s2", block: 0, offset: 5 });
  });

  it("follows its line in the editor, goes when the passage is erased, and comes back with it", async () => {
    await bookmark.load(doc.project?.path);
    bookmark.put({ sceneId: "s1", block: 1, offset: 20 });
    // what the editor holds: the mark on the character before the point
    let state = EditorState.create({ doc: blocksToDoc(doc.findScene("s1")!.paragraphs) });
    const tr = reconcileBookmark(state, bookmark.wantedIn("s1"))!;
    state = state.apply(tr);
    expect(bookmarkRange(state.doc)).toEqual({ block: 1, offset: 20 });
    // the text before it changes: the mark follows, the marker is made again from there
    const typed = state.apply(state.tr.insertText("Alors ", 1)); // (in the first paragraph: the second is not touched)
    expect(bookmarkRange(typed.doc)).toEqual({ block: 1, offset: 20 });
    expect(bookmark.follow("s1", bookmarkRange(typed.doc), true)).toBe(true);
    // the character is erased: the mark is gone, and the marker with it
    const text = state.doc.textBetween(0, state.doc.content.size, "\n");
    expect(text).toContain("Il dit non sans regarder");
    expect(bookmark.follow("s1", null, true)).toBe(false);
    expect(bookmark.place).toBeNull();
    // undone: the mark is back, the marker too
    expect(bookmark.follow("s1", { block: 1, offset: 20 }, false)).toBe(true);
    expect(bookmark.place).toEqual({ sceneId: "s1", block: 1, offset: 20 });
  });

  it("is laid on the text of a revision", () => {
    const base = ["Il dit non sans regarder, et il serra la barre."];
    const proposed = ["Il dit oui sans regarder, et il serra la barre."];
    const layout = new SceneMap(diffBlocks(base, proposed));
    let state = EditorState.create({ doc: blocksToDoc(proposed) });
    state = state.apply(reconcileBookmark(state, { block: 0, offset: 30 }, layout)!);
    // the point of the files, 30 characters in, is 30 characters in the proposal too (the changed word has the same length)
    expect(bookmarkRange(state.doc)).toEqual({ block: 0, offset: 30 });
    // nothing wanted: the mark is taken off
    state = state.apply(reconcileBookmark(state, null)!);
    expect(bookmarkRange(state.doc)).toBeNull();
  });
});

describe("the marker on a title", () => {
  it("is written and read back for the title of a scene and the title of a chapter", () => {
    const scene = { at: "2026-10-12T08:00:00Z", anchor: { file: "01-depart.md", scene: "-2- La nuit", aroundBefore: "", text: "", aroundAfter: "", title: "scene" as const } };
    expect(parseBookmark(serializeBookmark(scene))).toEqual(scene);
    const chapter = { at: "2026-10-12T08:00:00Z", anchor: { file: "01-depart.md", scene: "", aroundBefore: "", text: "", aroundAfter: "", title: "chapter" as const } };
    expect(parseBookmark(serializeBookmark(chapter))).toEqual(chapter);
  });

  it("is put on a scene and on a chapter, kept in the file and found again, and only one at a time", async () => {
    await bookmark.load(doc.project?.path);
    expect(bookmark.putTitle({ kind: "scene", id: "s2" })).toBe(true);
    expect(bookmark.onTitle).toEqual({ kind: "scene", id: "s2" });
    expect(bookmark.place).toBeNull(); // (not in the text)
    expect(bookmark.active).toBe(true);
    expect(bookmark.onScene("s2")).toBe(true);
    expect(bookmark.onScene("s1")).toBe(false);
    await bookmark.flush();
    const saved = disk.text;
    expect(saved).toContain("title: scene");
    bookmark.reset();
    expect(bookmark.active).toBe(false);
    await bookmark.load(doc.project?.path);
    expect(bookmark.onTitle).toEqual({ kind: "scene", id: "s2" });
    // the chapter takes its place
    expect(bookmark.putTitle({ kind: "chapter", id: "c1" })).toBe(true);
    expect(bookmark.onTitle).toEqual({ kind: "chapter", id: "c1" });
    expect(bookmark.onScene("s2")).toBe(false);
    // then a place in the text takes the place of the title
    expect(bookmark.put({ sceneId: "s1", block: 0, offset: 10 })).toBe(true);
    expect(bookmark.onTitle).toBeNull();
    expect(bookmark.place).toEqual({ sceneId: "s1", block: 0, offset: 10 });
    bookmark.clear();
    await bookmark.flush();
    expect(parseBookmark(disk.text)).toBeNull();
  });

  it("follows the title through a rename and a move, and goes when the title goes", async () => {
    await bookmark.load(doc.project?.path);
    bookmark.putTitle({ kind: "scene", id: "s2" });
    doc.setSceneTitle("s2", "La longue nuit");
    expect(bookmark.onTitle).toEqual({ kind: "scene", id: "s2" });
    bookmark.resync(); // (an effect of the store does it in the program)
    await bookmark.flush();
    expect(parseBookmark(disk.text)?.anchor.scene).toBe("-2- La longue nuit");
    // the scene is gone: no marker to go to
    doc.chapters[0].scenes = doc.chapters[0].scenes.filter((s) => s.id !== "s2");
    expect(bookmark.onTitle).toBeNull();
    expect(bookmark.active).toBe(false);
  });
});

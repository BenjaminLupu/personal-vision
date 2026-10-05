import { describe, expect, it } from "vitest";
import { neighbourScene } from "./scenes";

const chapters = [
  { unloaded: false, scenes: [{ id: "a" }, { id: "x1", kind: "asterism" }, { id: "b" }] },
  { unloaded: true, scenes: [] },
  { unloaded: false, scenes: [{ id: "c", collapsed: true }, { id: "d" }] },
  { unloaded: false, scenes: [{ id: "e" }] }
];

describe("the scene the arrow keys lead to", () => {
  it("is the next or the previous scene of the chapter", () => {
    expect(neighbourScene([{ unloaded: false, scenes: [{ id: "a" }, { id: "b" }] }], "a", 1)).toEqual({ chapterIndex: 0, sceneId: "b" });
    expect(neighbourScene([{ unloaded: false, scenes: [{ id: "a" }, { id: "b" }] }], "b", -1)).toEqual({ chapterIndex: 0, sceneId: "a" });
  });

  it("steps over an asterism", () => {
    expect(neighbourScene(chapters, "a", 1)).toEqual({ chapterIndex: 0, sceneId: "b" });
    expect(neighbourScene(chapters, "b", -1)).toEqual({ chapterIndex: 0, sceneId: "a" });
  });

  it("goes on into the next chapter, over a chapter that is only online and a folded scene", () => {
    expect(neighbourScene(chapters, "b", 1)).toEqual({ chapterIndex: 2, sceneId: "d" });
    expect(neighbourScene(chapters, "d", -1)).toEqual({ chapterIndex: 0, sceneId: "b" });
    expect(neighbourScene(chapters, "d", 1)).toEqual({ chapterIndex: 3, sceneId: "e" });
  });

  it("is none at the ends of the novel, or for an unknown scene", () => {
    expect(neighbourScene(chapters, "a", -1)).toBeNull();
    expect(neighbourScene(chapters, "e", 1)).toBeNull();
    expect(neighbourScene(chapters, "nope", 1)).toBeNull();
  });

  it("is none when only asterisms or folded scenes remain", () => {
    expect(neighbourScene([{ unloaded: false, scenes: [{ id: "a" }, { id: "x", kind: "asterism" }, { id: "f", collapsed: true }] }], "a", 1)).toBeNull();
  });
});

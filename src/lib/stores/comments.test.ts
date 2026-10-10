import { beforeEach, describe, expect, it, vi } from "vitest";

// the backend is replaced by a file held in memory
const disk = vi.hoisted(() => ({ text: null as string | null, writes: 0 }));
vi.mock("$lib/project/api", () => ({
  inTauri: () => true,
  describeError: (e: unknown) => String(e),
  readComments: async () => disk.text,
  writeComments: async (text: string) => {
    disk.text = text;
    disk.writes++;
  }
}));

import { comments } from "./comments.svelte";
import { doc, type Chapter } from "./document.svelte";
import { makeAnchor } from "$lib/comments/anchor";
import { DEFAULT_NUMBERING } from "$lib/project/styles";

function openProject() {
  const chapter: Chapter = {
    id: "c1",
    filename: "01-depart.md",
    name: "Départ",
    unloaded: false,
    mounted: true,
    scenes: [
      { id: "s1", title: "Le port", paragraphs: ["Il dit non.", "Elle sourit et part vite."] },
      { id: "s2", title: "La nuit", paragraphs: ["Le vent tourna."] }
    ]
  };
  doc.loadProject({ path: `p${Math.random()}`, name: "p", provider: "plain" }, [chapter], DEFAULT_NUMBERING);
}
const anchorOf = (sceneId: string, block: number, start: number, end: number) => makeAnchor(doc.chapters, { sceneId, block, start, end })!;

beforeEach(() => {
  disk.text = null;
  disk.writes = 0;
  comments.reset();
  openProject();
});

describe("the comments of the project", () => {
  it("starts empty and writes no file until there is a comment", async () => {
    await comments.load();
    expect(comments.list).toEqual([]);
    expect(disk.text).toBeNull();
    comments.add(anchorOf("s1", 0, 0, 2), "Bonjour ?", "Marie");
    await comments.flush();
    expect(disk.text).toContain("Bonjour ?");
    expect(disk.writes).toBe(1);
  });

  it("is a thread: replies, a closed thread takes no answer, and it can be opened again", () => {
    const id = comments.add(anchorOf("s1", 0, 0, 11), "Un tiret ?", "Marie");
    const reply = comments.reply(id, "Oui.", "Paul");
    expect(reply).toBeTruthy();
    expect(comments.get(id)!.replies).toHaveLength(1);
    expect(comments.setDone(id, true, "Paul")).toBe(true);
    expect(comments.get(id)).toMatchObject({ done: true, closed: { by: "Paul" } });
    expect(comments.reply(id, "Encore ?", "Marie")).toBeNull();
    comments.setDone(id, false, "Paul");
    expect(comments.get(id)!.done).toBeUndefined();
    expect(comments.reply(id, "Encore ?", "Marie")).toBeTruthy();
  });

  it("changes the text of a comment or a reply and says it was changed; deletes a reply alone, or a thread whole", () => {
    const id = comments.add(anchorOf("s1", 0, 0, 11), "Un tiret ?", "Marie");
    const reply = comments.reply(id, "Oui.", "Paul")!;
    comments.edit(id, "Un tiret cadratin ?");
    comments.edit(reply, "Oui, vraiment.");
    expect(comments.get(id)!.edited).toBeTruthy();
    expect(comments.get(id)!.replies[0]).toMatchObject({ body: "Oui, vraiment.", edited: expect.any(String) });
    comments.edit(id, "Un tiret cadratin ?"); // (same text: not "changed" again)
    expect(comments.remove(reply)).toBe(true);
    expect(comments.get(id)!.replies).toEqual([]);
    expect(comments.remove(id)).toBe(true);
    expect(comments.list).toEqual([]);
    expect(comments.remove("nope")).toBe(false);
  });

  it("puts a reaction on and takes it off again, for each person", () => {
    const id = comments.add(anchorOf("s1", 0, 0, 11), "Bien vu", "Marie");
    comments.react(id, "👌", "Paul");
    comments.react(id, "👌", "Marie");
    comments.react(id, "🙏", "Paul");
    expect(comments.get(id)!.reactions).toEqual([
      { emoji: "👌", by: "Paul" },
      { emoji: "👌", by: "Marie" },
      { emoji: "🙏", by: "Paul" }
    ]);
    comments.react(id, "👌", "Paul"); // (again: off)
    expect(comments.get(id)!.reactions).toEqual([
      { emoji: "👌", by: "Marie" },
      { emoji: "🙏", by: "Paul" }
    ]);
    const reply = comments.reply(id, "Merci", "Marie")!;
    comments.react(reply, "😆", "Paul");
    expect(comments.get(id)!.replies[0].reactions).toEqual([{ emoji: "😆", by: "Paul" }]);
  });

  it("counts the open comments of a scene, and lists the orphans apart", () => {
    const one = comments.add(anchorOf("s1", 0, 0, 11), "Un", "Marie");
    comments.add(anchorOf("s1", 1, 0, 5), "Deux", "Marie");
    comments.add(anchorOf("s2", 0, 0, 4), "Trois", "Marie");
    expect(comments.openIn("s1")).toBe(2);
    expect(comments.openIn("s2")).toBe(1);
    comments.setDone(one, true, "Marie");
    expect(comments.openIn("s1")).toBe(1);
    // the text of a passage is changed: its comment is an orphan, and is still there
    doc.chapters[0].scenes[1].paragraphs[0] = "Le vent changea.";
    expect(comments.orphans.map((c) => c.body)).toEqual(["Trois"]);
    expect(comments.openIn("s2")).toBe(0);
    expect(comments.list).toHaveLength(3);
  });

  it("is read from the file, and read again when the file changes outside, but not for its own writes", async () => {
    const id = comments.add(anchorOf("s1", 0, 0, 11), "Un", "Marie");
    await comments.flush();
    const written = disk.text!;
    comments.reset();
    await comments.load();
    expect(comments.list.map((c) => c.id)).toEqual([id]);
    // another device wrote a second comment
    comments.reset();
    await comments.load();
    disk.text = written + "";
    await comments.reload();
    expect(comments.list).toHaveLength(1);
    disk.text = written.replace("Un", "Un (changé)");
    await comments.reload();
    expect(comments.get(id)!.body).toBe("Un (changé)");
    expect(disk.writes).toBe(1);
  });

  it("gives every comment and reply an id of its own", () => {
    const a = comments.add(anchorOf("s1", 0, 0, 11), "Un", "Marie");
    const b = comments.add(anchorOf("s1", 0, 0, 11), "Deux", "Paul");
    const r = comments.reply(a, "Oui", "Paul")!;
    expect(new Set([a, b, r]).size).toBe(3);
  });
});

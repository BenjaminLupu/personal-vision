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
import { makeAnchor, makeTitleAnchor } from "$lib/comments/anchor";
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

describe("the comments and the typing in the editors", () => {
  // the scene "s1": "Il dit non." and "Elle sourit et part vite."
  const range = (id: string, block: number, start: number, end: number) => ({ id, block, start, end });

  it("follow their passage when it is retouched: the anchor is made again from where the passage is now", () => {
    const id = comments.add(anchorOf("s1", 1, 0, 5), "Un mot", "Marie"); // "Elle "
    doc.chapters[0].scenes[0].paragraphs[1] = "Madame Elle sourit et part vite.";
    const held = comments.syncScene("s1", [range(id, 1, 7, 12)], new Set([id]));
    expect([...held]).toEqual([id]);
    expect(comments.get(id)!.anchor.text).toBe("Elle ");
    expect(comments.located.get(id)).toMatchObject({ ok: true, place: { block: 1, start: 7, end: 12 } });
  });

  it("goes when its passage is erased, and comes back with it when the erasing is undone", () => {
    const keep = comments.add(anchorOf("s1", 0, 0, 2), "Reste", "Marie");
    const id = comments.add(anchorOf("s1", 1, 0, 5), "Part", "Marie");
    // erased: the editor does not hold it any more
    let held = comments.syncScene("s1", [range(keep, 0, 0, 2)], new Set([keep, id]));
    expect(comments.get(id)).toBeUndefined();
    expect(comments.get(keep)).toBeTruthy();
    expect([...held]).toEqual([keep]);
    // undone: the mark is back in the editor
    held = comments.syncScene("s1", [range(keep, 0, 0, 2), range(id, 1, 0, 5)], held);
    expect(comments.get(id)?.body).toBe("Part");
    expect([...held].sort()).toEqual([id, keep].sort());
  });

  it("is left alone when it was never in the editor (an orphan, a note): only what the editor held is erased", () => {
    const outside = comments.add({ ...anchorOf("s1", 0, 0, 2), text: "texte qui n’existe plus", aroundBefore: "", aroundAfter: "" }, "Orphelin", "Marie");
    const held = comments.syncScene("s1", [], new Set());
    expect(held.size).toBe(0);
    expect(comments.get(outside)).toBeTruthy();
  });

  it("follows the new text when an accepted proposal replaces its passage, moves after it, and goes when the proposal erases it", () => {
    const before = comments.add(anchorOf("s1", 1, 0, 5), "Avant", "Marie"); // "Elle "
    const covered = comments.add(anchorOf("s1", 1, 6, 12), "Couvert", "Marie"); // "ourit "
    const after = comments.add(anchorOf("s1", 1, 15, 25), "Après", "Marie"); // "part vite."
    // the proposal replaces "sourit" (offsets 5-11) by "rit" (3 characters)
    const settle = comments.followChange("s1", undefined, 1, { start: 5, end: 11, newLength: 3 });
    doc.chapters[0].scenes[0].paragraphs[1] = "Elle rit et part vite.";
    settle();
    expect(comments.get(before)!.anchor.text).toBe("Elle ");
    expect(comments.get(covered)).toBeTruthy();
    expect(comments.get(after)!.anchor.text).toBe("part vite.");
    expect(comments.located.get(after)).toMatchObject({ ok: true, place: { start: 12 } });
    // a proposal that erases a passage, with nothing in its place
    const settleErase = comments.followChange("s1", undefined, 1, { start: 12, end: 22, newLength: 0 });
    doc.chapters[0].scenes[0].paragraphs[1] = "Elle rit et ";
    settleErase();
    expect(comments.get(after)).toBeUndefined();
  });

  it("goes with a paragraph that a proposal erases, and follows the paragraph that replaces it", () => {
    const first = comments.add(anchorOf("s1", 0, 0, 11), "Premier", "Marie");
    const second = comments.add(anchorOf("s1", 1, 0, 4), "Second", "Marie");
    // the first paragraph is replaced by another; the second is erased
    const settleReplace = comments.followParagraphs("s1", 0, 1, 1);
    doc.chapters[0].scenes[0].paragraphs[0] = "Il répondit.";
    settleReplace();
    expect(comments.located.get(first)).toMatchObject({ ok: true, place: { block: 0 } });
    expect(comments.get(first)!.anchor.text).toBe("Il répondit.");
    const settleErase = comments.followParagraphs("s1", 1, 1, 0);
    doc.chapters[0].scenes[0].paragraphs.splice(1, 1);
    settleErase();
    expect(comments.get(second)).toBeUndefined();
  });

  it("goes with a scene that is deleted (its title included), and not the ones of the other scenes", () => {
    const inScene = comments.add(anchorOf("s2", 0, 0, 4), "Dans la scène", "Marie");
    const other = comments.add(anchorOf("s1", 0, 0, 2), "Ailleurs", "Marie");
    const ids = comments.idsIn(["s2"]);
    expect(ids).toEqual([inScene]);
    comments.drop(ids);
    expect(comments.get(inScene)).toBeUndefined();
    expect(comments.get(other)).toBeTruthy();
  });
});

describe("the comments on the words of a title", () => {
  // the scene "s1" is called "Le port", its chapter "Départ"
  const onWords = (kind: "scene" | "chapter", title: string, start: number, end: number) =>
    comments.add(makeTitleAnchor(doc.chapters, "s1", kind, { title, start, end })!, "Ce mot ?", "Marie");

  it("follow the typing in the title: before them they move, inside them they stay, and the whole title keeps its comment", () => {
    const words = onWords("scene", "Le port", 3, 7);
    const whole = comments.add(makeTitleAnchor(doc.chapters, "s1", "scene")!, "Le titre ?", "Marie");
    doc.setSceneTitle("s1", "Le grand port");
    expect(comments.get(words)!.anchor.text).toBe("port");
    expect(comments.located.get(words)).toMatchObject({ ok: true, place: { title: "scene", start: 9, end: 13 } });
    doc.setSceneTitle("s1", "Le grand pxort");
    expect(comments.get(words)!.anchor.text).toBe("pxort");
    expect(comments.located.get(words)).toMatchObject({ ok: true, place: { start: 9, end: 14 } });
    // typed right after the words: they do not grow
    doc.setSceneTitle("s1", "Le grand pxort!");
    expect(comments.get(words)!.anchor.text).toBe("pxort");
    expect(comments.located.get(whole)).toMatchObject({ ok: true, place: { title: "scene", start: 0, end: 0 } });
  });

  it("go when the words are erased in whole, and come back when they do", () => {
    const words = onWords("scene", "Le port", 3, 7);
    doc.setSceneTitle("s1", "Le ");
    expect(comments.get(words)).toBeUndefined();
    doc.setSceneTitle("s1", "Le port");
    expect(comments.get(words)?.body).toBe("Ce mot ?");
    expect(comments.located.get(words)).toMatchObject({ ok: true, place: { start: 3, end: 7 } });
  });

  it("follow a title replaced by an accepted proposal, and the title of a chapter or of the project", () => {
    const inChapter = onWords("chapter", "Départ", 0, 3);
    doc.setChapterName("c1", "Le Départ");
    expect(comments.located.get(inChapter)).toMatchObject({ ok: true, place: { title: "chapter", start: 3, end: 6 } });
    doc.setProjectTitle("La mer");
    const inProject = comments.add(makeTitleAnchor(doc.chapters, "s1", "project", { title: "La mer", start: 3, end: 6 })!, "La mer ?", "Marie");
    doc.setProjectTitle("La grande mer");
    expect(comments.located.get(inProject)).toMatchObject({ ok: true, place: { title: "project", start: 10, end: 13 } });
    expect(comments.titleMarks("project", "s1").map((m) => m.id)).toEqual([inProject]);
  });
});

describe("the comments on the passages of a note", () => {
  const withNote = () => {
    const scene = doc.chapters[0].scenes[0];
    scene.paragraphs = ["Il dit non[^n1].", "Elle sourit."];
    scene.notes = [{ label: "n1", paragraphs: ["Voir plus loin, vraiment loin."] }];
  };
  const inNote = (start: number, end: number) => makeAnchor(doc.chapters, { sceneId: "s1", block: 0, start, end, note: "n1" })!;

  it("are the ones the editor of that note has to show, and not the ones of the text", () => {
    withNote();
    const a = comments.add(inNote(5, 10), "Dans la note", "Marie");
    const b = comments.add(anchorOf("s1", 1, 0, 5), "Dans le texte", "Marie");
    expect(comments.wantedIn("s1", "n1").map((r) => r.id)).toEqual([a]);
    expect(comments.wantedIn("s1").map((r) => r.id)).toEqual([b]);
    expect(comments.wantedIn("s1", "n1")[0]).toMatchObject({ block: 0, start: 5, end: 10 });
  });

  it("follow the typing in the note, and go with the passage when it is erased", () => {
    withNote();
    const id = comments.add(inNote(5, 10), "Un mot", "Marie"); // "plus "
    doc.setNoteText("s1", "n1", ["Voir bien plus loin, vraiment loin."]);
    let held = comments.syncScene("s1", [{ id, block: 0, start: 10, end: 15 }], new Set([id]), "n1");
    expect(comments.get(id)!.anchor).toMatchObject({ text: "plus ", note: "n1" });
    expect(comments.located.get(id)).toMatchObject({ ok: true, place: { note: "n1", start: 10, end: 15 } });
    doc.setNoteText("s1", "n1", ["Voir bien loin, vraiment loin."]);
    held = comments.syncScene("s1", [], held, "n1");
    expect(comments.get(id)).toBeUndefined();
    expect(held.size).toBe(0);
  });

  it("go with their note when it is deleted, and only theirs", () => {
    withNote();
    const mine = comments.add(inNote(5, 10), "Dans la note", "Marie");
    const other = comments.add(anchorOf("s1", 1, 0, 5), "Dans le texte", "Marie");
    expect(comments.idsInNote("s1", "n1")).toEqual([mine]);
    comments.drop(comments.idsInNote("s1", "n1"));
    expect(comments.get(mine)).toBeUndefined();
    expect(comments.get(other)).toBeTruthy();
  });
});


describe("the comments read from a Word document", () => {
  const reply = (body: string, wordKey: string) => ({ by: "Paul", at: "2026-10-06T09:00:00Z", body, wordKey });
  const item = () => ({ by: "Marie", at: "2026-10-05T08:00:00Z", body: "À revoir", anchor: anchorOf("s1", 0, 0, 2), wordKey: "wa", replies: [reply("Oui", "wb")] });

  it("adds them once, with their replies, and brings only what is new when the document is read again", async () => {
    await comments.load();
    expect(comments.addImported([item()])).toEqual({ added: 1, replies: 1, known: 0, closed: 0 });
    expect(comments.list).toHaveLength(1);
    expect(comments.list[0].replies.map((r) => r.body)).toEqual(["Oui"]);
    expect(new Set([comments.list[0].id, comments.list[0].replies[0].id]).size).toBe(2);

    // the same document, with a new reply and the thread resolved
    const again = { ...item(), done: true, replies: [reply("Oui", "wb"), reply("Alors c’est fait", "wc")] };
    expect(comments.addImported([again])).toEqual({ added: 0, replies: 1, known: 1, closed: 1 });
    expect(comments.list).toHaveLength(1);
    expect(comments.list[0].done).toBe(true);
    expect(comments.list[0].replies).toHaveLength(2);

    // and once more: nothing
    expect(comments.addImported([again])).toEqual({ added: 0, replies: 0, known: 1, closed: 0 });
    await comments.flush();
    expect(disk.text).toContain("word_key: wa");
    expect(disk.text).toContain("word_key: wc");
  });

  it("does not bring back a comment of this project that went to Word and comes back, only the replies it got there", async () => {
    await comments.load();
    const id = comments.add(anchorOf("s1", 0, 0, 2), "À revoir", "Marie");
    const mine = comments.get(id)!;
    const back = { by: "Marie", at: mine.at.slice(0, 16) + ":00Z", body: "À revoir", anchor: mine.anchor, wordKey: "wx", replies: [reply("Oui", "wy")], done: true };
    expect(comments.addImported([back])).toEqual({ added: 0, replies: 1, known: 1, closed: 1 });
    expect(comments.list).toHaveLength(1);
    expect(comments.list[0].wordKey).toBeUndefined(); // (it stays the author's own, not marked as coming from Word)
    expect(comments.list[0].replies[0].wordKey).toBe("wy");
    expect(comments.addImported([back])).toEqual({ added: 0, replies: 0, known: 1, closed: 0 });
  });

  it("never opens again a thread that was closed here", async () => {
    await comments.load();
    comments.addImported([item()]);
    comments.setDone(comments.list[0].id, true, "Marie");
    comments.addImported([item()]); // (Word still says it is open)
    expect(comments.list[0].done).toBe(true);
  });
});

describe("a comment over several paragraphs, when proposals are accepted", () => {
  // the passage "dit non. | Elle sourit" of the scene "s1"
  const long = () => comments.add(makeAnchor(doc.chapters, { sceneId: "s1", block: 0, start: 3, endBlock: 1, end: 11 })!, "Les deux ?", "Marie");
  const paragraphs = () => doc.chapters[0].scenes[0].paragraphs;

  it("moves the end that is in the paragraph that changes", () => {
    const id = long();
    let settle = comments.followChange("s1", undefined, 1, { start: 5, end: 11, newLength: 3 });
    paragraphs()[1] = "Elle rit et part vite.";
    settle();
    expect(comments.get(id)!.anchor.text).toBe("dit non.\n\nElle rit");
    settle = comments.followChange("s1", undefined, 0, { start: 3, end: 10, newLength: 4 });
    paragraphs()[0] = "Il rit !.";
    settle();
    expect(comments.get(id)!.anchor.text).toBe("rit !.\n\nElle rit");
    expect(comments.located.get(id)).toMatchObject({ ok: true, place: { block: 0, start: 3, endBlock: 1, end: 8 } });
  });

  it("keeps to the paragraph that is left when the other one is emptied, and goes when nothing is left", () => {
    const id = long();
    let settle = comments.followChange("s1", undefined, 1, { start: 0, end: 25, newLength: 0 });
    paragraphs().splice(1, 1);
    settle();
    expect(comments.get(id)!.anchor).toMatchObject({ text: "dit non." });
    expect(comments.get(id)!.anchor.span).toBeUndefined();
    settle = comments.followChange("s1", undefined, 0, { start: 0, end: 11, newLength: 0 });
    paragraphs().splice(0, 1);
    settle();
    expect(comments.get(id)).toBeUndefined();
  });

  it("follows whole paragraphs that are replaced, put in, or erased", () => {
    const id = long();
    // a paragraph is put in the middle of the passage
    let settle = comments.followParagraphs("s1", 1, 0, 1);
    paragraphs().splice(1, 0, "Un silence.");
    settle();
    expect(comments.get(id)!.anchor).toMatchObject({ text: "dit non.\n\nUn silence.\n\nElle sourit", span: 3 });
    // the last one is replaced: the passage ends at the end of the new one
    settle = comments.followParagraphs("s1", 2, 1, 1);
    paragraphs()[2] = "Elle rit.";
    settle();
    expect(comments.get(id)!.anchor.text).toBe("dit non.\n\nUn silence.\n\nElle rit.");
    // the first two are erased
    settle = comments.followParagraphs("s1", 0, 2, 0);
    paragraphs().splice(0, 2);
    settle();
    expect(comments.get(id)!.anchor.text).toBe("Elle rit.");
    expect(comments.located.get(id)).toMatchObject({ ok: true, place: { block: 0 } });
  });

  it("is made again from what the editor holds", () => {
    const id = long();
    comments.syncScene("s1", [{ id, block: 0, start: 0, endBlock: 1, end: 4 }], new Set([id]));
    expect(comments.get(id)!.anchor).toMatchObject({ text: "Il dit non.\n\nElle", span: 2 });
  });
});

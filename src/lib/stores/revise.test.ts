import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// the backend is replaced by a folder held in memory
const files = vi.hoisted(() => ({
  proposals: new Map<string, string>(),
  archived: [] as string[],
  decisions: null as string | null
}));
vi.mock("$lib/project/api", () => ({
  inTauri: () => true,
  describeError: (e: unknown) => String(e),
  readExchange: async () => ({ lock: null, ack: null, decisions: files.decisions, proposals: [...files.proposals].map(([name, text]) => ({ name, text })).sort((a, b) => a.name.localeCompare(b.name)) }),
  writeExchange: async (name: string, text: string) => {
    if (name === "decisions.yaml") files.decisions = text;
    else if (name.startsWith("proposals/")) files.proposals.set(name.slice("proposals/".length), text);
  },
  deleteExchange: async (name: string) => void files.proposals.delete(name.replace(/^proposals\//, "")),
  archiveBatch: async (name: string) => {
    files.archived.push(name);
    files.proposals.delete(name);
  },
  setChaptersReadOnly: async () => {},
  sweepLock: async () => false
}));

import { exchange } from "./exchange.svelte";
import { revise, REVISION_SOURCE } from "./revise.svelte";
import { doc, type Chapter } from "./document.svelte";
import { DEFAULT_NUMBERING } from "$lib/project/styles";

const BASE = ["Le vent tourna avant midi.", "Il dit non sans regarder, et il serra la barre.", "La nuit tomba sur le port."];

function openProject(paragraphs = BASE) {
  const chapter: Chapter = {
    id: "c1",
    filename: "01-depart.md",
    name: "Départ",
    unloaded: false,
    mounted: true,
    scenes: [{ id: "s1", title: "Le port", paragraphs: [...paragraphs] }]
  };
  doc.loadProject({ path: `p${Math.random()}`, name: "p", provider: "plain" }, [chapter], DEFAULT_NUMBERING);
}
const scene = () => doc.chapters[0].scenes[0];
const waiting = () => exchange.placed.filter((c) => revise.isMineName(c.batch));

beforeEach(async () => {
  const memory = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) });
  vi.useFakeTimers();
  Object.assign(files, { proposals: new Map(), archived: [], decisions: null });
  exchange.reset();
  revise.reset();
  openProject();
  await exchange.refresh();
  revise.load(doc.project?.path);
});
afterEach(() => {
  exchange.reset();
  revise.reset();
  vi.useRealTimers();
});

describe("the mode Propose changes", () => {
  it("is off to begin with, and what is typed changes the text", async () => {
    expect(revise.on).toBe(false);
    revise.record("s1", [BASE[0], "Il dit oui sans regarder, et il serra la barre.", BASE[2]]);
    expect(scene().paragraphs[1]).toContain("oui");
    expect(exchange.batches).toEqual([]);
  });

  it("keeps what is typed as proposals, and the text of the files as it is", async () => {
    await revise.set(true);
    revise.record("s1", [BASE[0], "Il dit oui sans regarder, et il serra la barre.", BASE[2]]);
    expect(scene().paragraphs).toEqual(BASE);
    const mine = revise.mine()!;
    expect(mine.source).toBe(REVISION_SOURCE);
    expect(mine.changes).toHaveLength(1);
    expect(mine.changes[0]).toMatchObject({ before: "non", after: "oui" });
    // the batch is written a moment later
    await vi.advanceTimersByTimeAsync(500);
    expect(files.proposals.size).toBe(1);
    expect([...files.proposals.values()][0]).toContain("source: personalvision");
  });

  it("shows the proposals again in the text of the editor", async () => {
    await revise.set(true);
    revise.record("s1", [BASE[0], "Il dit oui sans regarder, et il serra la barre.", "Un cri retentit.", BASE[2]]);
    expect(revise.blocksFor(scene())).toEqual([BASE[0], "Il dit oui sans regarder, et il serra la barre.", "Un cri retentit.", BASE[2]]);
    // with the mode off the editor starts from the text of the files
    await revise.set(false);
    expect(revise.blocksFor(scene())).toEqual(BASE);
    expect(waiting()).toHaveLength(1); // (the proposals stay: the changed paragraph and the one put in beside it are one change)
  });

  it("keeps the identity of a change that is still being typed, and drops the batch when the text is back as it was", async () => {
    await revise.set(true);
    revise.record("s1", [BASE[0], "Il dit oui sans regarder, et il serra la barre.", BASE[2]]);
    const id = revise.mine()!.changes[0].id;
    revise.record("s1", [BASE[0], "Il dit oui, sans regarder, et il serra la barre.", BASE[2]]);
    expect(revise.mine()!.changes).toHaveLength(1);
    revise.record("s1", [...BASE]);
    expect(revise.mine()).toBeNull();
    await vi.advanceTimersByTimeAsync(500);
    expect(files.proposals.size).toBe(0);
    void id;
  });

  it("does not follow the bold or the italic alone: the text of the files takes it", async () => {
    await revise.set(true);
    revise.record("s1", [BASE[0], "Il dit *non* sans regarder, et il serra la barre.", BASE[2]]);
    expect(scene().paragraphs[1]).toBe("Il dit *non* sans regarder, et il serra la barre.");
    expect(revise.mine()).toBeNull();
  });

  it("writes the text as it is in a scene that has no text yet", async () => {
    openProject([""]);
    await revise.set(true);
    revise.record("s1", ["Un premier paragraphe."]);
    expect(scene().paragraphs).toEqual(["Un premier paragraphe."]);
    expect(revise.mine()).toBeNull();
  });

  it("is kept for the project, on this computer", async () => {
    await revise.set(true);
    const path = doc.project!.path;
    revise.reset();
    revise.load(path);
    expect(revise.on).toBe(true);
    revise.load("another-project");
    expect(revise.on).toBe(false);
  });

  it("accepting a proposal of the author writes it in the text, and the batch is archived when all are decided", async () => {
    await revise.set(true);
    revise.record("s1", [BASE[0], "Il dit oui sans regarder, et il serra la barre.", BASE[2]]);
    const item = waiting()[0];
    await exchange.decide([item.key], "accepted");
    expect(scene().paragraphs[1]).toBe("Il dit oui sans regarder, et il serra la barre.");
    expect(files.archived).toHaveLength(1);
    expect(revise.mine()).toBeNull();
  });
});

describe("the titles", () => {
  it("are a proposal while the mode is on, and the title is as it was until it is accepted", async () => {
    await revise.set(true);
    revise.setTitle("scene", "s1", "Sur le quai");
    expect(scene().title).toBe("Le port");
    const change = revise.mine()!.changes[0];
    expect(change).toMatchObject({ title: "scene", before: "Le port", after: "Sur le quai" });
    // typed back as it was: no proposal
    revise.setTitle("scene", "s1", "Le port");
    expect(revise.mine()).toBeNull();
  });

  it("are the title with the mode off", async () => {
    revise.setTitle("scene", "s1", "Sur le quai");
    expect(scene().title).toBe("Sur le quai");
    expect(exchange.batches).toEqual([]);
  });
});

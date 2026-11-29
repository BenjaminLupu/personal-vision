import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// the backend is replaced by a folder held in memory
const files = vi.hoisted(() => ({
  lock: null as string | null,
  ack: null as string | null,
  decisions: null as string | null,
  proposals: [] as { name: string; text: string }[],
  archived: [] as string[],
  writes: [] as { name: string; text: string }[],
  readOnly: [] as { names: string[]; readonly: boolean }[],
  comments: null as string | null
}));
vi.mock("$lib/project/api", () => ({
  inTauri: () => true,
  describeError: (e: unknown) => String(e),
  readExchange: async () => ({ lock: files.lock, ack: files.ack, decisions: files.decisions, proposals: files.proposals.filter((p) => !files.archived.includes(p.name)) }),
  writeExchange: async (name: string, text: string) => {
    files.writes.push({ name, text });
    if (name === "lock-ack.yaml") files.ack = text;
    if (name === "decisions.yaml") files.decisions = text;
  },
  archiveBatch: async (name: string) => void files.archived.push(name),
  setChaptersReadOnly: async (names: string[], readonly: boolean) => void files.readOnly.push({ names, readonly }),
  sweepLock: async () => false,
  readComments: async () => files.comments,
  writeComments: async (text: string) => void (files.comments = text)
}));

import { exchange } from "./exchange.svelte";
import { comments } from "./comments.svelte";
import { doc, type Chapter } from "./document.svelte";
import { DEFAULT_NUMBERING } from "$lib/project/styles";

const NOW = new Date("2026-10-03T14:05:00+02:00");
const lockText = (expires = "2026-10-03T14:12:11+02:00", session = "a1f3") =>
  `session: ${session}\nby: Claude\ntask: Relecture du chapitre 2\nstarted: 2026-10-03T14:02:11+02:00\nexpires: ${expires}\n`;

const BATCH = `changes:
  - id: c1
    file: 01-la-traversee.md
    scene: "-1- La tempête"
    around_before: "comme "
    before: "une bête qui se réveille"
    after: "une bête qu’on tire du sommeil"
    around_after: ", et"
  - id: c2
    file: 01-la-traversee.md
    scene: "-1- La tempête"
    around_before: "montaient "
    before: "déjà "
    after: ""
    around_after: "plus haut"
  - id: c3
    file: 01-la-traversee.md
    scene: "-1- Une scène disparue"
    around_before: "xx"
    before: "yy"
    after: "zz"
`;

const text = () => doc.chapters[0].scenes[0].paragraphs;

function openProject() {
  const chapter: Chapter = {
    id: "c1",
    filename: "01-la-traversee.md",
    name: "La traversée",
    unloaded: false,
    mounted: true,
    scenes: [
      {
        id: "s1",
        title: "La tempête",
        paragraphs: ["Aldric sentit la mer, comme une bête qui se réveille, et il serra la barre.", "Les vagues montaient déjà plus haut que le pont."]
      }
    ]
  };
  doc.loadProject({ path: `p${Math.random()}`, name: "p", provider: "plain" }, [chapter], DEFAULT_NUMBERING);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  Object.assign(files, { lock: null, ack: null, decisions: null, proposals: [], archived: [], writes: [], readOnly: [] });
  exchange.reset();
  openProject();
});
afterEach(() => {
  exchange.reset();
  vi.useRealTimers();
});

describe("Claude's lock", () => {
  it("makes the text read-only, and is acknowledged once", async () => {
    files.lock = lockText();
    await exchange.refresh();
    expect(exchange.locked).toBe(true);
    expect(files.writes.filter((w) => w.name === "lock-ack.yaml")).toHaveLength(1);
    expect(files.ack).toContain("state: locked");
    await exchange.refresh();
    expect(files.writes.filter((w) => w.name === "lock-ack.yaml")).toHaveLength(1);
  });

  it("makes the chapter files read-only while it is held, and writable again after", async () => {
    await exchange.refresh();
    expect(files.readOnly).toEqual([{ names: ["01-la-traversee.md"], readonly: false }]); // (a file left read-only by a crash is freed)
    files.lock = lockText("2026-10-03T14:05:30+02:00");
    await exchange.refresh();
    expect(files.readOnly.at(-1)).toEqual({ names: ["01-la-traversee.md"], readonly: true });
    await exchange.refresh();
    expect(files.readOnly).toHaveLength(2); // (once per change)
    await exchange.takeBack();
    expect(files.readOnly.at(-1)).toEqual({ names: ["01-la-traversee.md"], readonly: false });
    expect(exchange.claudeWindow()).toBe(true); // (a change of a chapter just now was made while Claude worked)
    await vi.advanceTimersByTimeAsync(31_000); // (the lock has run out)
    expect(exchange.claudeWindow()).toBe(true); // (still a minute)
    await vi.advanceTimersByTimeAsync(61_000);
    expect(exchange.claudeWindow()).toBe(false);
  });

  it("is lifted when Claude removes it, and the end is noted", async () => {
    files.lock = lockText();
    await exchange.refresh();
    files.lock = null;
    await exchange.refresh();
    expect(exchange.locked).toBe(false);
    expect(exchange.ending).toEqual({ task: "Relecture du chapitre 2", how: "done" });
  });

  it("is lifted by itself when it runs out", async () => {
    files.lock = lockText("2026-10-03T14:05:30+02:00");
    await exchange.refresh();
    expect(exchange.locked).toBe(true);
    await vi.advanceTimersByTimeAsync(31_000);
    expect(exchange.locked).toBe(false);
    expect(exchange.ending?.how).toBe("expired");
  });

  it("is lifted by the author, who tells Claude so, and a later lock of the same session stays lifted", async () => {
    files.lock = lockText();
    await exchange.refresh();
    await exchange.takeBack();
    expect(exchange.locked).toBe(false);
    expect(files.ack).toContain("state: revoked");
    expect(exchange.ending?.how).toBe("taken");
    files.lock = lockText("2026-10-03T14:20:00+02:00"); // Claude pushes its lock back anyway
    await exchange.refresh();
    expect(exchange.locked).toBe(false);
    files.lock = lockText("2026-10-03T14:20:00+02:00", "b2"); // a new session is a new lock
    await exchange.refresh();
    expect(exchange.locked).toBe(true);
  });

  it("an unreadable lock blocks nobody", async () => {
    files.lock = "session: [oups\n";
    await exchange.refresh();
    expect(exchange.locked).toBe(false);
  });
});

describe("proposals", () => {
  beforeEach(async () => {
    files.proposals = [{ name: "2026-10-03-1402-a1f3.yaml", text: BATCH }];
    await exchange.refresh();
  });

  it("are placed in reading order, with the one that no longer fits apart", () => {
    expect(exchange.placed.map((c) => c.change.id)).toEqual(["c1", "c2"]);
    expect(exchange.obsolete.map((c) => c.change.id)).toEqual(["c3"]);
    expect(exchange.obsolete[0].reason).toContain("n'existe plus");
    expect(exchange.perScene.get("s1")).toBe(2);
    expect(exchange.current?.change.id).toBe("c1");
    expect(exchange.step(1)?.change.id).toBe("c2");
    expect(exchange.step(1)?.change.id).toBe("c1"); // wraps around
    expect(exchange.step(-1)?.change.id).toBe("c2");
  });

  it("only a new proposal counts as an arrival: not the ones found when the project is opened, and not while Claude works", async () => {
    expect(exchange.arrival).toBeNull(); // found at the opening of the project: nothing to go to
    const second = `changes:
  - id: d1
    file: 01-la-traversee.md
    scene: "-1- La tempête"
    around_before: "Aldric sentit "
    before: "la mer"
    after: "l’eau"
    around_after: ", comme"
`;
    // a batch arrives while Claude holds the lock: it waits
    files.lock = lockText();
    files.proposals = [...files.proposals, { name: "2026-10-03-1500-b2.yaml", text: second }];
    await exchange.refresh();
    expect(exchange.locked).toBe(true);
    expect(exchange.arrival).toBeNull();
    // the lock is lifted: the page goes to the first proposal in reading order
    files.lock = null;
    await exchange.refresh();
    expect(exchange.arrival).not.toBeNull();
    expect(exchange.arrival!.key).toBe(exchange.placed[0].key);
    expect(exchange.current?.key).toBe(exchange.placed[0].key);
    // reading again with nothing new is not an arrival
    const seen = exchange.arrival;
    await exchange.refresh();
    expect(exchange.arrival).toBe(seen);
  });

  it("a batch that cannot be read is set aside with its reason", async () => {
    files.proposals = [...files.proposals, { name: "zzz.yaml", text: "changes: [oups" }];
    await exchange.refresh();
    expect(exchange.refused).toHaveLength(1);
    expect(exchange.refused[0].name).toBe("zzz.yaml");
    expect(exchange.placed).toHaveLength(2);
  });

  it("validating changes the text, records the decision, and the other proposal is placed again", async () => {
    await exchange.decide(["2026-10-03-1402-a1f3/c1"], "accepted");
    expect(text()[0]).toBe("Aldric sentit la mer, comme une bête qu’on tire du sommeil, et il serra la barre.");
    expect(exchange.placed.map((c) => c.change.id)).toEqual(["c2"]);
    expect(files.decisions).toContain("c1: accepted");
    expect(files.archived).toEqual([]); // c2 and c3 are still waiting
  });

  it("refusing leaves the text alone", async () => {
    const before = [...text()];
    await exchange.decide(["2026-10-03-1402-a1f3/c1"], "rejected");
    expect(text()).toEqual(before);
    expect(files.decisions).toContain("c1: rejected");
  });

  it("when everything is decided the batch goes to the archive and its decisions are forgotten", async () => {
    await exchange.decide(exchange.placed.map((c) => c.key), "accepted");
    expect(text()[1]).toBe("Les vagues montaient plus haut que le pont.");
    await exchange.dismissObsolete();
    expect(files.archived).toEqual(["2026-10-03-1402-a1f3.yaml"]);
    expect(exchange.batches).toEqual([]);
    expect(files.decisions).not.toContain("a1f3");
  });

  it("nothing is validated or refused while Claude works", async () => {
    files.lock = lockText();
    await exchange.refresh();
    const before = [...text()];
    await exchange.decide(["2026-10-03-1402-a1f3/c1"], "accepted");
    expect(text()).toEqual(before);
    expect(exchange.placed).toHaveLength(2);
  });

  it("a proposal for a passage the author rewrote meanwhile is obsolete and is not applied", async () => {
    doc.setSceneBlocks("s1", ["Tout est réécrit.", "Les vagues montaient déjà plus haut que le pont."]);
    expect(exchange.placed.map((c) => c.change.id)).toEqual(["c2"]);
    expect(exchange.obsolete.map((c) => c.change.id).sort()).toEqual(["c1", "c3"]);
    await exchange.decide(["2026-10-03-1402-a1f3/c1"], "accepted");
    expect(text()[0]).toBe("Tout est réécrit.");
  });
});

describe("what Claude points out becomes comments of the project", () => {
  const NOTES = `version: 1
by: Claude
created: 2026-10-03T14:05:00+02:00
changes: []
comments:
  - id: d1
    file: 01-la-traversee.md
    scene: "-1- La tempête"
    text: "serra la barre"
    body: "« serra » est déjà plus haut."
`;
  const WITH_CHANGE = NOTES.replace(
    "changes: []\n",
    'changes:\n  - id: c1\n    file: 01-la-traversee.md\n    scene: "-1- La tempête"\n    around_before: "montaient "\n    before: "déjà "\n    after: ""\n    around_after: "plus haut"\n'
  );
  const open = async (batch = NOTES, existing: string | null = null) => {
    files.proposals = [{ name: "n.yaml", text: batch }];
    files.comments = existing;
    comments.reset();
    await exchange.refresh();
  };

  it("waits until the comments of the project are read, so as not to write over them", async () => {
    await open(NOTES, "version: 1\ncomments: []\n");
    expect(files.comments).toBe("version: 1\ncomments: []\n");
    expect(files.archived).toEqual([]); // (the batch is not put away before its comments are made)
    await comments.load();
    await exchange.takeComments();
    expect(comments.list.map((c) => [c.by, c.body, c.anchor.text])).toEqual([["Claude", "« serra » est déjà plus haut.", "serra la barre"]]);
    expect(files.comments).toContain("serra la barre");
    expect(files.archived).toEqual(["n.yaml"]);
  });

  it("makes each one once: a comment the author deletes does not come back", async () => {
    await open(WITH_CHANGE); // (a change that is still waiting keeps the batch in its place)
    await comments.load();
    await exchange.refresh();
    await exchange.refresh();
    expect(comments.list).toHaveLength(1);
    expect(files.archived).toEqual([]);
    comments.remove(comments.list[0].id);
    await exchange.refresh();
    expect(comments.list).toHaveLength(0);
    expect(files.decisions).toContain("n/d1");
  });

  it("waits while Claude works", async () => {
    files.lock = lockText();
    await open();
    await comments.load();
    await exchange.takeComments();
    expect(comments.list).toHaveLength(0);
    files.lock = null;
    await exchange.refresh();
    expect(comments.list).toHaveLength(1);
  });

  it("adds nothing when a comment of the project cannot be read (writing the file would lose it)", async () => {
    const broken = "version: 1\ncomments:\n  - id: abc\n";
    await open(NOTES, broken);
    await comments.load();
    expect(comments.problems.length).toBeGreaterThan(0);
    await exchange.takeComments();
    expect(files.comments).toBe(broken);
    expect(files.archived).toEqual([]);
  });
});


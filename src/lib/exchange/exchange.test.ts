import { describe, expect, it } from "vitest";
import { CLAUDE_GRACE_MS, claudeWindowOpen, decisionKey, lockHeld, parseAck, parseBatch, parseDecisions, parseEdits, parseHandled, parseLock, serializeAck, serializeDecisions } from "./format";
import { keepEdits, setEdit, withEdit } from "./edits";
import { applyChange, findScene, locate, parseSceneLabel, replaceRange } from "./locate";

const NOW = Date.parse("2026-10-03T14:05:00+02:00");

const LOCK = `version: 1
session: a1f3
by: Claude (skill PersonalVision)
task: Relecture du chapitre 2
started: 2026-10-03T14:02:11+02:00
expires: 2026-10-03T14:12:11+02:00
`;

const BATCH = `version: 1
session: a1f3
by: Claude (skill PersonalVision)
created: 2026-10-03T14:05:40+02:00
request: Relis le chapitre 2 et allège le style
changes:
  - id: c1
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "sous la coque, comme "
    before: "une bête qui se réveille"
    after: "une bête qu’on tire du sommeil"
    around_after: ", et il serra"
    why: Évite « se réveille ».
  - id: c2
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "Les vagues montaient "
    before: "déjà "
    after: ""
    around_after: "plus haut"
  - id: c3
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "dans la pénombre"
    before: ""
    after: ", le souffle court"
    around_after: ", puis il regarda"
`;

describe("the lock", () => {
  it("is read, and held until it expires", () => {
    const lock = parseLock(LOCK)!;
    expect(lock).toMatchObject({ session: "a1f3", task: "Relecture du chapitre 2", by: "Claude (skill PersonalVision)" });
    expect(lockHeld(lock, NOW)).toBe(true);
    expect(lockHeld(lock, Date.parse("2026-10-03T14:12:12+02:00"))).toBe(false);
    expect(lockHeld(null, NOW)).toBe(false);
  });

  it("is no lock when it cannot be understood, so a damaged file blocks nobody", () => {
    expect(parseLock(null)).toBeNull();
    expect(parseLock("")).toBeNull();
    expect(parseLock("session: [oups\n")).toBeNull();
    expect(parseLock("- une\n- liste\n")).toBeNull();
    expect(parseLock("session: a1\nexpires: demain\n")).toBeNull();
    expect(parseLock("expires: 2026-10-03T14:12:11+02:00\n")).toBeNull(); // no session
  });

  it("the acknowledgement round-trips and refuses an unknown state", () => {
    const ack = { session: "a1f3", state: "revoked" as const, at: "2026-10-03T14:03:00+02:00" };
    expect(parseAck(serializeAck(ack))).toEqual(ack);
    expect(parseAck("session: a1\nstate: maybe\n")).toBeNull();
    expect(parseAck(null)).toBeNull();
  });
});

describe("a batch of proposals", () => {
  it("is read with its changes", () => {
    const result = parseBatch("2026-10-03-1402-a1f3.yaml", BATCH);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.batch.request).toBe("Relis le chapitre 2 et allège le style");
    expect(result.batch.changes.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
    expect(result.batch.changes[1]).toMatchObject({ before: "déjà ", after: "" });
    expect(result.batch.changes[2]).toMatchObject({ before: "", after: ", le souffle court" });
  });

  const refused = (text: string) => {
    const r = parseBatch("x.yaml", text);
    return r.ok ? null : r.error;
  };
  const change = (extra = "") => `changes:\n  - id: c1\n    file: 01-a.md\n    scene: Une\n    around_before: avant\n    before: x\n    after: y\n${extra}`;

  it("is refused whole, with the reason, when anything is wrong", () => {
    expect(refused("changes: [oups")).toMatch(/pas du YAML/);
    expect(refused("- une liste\n")).toMatch(/pas de lot/);
    expect(refused("version: 2\nchanges: []\n")).toMatch(/version 2/);
    expect(refused("session: a\n")).toMatch(/« changes »/);
    expect(refused(change().replace("id: c1", "id: 'c 1'"))).toMatch(/« id »/);
    expect(refused(change().replace("01-a.md", "../a.md"))).toMatch(/« file »/);
    expect(refused(change().replace("scene: Une", "scene: ''"))).toMatch(/« scene »/);
    expect(refused(change().replace("after: y", "after: x"))).toMatch(/identiques/);
    expect(refused(change().replace("before: x", "before: ''").replace("    around_before: avant\n", ""))).toMatch(/besoin de texte autour/);
    expect(refused(change().replace("after: y", 'after: "a\\n\\nb"'))).toMatch(/plusieurs paragraphes/);
    expect(refused(change().replace("before: x", "before: 12"))).toMatch(/doit être un texte/);
    expect(refused(change() + change().replace("changes:\n", ""))).toMatch(/utilisé deux fois/);
  });

  it("names the modification that is wrong", () => {
    expect(refused(change() + "  - id: c2\n    file: 01-a.md\n")).toMatch(/n° 2/);
  });

  it("an empty batch is fine, and a missing 'why' is too", () => {
    expect(parseBatch("x.yaml", "changes: []\n").ok).toBe(true);
    const r = parseBatch("x.yaml", change());
    expect(r.ok && r.batch.changes[0].why).toBe("");
  });
});

describe("the decisions", () => {
  it("round-trip, key by batch and id, and ignore what they do not know", () => {
    const decisions = { [decisionKey("2026-10-03-1402-a1f3.yaml", "c1")]: "accepted" as const, "autre/c2": "rejected" as const };
    expect(decisionKey("lot.yaml", "c1")).toBe("lot/c1");
    expect(parseDecisions(serializeDecisions(decisions))).toEqual(decisions);
    expect(parseDecisions("decided:\n  a/c1: peut-être\n  a/c2: accepted\n")).toEqual({ "a/c2": "accepted" });
    expect(parseDecisions(null)).toEqual({});
    expect(parseDecisions("décidé: oui\n")).toEqual({});
  });
});

describe("the corrections of the proposed text", () => {
  it("are written with the decisions and read back, and the decisions are the same without them", () => {
    const edits = { "lot/c1": "une bête qu’on arrache au sommeil", "lot/c3": "" };
    const text = serializeDecisions({ "lot/c2": "accepted" }, [], edits);
    expect(parseEdits(text)).toEqual(edits);
    expect(parseDecisions(text)).toEqual({ "lot/c2": "accepted" });
    expect(parseEdits(serializeDecisions({ "lot/c2": "accepted" }))).toEqual({});
    expect(serializeDecisions({}, [], {})).not.toContain("edits");
  });

  it("are read forgivingly: only texts, only in a map", () => {
    expect(parseEdits(null)).toEqual({});
    expect(parseEdits("edits: 3\n")).toEqual({});
    expect(parseEdits("edits:\n  - a\n")).toEqual({});
    expect(parseEdits("edits:\n  a/c1: bonjour\n  a/c2: 12\n  a/c3: null\n")).toEqual({ "a/c1": "bonjour" });
  });

  it("replace the proposed text of a change and nothing else", () => {
    const change = BATCH_CHANGES[0];
    expect(withEdit(change, "autre").after).toBe("autre");
    expect(withEdit(change, "autre").before).toBe(change.before);
    expect(withEdit(change, "").after).toBe(""); // (a correction can take the whole text away)
    expect(withEdit(change, undefined)).toBe(change);
  });

  it("are set, replaced, and forgotten when the text is the proposed one again", () => {
    let edits = setEdit({}, "a/c1", "mieux", "bien");
    expect(edits).toEqual({ "a/c1": "mieux" });
    edits = setEdit(edits, "a/c1", "encore mieux", "bien");
    expect(edits).toEqual({ "a/c1": "encore mieux" });
    expect(setEdit(edits, "a/c1", "bien", "bien")).toEqual({});
    expect(edits).toEqual({ "a/c1": "encore mieux" }); // (the object it was given is not changed)
  });

  it("are kept only for the proposals that are still waiting", () => {
    expect(keepEdits({ "a/c1": "x", "a/c2": "y" }, ["a/c2", "b/c9"])).toEqual({ "a/c2": "y" });
  });
});

const chapters = [
  { id: "c1", filename: "01-arrivee.md", unloaded: false, scenes: [{ id: "s1", title: "Le port", paragraphs: ["Un."] }] },
  {
    id: "c2",
    filename: "03-la-traversee.md", // was 02-: a chapter inserted before it since the proposal was made
    unloaded: false,
    scenes: [
      { id: "s2", title: "Départ", paragraphs: ["Le jour se leva."] },
      { id: "star", title: "*", kind: "asterism", paragraphs: [] },
      {
        id: "s3",
        title: "La tempête",
        paragraphs: [
          "Le vent tourna. Aldric sentit la mer changer sous la coque, comme une bête qui se réveille, et il serra la barre.",
          "Les vagues montaient déjà plus haut que le pont. Aldric compta les survivants dans la pénombre, puis il regarda la mer."
        ]
      },
      { id: "s4", title: "La tempête", paragraphs: ["Autre scène du même nom."] }
    ]
  },
  { id: "c3", filename: "04-en-ligne.md", unloaded: true, scenes: [] }
];

const BATCH_CHANGES = (() => {
  const r = parseBatch("a.yaml", BATCH);
  if (!r.ok) throw new Error(r.error);
  return r.batch.changes;
})();

describe("finding the scene", () => {
  it("reads a scene label as the file writes it, or as a bare title", () => {
    expect(parseSceneLabel("-4- La tempête")).toEqual({ number: 4, title: "La tempête" });
    expect(parseSceneLabel("## -12- Un titre")).toEqual({ number: 12, title: "Un titre" });
    expect(parseSceneLabel("Un titre")).toEqual({ number: null, title: "Un titre" });
  });

  it("follows the chapter when it was renumbered, and says why when it cannot", () => {
    expect("scene" in findScene(chapters, { file: "02-la-traversee.md", scene: "Départ" })).toBe(true);
    expect(findScene(chapters, { file: "02-inconnu.md", scene: "Départ" })).toEqual({ reason: "le chapitre « 02-inconnu.md » n'existe plus" });
    expect(findScene(chapters, { file: "04-en-ligne.md", scene: "X" })).toMatchObject({ reason: expect.stringContaining("en ligne uniquement") });
    expect(findScene(chapters, { file: "03-la-traversee.md", scene: "-9- Absente" })).toEqual({ reason: "la scène « Absente » n'existe plus" });
  });

  it("tells two scenes of the same title apart by their number, or gives up without one", () => {
    // scenes count 1 (Le port), 2 (Départ), 3 (La tempête), 4 (La tempête) — the asterism has no number
    const second = findScene(chapters, { file: "03-la-traversee.md", scene: "-4- La tempête" });
    expect("scene" in second && second.scene.id).toBe("s4");
    const first = findScene(chapters, { file: "03-la-traversee.md", scene: "-3- La tempête" });
    expect("scene" in first && first.scene.id).toBe("s3");
    expect(findScene(chapters, { file: "03-la-traversee.md", scene: "La tempête" })).toEqual({ reason: "plusieurs scènes s'appellent « La tempête »" });
  });
});

describe("finding the passage", () => {
  const withNumbers = (n: string) => BATCH_CHANGES.map((c) => ({ ...c, scene: n }));
  const [replace, remove, insert] = withNumbers("-3- La tempête");

  it("places a replacement, a deletion and an insertion", () => {
    const text = chapters[1].scenes[2].paragraphs[0];
    const at = text.indexOf("une bête qui se réveille");
    expect(locate(chapters, replace)).toEqual({ ok: true, place: { sceneId: "s3", block: 0, start: at, end: at + "une bête qui se réveille".length } });
    const second = chapters[1].scenes[2].paragraphs[1];
    const gone = second.indexOf("déjà ");
    expect(locate(chapters, remove)).toMatchObject({ ok: true, place: { block: 1, start: gone, end: gone + 5 } });
    // an insertion is an empty range at the right place
    const spot = second.indexOf(", puis");
    expect(locate(chapters, insert)).toMatchObject({ ok: true, place: { block: 1, start: spot, end: spot } });
  });

  it("is obsolete when the passage changed, or when it is ambiguous", () => {
    const edited = chapters.map((c) => ({ ...c, scenes: c.scenes.map((s) => (s.id === "s3" ? { ...s, paragraphs: ["Le vent tourna. Tout est réécrit."] } : s)) }));
    expect(locate(edited, replace)).toEqual({ ok: false, reason: "le passage a changé depuis la proposition" });
    const twice = chapters.map((c) => ({ ...c, scenes: c.scenes.map((s) => (s.id === "s3" ? { ...s, paragraphs: [...s.paragraphs, s.paragraphs[0]] } : s)) }));
    expect(locate(twice, replace)).toEqual({ ok: false, reason: "ce passage apparaît plusieurs fois dans la scène" });
  });

  it("sees the passage through the emphasis of the text", () => {
    const styled = [{ id: "c", filename: "01-a.md", unloaded: false, scenes: [{ id: "s", title: "Une", paragraphs: ["Il dit *non* sans regarder."] }] }];
    const change = { ...BATCH_CHANGES[0], file: "01-a.md", scene: "Une", aroundBefore: "Il dit ", before: "non", after: "oui", aroundAfter: " sans" };
    expect(locate(styled, change)).toMatchObject({ ok: true, place: { start: 7, end: 10 } });
  });
});

describe("footnotes (B11)", () => {
  const book = (paragraphs: string[], notes: { label: string; paragraphs: string[] }[]) => [{ id: "c", filename: "01-a.md", unloaded: false, scenes: [{ id: "s", title: "Une", paragraphs, notes }] }];
  const change = (over: Partial<(typeof BATCH_CHANGES)[number]>) => ({ ...BATCH_CHANGES[0], file: "01-a.md", scene: "Une", ...over });

  it("finds a passage in the text of a note, and says in which note", () => {
    const chapters = book(["Il dit non.[^a]", "Autre."], [{ label: "a", paragraphs: ["Voir le chapitre précédant.", "Suite."] }]);
    const found = locate(chapters, change({ aroundBefore: "chapitre ", before: "précédant", after: "précédent", aroundAfter: "." }));
    expect(found).toEqual({ ok: true, place: { sceneId: "s", block: 0, start: 17, end: 26, note: "a" } });
    const second = locate(chapters, change({ aroundBefore: "", before: "Suite", after: "La suite", aroundAfter: "." }));
    expect(second).toMatchObject({ ok: true, place: { block: 1, note: "a" } });
  });

  it("looks through the text and the notes together: a passage found in both is ambiguous", () => {
    const chapters = book(["Le vent tourna.[^a]"], [{ label: "a", paragraphs: ["Le vent tourna."] }]);
    expect(locate(chapters, change({ aroundBefore: "", before: "vent", after: "souffle", aroundAfter: " tourna" }))).toEqual({ ok: false, reason: "ce passage apparaît plusieurs fois dans la scène" });
  });

  it("does not take the call of a note for text, and does not let a passage cross one", () => {
    const chapters = book(["Il dit non[^a] sans regarder."], [{ label: "a", paragraphs: ["x"] }]);
    // the call is not text: the words around it read as one
    expect(locate(chapters, change({ aroundBefore: "Il dit ", before: "non", after: "oui", aroundAfter: " sans" }))).toMatchObject({ ok: true, place: { start: 7, end: 10 } });
    // a passage that covers the call would lose it
    expect(locate(chapters, change({ aroundBefore: "Il dit ", before: "non sans", after: "oui", aroundAfter: " regarder" }))).toEqual({ ok: false, reason: "ce passage traverse l’appel d’une note" });
    // the words around may cross it
    expect(locate(chapters, change({ aroundBefore: "dit non sans ", before: "regarder", after: "voir", aroundAfter: "." }))).toMatchObject({ ok: true });
  });

  it("makes the change in the paragraphs of the note", () => {
    const chapters = book(["Texte.[^a]"], [{ label: "a", paragraphs: ["Voir le chapitre précédant."] }]);
    const c = change({ aroundBefore: "chapitre ", before: "précédant", after: "précédent", aroundAfter: "." });
    const found = locate(chapters, c);
    if (!found.ok) throw new Error(found.reason);
    expect(applyChange(chapters[0].scenes[0].notes[0].paragraphs, found.place, c)).toEqual(["Voir le chapitre précédent."]);
  });
});

describe("making the change", () => {
  it("replaces the passage and keeps the emphasis around it", () => {
    expect(replaceRange("Il dit *non* sans regarder.", 7, 10, "oui")).toEqual(["Il dit *oui* sans regarder."]);
    expect(replaceRange("Il dit non sans regarder.", 7, 10, "*oui*")).toEqual(["Il dit *oui* sans regarder."]);
    expect(replaceRange("Il **dit non** sans regarder.", 7, 10, "oui")).toEqual(["Il **dit oui** sans regarder."]);
  });

  it("deletes, inserts, and drops a block that is left empty", () => {
    expect(replaceRange("Les vagues montaient déjà plus haut.", 20, 25, "")).toEqual(["Les vagues montaient plus haut."]);
    expect(replaceRange("Il regarda longtemps.", 20, 20, ", sans un mot")).toEqual(["Il regarda longtemps, sans un mot."]);
    expect(replaceRange("Tout disparaît.", 0, 15, "")).toEqual([]);
  });

  it("applies a located change to the paragraphs of a scene and leaves the others alone", () => {
    const [replace] = BATCH_CHANGES.map((c) => ({ ...c, scene: "-3- La tempête" }));
    const located = locate(chapters, replace);
    expect(located.ok).toBe(true);
    if (!located.ok) return;
    const paragraphs = chapters[1].scenes[2].paragraphs;
    const done = applyChange(paragraphs, located.place, replace);
    expect(done[0]).toBe("Le vent tourna. Aldric sentit la mer changer sous la coque, comme une bête qu’on tire du sommeil, et il serra la barre.");
    expect(done[1]).toBe(paragraphs[1]);
  });
});

describe("the changes of Word documents that were dealt with", () => {
  it("are kept with the decisions, whatever the batches that held them became", () => {
    const text = serializeDecisions({ "lot/c1": "accepted" }, ["wabc", "wdef"]);
    expect(parseHandled(text)).toEqual(["wabc", "wdef"]);
    expect(parseDecisions(text)).toEqual({ "lot/c1": "accepted" });
    expect(parseHandled(serializeDecisions({}))).toEqual([]); // (nothing written when there is nothing)
    expect(serializeDecisions({})).not.toContain("word");
  });
});

describe("the moment when a change of a chapter was not made through the proposals", () => {
  const lock = { session: "a1f3", by: "Claude", task: "x", started: "2026-10-03T14:02:11+02:00", expires: "2026-10-03T14:12:11+02:00" };
  const held = Date.parse("2026-10-03T14:05:00+02:00");
  const after = (ms: number) => Date.parse("2026-10-03T14:12:11+02:00") + ms;

  it("is open while Claude holds its lock", () => {
    expect(claudeWindowOpen(lock, 0, held)).toBe(true);
  });

  it("stays open for a minute after the lock was lifted or ran out, and then closes", () => {
    const lastHeld = Date.parse("2026-10-03T14:12:00+02:00");
    expect(claudeWindowOpen(null, lastHeld, lastHeld + 1000)).toBe(true);
    expect(claudeWindowOpen(lock, lastHeld, after(CLAUDE_GRACE_MS - 1000 - 11_000))).toBe(true);
    expect(claudeWindowOpen(null, lastHeld, lastHeld + CLAUDE_GRACE_MS)).toBe(false);
  });

  it("is not open when Claude never held a lock", () => {
    expect(claudeWindowOpen(null, 0, held)).toBe(false);
    expect(claudeWindowOpen(lock, 0, after(1000))).toBe(false);
  });
});

describe("the proposals about titles, as Claude deposits them", () => {
  const BATCH_TITLES = `version: 1
session: a1f3
by: Claude
created: 2026-10-03T14:05:40+02:00
request: "Propose de meilleurs titres"
changes:
  - id: t1
    file: 02-la-traversee.md
    scene: "-3- La tempête"
    before: "La tempête"
    after: "L’orage"
    why: "x"
    title: scene
  - id: t2
    file: 02-la-traversee.md
    scene: "[chapter]"
    before: "La traversée"
    after: "Le passage"
    why: "x"
    title: chapter
  - id: t3
    file: 01-arrivee.md
    scene: "[project]"
    before: "Le Grand Large"
    after: "La Haute Mer"
    why: "x"
    title: project
`;

  it("are read, and placed on the title they are about", () => {
    const parsed = parseBatch("t.yaml", BATCH_TITLES);
    if (!parsed.ok) throw new Error(parsed.error);
    const [scene, chapter, project] = parsed.batch.changes;
    expect(scene.title).toBe("scene");
    // (the file of the chapter was numbered 02- when it was proposed: it is found again by its name)
    const named = [{ ...chapters[0] }, { ...chapters[1], name: "La traversée" }];
    expect(locate(named, scene, { projectTitle: "Le Grand Large" })).toMatchObject({ ok: true, place: { sceneId: "s3", title: "scene" } });
    expect(locate(named, chapter, { projectTitle: "Le Grand Large" })).toMatchObject({ ok: true, place: { sceneId: "s2", title: "chapter" } });
    expect(locate(named, project, { projectTitle: "Le Grand Large" })).toMatchObject({ ok: true, place: { sceneId: "s1", title: "project" } });
    // a title that has changed since the proposal is obsolete
    expect(locate(named, project, { projectTitle: "Autre" })).toMatchObject({ ok: false });
    expect(locate([{ ...named[0] }, { ...named[1], name: "Autre" }], chapter, {})).toMatchObject({ ok: false });
  });
});

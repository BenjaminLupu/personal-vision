// Revising in PersonalVision (BACKLOG.md, B39): the mode "Propose changes", and the proposals that the author's own typing makes. While
// the mode is on, what is typed in a scene does not change the files: it is compared with the text of the files (the base), and what
// differs is kept as proposals, in a batch of their own, in the same folder and of the same kind as Claude's and those of a Word
// document. They are accepted or refused in the Changes tab. With the mode off the proposals stay, and typing changes the text.
import { t } from "$lib/i18n";
import { applyChange, sceneLabelOf } from "$lib/exchange/locate";
import { decisionKey, type Batch, type Change } from "$lib/exchange/format";
import { changesFor } from "$lib/revision/changes";
import { diffBlocks } from "$lib/revision/diff";
import { activeEditor } from "./activeEditor.svelte";
import { doc, type Scene } from "./document.svelte";
import { exchange } from "./exchange.svelte";
import { settings } from "./settings.svelte";

/** What tells the batches that this application writes for the author's revisions (`source` of the batch). */
export const REVISION_SOURCE = "personalvision";

const KEY = "personalvision.revise.";
const DEVICE = "personalvision.device";

/** A short name of this computer, so that two computers that revise the same synchronised project write different batches. */
function deviceId(): string {
  try {
    const known = localStorage.getItem(DEVICE);
    if (known && /^[a-z0-9]{4,12}$/.test(known)) return known;
    const made = Math.random().toString(36).slice(2, 8);
    localStorage.setItem(DEVICE, made);
    return made;
  } catch {
    return "local";
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
/** `2026-10-11-1500`, the way the batches of proposals are named. */
const stamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;

/** What a list of changes says, whatever the order of the fields of each (what is in memory and what a file gives back are compared). */
const signatureOf = (changes: Change[]): string =>
  changes
    .map((c) => [c.id, c.file, c.scene, c.aroundBefore, c.before, c.after, c.aroundAfter, c.why, c.by ?? "", c.at ?? "", c.paragraphs ? "p" : "", c.title ?? "", c.call ?? ""].join(""))
    .join("");

class ReviseStore {
  /** The mode "Propose changes" is on, for the project that is open (kept for it, on this computer). */
  on = $state(false);
  /** Counts up for a scene whose editor has to be built again (a proposal of the author accepted or refused, the mode changed). */
  private rebuilt = $state<Record<string, number>>({});
  private all = $state(0);
  readonly session = "pv-" + deviceId();
  /** The proposals as last put in the batch by this store: when a reading of the folder says another thing, the editors are rebuilt. */
  private expected = "";

  constructor() {
    exchange.mySession = this.session;
    exchange.onDecided = (sceneIds) => this.rebuild(sceneIds);
    exchange.onRead = () => this.checkRead();
  }

  /** Changes when the editor of the scene must be built again: part of the key of the editor. */
  stamp(sceneId: string): string {
    return `${this.on ? "r" : "-"}${this.all}.${this.rebuilt[sceneId] ?? 0}`;
  }
  rebuild(sceneIds: Iterable<string>) {
    const next = { ...this.rebuilt };
    for (const id of sceneIds) next[id] = (next[id] ?? 0) + 1;
    this.rebuilt = next;
  }

  /** The mode of the project that was just opened. */
  load(projectPath: string | undefined) {
    this.expected = "";
    let on = false;
    try {
      on = !!projectPath && localStorage.getItem(KEY + projectPath) === "1";
    } catch {
      /* the mode is off */
    }
    this.on = on;
    this.all++;
  }
  reset() {
    this.titles = {};
    this.on = false;
    this.rebuilt = {};
    this.expected = "";
  }

  /** Turns the mode on or off: what was typed is reported first, and the editors are built again (they hold the text of the proposals
   * while the mode is on, the text of the files when it is off). */
  async set(on: boolean) {
    if (this.on === on) return;
    activeEditor.flushAll();
    this.on = on;
    try {
      const path = doc.project?.path;
      if (path) localStorage.setItem(KEY + path, on ? "1" : "0");
    } catch {
      /* it is not remembered */
    }
    this.all++;
    await exchange.flushFiles();
  }

  /** The batch that the author's revisions are in, if there is one that is not fully decided. */
  mine(): Batch | null {
    return exchange.batches.find((b) => b.session === this.session && b.source === REVISION_SOURCE) ?? null;
  }
  /** Whether the batch of that file name is this computer's revisions. */
  isMineName(name: string): boolean {
    return this.isMine(exchange.batches.find((b) => b.name === name));
  }
  /** Whether a batch is this computer's revisions. */
  isMine(batch: Batch | undefined): boolean {
    return !!batch && batch.session === this.session && batch.source === REVISION_SOURCE;
  }

  /** The pending revisions of the author in a scene, with where each is now (the text of the scene, or of one of its notes). */
  private mineIn(sceneId: string, note: string | undefined) {
    const mine = this.mine();
    if (!mine) return [];
    return exchange.placed.filter((c) => c.batch === mine.name && c.place!.sceneId === sceneId && c.place!.note === note && !c.place!.title && !c.change.call);
  }

  /** The paragraphs the editor of a note starts from: with the mode on, the text of the note with the revisions of the author put in. */
  blocksForNote(sceneId: string, label: string, paragraphs: string[]): string[] {
    if (!this.on) return paragraphs;
    const items = this.mineIn(sceneId, label).filter((c) => c.place!.count === undefined);
    if (!items.length) return paragraphs;
    items.sort((a, b) => b.place!.block - a.place!.block || b.place!.start - a.place!.start);
    let blocks = paragraphs;
    for (const item of items) blocks = applyChange(blocks, item.place!, item.change);
    return blocks;
  }

  /**
   * What the editor of a note holds now, reported to the document. As for a scene, what differs from the text of the files is kept as
   * proposals; but only changes inside a paragraph can be proposed for a note: when paragraphs are put in or taken out, the text of the
   * note is written as it is.
   */
  recordNote(sceneId: string, label: string, proposed: string[]) {
    const scene = doc.findScene(sceneId);
    const note = scene?.notes?.find((n) => n.label === label);
    if (!scene || !note) return;
    const direct = () => doc.setNoteText(sceneId, label, proposed);
    if (!this.on || note.paragraphs.every((p) => p.trim() === "")) return direct();
    const pairs = diffBlocks(note.paragraphs, proposed);
    if (pairs.some((p) => p.kind === "del" || p.kind === "ins")) return direct();
    let adopted: string[] | null = null;
    for (const p of pairs) {
      if (p.kind === "same" && note.paragraphs[p.base] !== proposed[p.prop]) {
        adopted ??= [...note.paragraphs];
        adopted[p.base] = proposed[p.prop];
      }
    }
    if (adopted) doc.setNoteText(sceneId, label, adopted);
    const named = sceneLabelOf(doc.chapters, sceneId);
    if (!named) return;
    const ctx = { chapters: doc.chapters, sceneId, file: named.file, scene: named.label, note: label };
    const { changes } = changesFor(note.paragraphs, proposed, ctx, pairs);
    this.put(ctx.file, ctx.scene, changes, (c) => c.file === ctx.file && c.scene === ctx.scene && !c.title && !c.call && this.noteOf(c) === label);
  }

  /** The note a waiting change of the author is in (undefined: the text of the scene). */
  private noteOf(change: Change): string | undefined {
    const mine = this.mine();
    return exchange.all.find((x) => x.batch === mine?.name && x.change.id === change.id)?.place?.note;
  }

  /** The paragraphs the editor of a scene starts from: with the mode on, the text of the files with the proposals of the author put in. */
  blocksFor(scene: Scene): string[] {
    if (!this.on) return scene.paragraphs;
    const mine = this.mine();
    if (!mine) return scene.paragraphs;
    const items = this.mineIn(scene.id, undefined);
    if (!items.length) return scene.paragraphs;
    // from the end, so that the places of the ones before do not move
    items.sort((a, b) => b.place!.block - a.place!.block || b.place!.start - a.place!.start);
    let blocks = scene.paragraphs;
    for (const item of items) blocks = applyChange(blocks, item.place!, item.change);
    return blocks;
  }

  /**
   * What the editor of a scene holds now (its `proposed` paragraphs), reported to the document. With the mode on the files do not
   * change: what differs from them is kept as proposals. A scene that has no text yet has nothing to propose against, and a change of
   * the bold or the italic alone is not followed: both are written as they are.
   */
  record(sceneId: string, proposed: string[]) {
    const scene = doc.findScene(sceneId);
    if (!scene) return;
    if (!this.on || scene.paragraphs.every((p) => p.trim() === "")) {
      doc.setSceneBlocks(sceneId, proposed);
      return;
    }
    const pairs = diffBlocks(scene.paragraphs, proposed);
    let adopted: string[] | null = null;
    for (const p of pairs) {
      if (p.kind === "same" && scene.paragraphs[p.base] !== proposed[p.prop]) {
        adopted ??= [...scene.paragraphs];
        adopted[p.base] = proposed[p.prop];
      }
    }
    if (adopted) doc.setSceneBlocks(sceneId, adopted);
    const named = sceneLabelOf(doc.chapters, sceneId);
    if (!named) return;
    const ctx = { chapters: doc.chapters, sceneId, file: named.file, scene: named.label };
    const { changes } = changesFor(scene.paragraphs, proposed, ctx, pairs);
    this.put(ctx.file, ctx.scene, changes, (c) => c.file === ctx.file && c.scene === ctx.scene && !c.title && !c.call && this.noteOf(c) === undefined);
  }

  /** Counts up for a title whose field has to show the title of the files again (its new text is now a proposal beside it). */
  private titles = $state<Record<string, number>>({});
  titleStamp(kind: "scene" | "chapter" | "project", id: string): number {
    return this.titles[kind + id] ?? 0;
  }

  /**
   * A title (of a scene, of a chapter, of the project) was edited. With the mode on, the title of the files stays and the new one is a
   * proposal (shown beside it, as those of Claude and of a Word document are); with the mode off it is the title.
   */
  setTitle(kind: "scene" | "chapter" | "project", id: string, value: string) {
    const direct = () => {
      if (kind === "scene") doc.setSceneTitle(id, value);
      else if (kind === "chapter") doc.setChapterName(id, value);
      else doc.setProjectTitle(value.trim());
    };
    if (!this.on) return direct();
    const chapter = kind === "scene" ? doc.chapterOf(id) : kind === "chapter" ? doc.chapters.find((c) => c.id === id) : doc.chapters.find((c) => c.filename);
    const base = kind === "scene" ? (doc.findScene(id)?.title ?? "") : kind === "chapter" ? (chapter?.name ?? "") : doc.projectTitle;
    const file = chapter?.filename;
    if (!file) return direct();
    const label = kind === "scene" ? sceneLabelOf(doc.chapters, id)?.label : kind === "chapter" ? "[chapter]" : "[project]";
    if (!label) return direct();
    const after = value.replace(/\s+/g, " ").trim();
    const drafts: Omit<Change, "id">[] = after && after !== base.trim() ? [{ file, scene: label, aroundBefore: "", before: base, after, aroundAfter: "", why: "", title: kind }] : [];
    this.put(file, label, drafts, (c) => c.title === kind && c.file === file && c.scene === label);
    this.titles = { ...this.titles, [kind + id]: (this.titles[kind + id] ?? 0) + 1 };
  }

  /** A text that comes from outside the editor (a replacement everywhere): with the mode on it is a revision like any other, and the
   * editor of the scene is built again to show it; with the mode off the text is written. */
  propose(sceneId: string, blocks: string[]) {
    if (!this.on) {
      doc.replaceSceneBlocks(sceneId, blocks);
      return;
    }
    this.record(sceneId, blocks);
    this.rebuild([sceneId]);
  }

  /** Puts the changes of one scene in the batch: the ones that were already there keep their identity. */
  private put(file: string, scene: string, drafts: Omit<Change, "id">[], own: (c: Change) => boolean) {
    const author = settings.author.trim();
    const now = new Date();
    const batch = this.mine();
    const decided = (c: Change) => !!batch && !!exchange.decisions[decisionKey(batch.name, c.id)];
    const ofScene = own;
    const before = batch?.changes ?? [];
    const waiting = before.filter((c) => ofScene(c) && !decided(c));
    // the same change, still being typed: the same place (what was taken out, and the words around it), whatever is put in
    const same = (a: Change, b: Omit<Change, "id">) => a.before === b.before && a.aroundBefore === b.aroundBefore && a.aroundAfter === b.aroundAfter && !!a.paragraphs === !!b.paragraphs;
    let next = 1 + Math.max(0, ...before.map((c) => Number(/^r(\d+)$/.exec(c.id)?.[1] ?? 0)));
    const claimed = new Set<string>();
    const fresh: Change[] = drafts.map((d) => {
      const kept = waiting.find((w) => !claimed.has(w.id) && same(w, d));
      if (kept) {
        claimed.add(kept.id);
        return { ...d, id: kept.id, ...(kept.by ? { by: kept.by } : {}), ...(kept.at ? { at: kept.at } : {}) };
      }
      return { ...d, id: `r${next++}`, ...(author ? { by: author } : {}), at: now.toISOString() };
    });
    const changes = [...before.filter((c) => decided(c) || !ofScene(c)), ...fresh];
    const signature = signatureOf(changes);
    if (batch && signatureOf(batch.changes) === signature) return;
    if (!changes.length) {
      this.expected = "";
      if (batch) exchange.dropBatch(batch.name);
      return;
    }
    this.expected = signature;
    if (batch) {
      exchange.putBatch({ ...batch, changes });
      return;
    }
    let name = `${stamp(now)}-pv-${this.session.slice(3)}.yaml`;
    for (let k = 2; exchange.batches.some((b) => b.name === name); k++) name = `${stamp(now)}-pv-${this.session.slice(3)}-${k}.yaml`;
    exchange.putBatch({
      name,
      session: this.session,
      by: author || "PersonalVision",
      created: now.toISOString(),
      request: t("Revisions made in PersonalVision"),
      changes,
      source: REVISION_SOURCE
    });
  }

  /** The folder was read again: if the batch of the author's revisions is not what this store put there, the editors are built again. */
  private checkRead() {
    const mine = this.mine();
    const signature = mine ? signatureOf(mine.changes) : "";
    if (signature === this.expected) return;
    this.expected = signature;
    if (this.on) this.all++;
  }
}

export const revise = new ReviseStore();

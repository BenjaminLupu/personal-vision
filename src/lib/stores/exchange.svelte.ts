// What Claude and the author exchange through the project folder (PROTOCOLE-IA.md): the lock Claude
// sets while it works on the text, and the modifications it proposes. This store holds what the files
// say and what the author decided; the panels, the banner and the editors read it.
import { t, tn } from "$lib/i18n";
import * as api from "$lib/project/api";
import { applyChange, blocksOf, insertCall, locate, type Place } from "$lib/exchange/locate";
import { callLabels, newLabel, withoutCall } from "$lib/project/notes";
import {
  decisionKey,
  claudeWindowOpen,
  lockHeld,
  parseAck,
  parseBatch,
  parseDecisions,
  parseEdits,
  parseHandled,
  parseLock,
  parseNoted,
  serializeAck,
  serializeBatch,
  serializeDecisions,
  type Ack,
  type Batch,
  type Change,
  type Decision,
  type Decisions,
  type Lock
} from "$lib/exchange/format";
import { keepEdits, setEdit, withEdit } from "$lib/exchange/edits";
import { activeEditor } from "./activeEditor.svelte";
import { comments } from "./comments.svelte";
import { rightTabs } from "./rightTabs.svelte";
import { anchorOfClaudeComment } from "$lib/comments/fromClaude";
import { plainText } from "$lib/project/inline";
import { doc } from "./document.svelte";
import { toast } from "./toast.svelte";

/** A proposed modification that is still waiting for the author. `place` is null (and `reason` says why) when it is obsolete. */
export type PendingChange = {
  key: string;
  batch: string;
  /** The change as the author sees it: its `after` is the author's correction when there is one. */
  change: Change;
  /** The text the proposal brought (before any correction). */
  proposed: string;
  /** The author corrected the proposed text. */
  edited: boolean;
  chapterId: string | null;
  place: Place | null;
  reason: string;
};

/** How a stretch of Claude's work on the text ended: it finished, the author took over, or the lock ran out. */
export type Ending = { task: string; how: "done" | "taken" | "expired" };

export const lockedMessage = () => t("Claude is working on the text: it is read-only. You can “Take back control” at any time.");

const sceneOrder = () => new Map(doc.chapters.flatMap((c, ci) => c.scenes.map((s, si) => [s.id, ci * 100000 + si] as const)));

class ExchangeStore {
  lock = $state<Lock | null>(null);
  ack = $state<Ack | null>(null);
  batches = $state<Batch[]>([]);
  refused = $state<{ name: string; error: string }[]>([]);
  decisions = $state<Decisions>({});
  /** The corrections the author made to the text of proposals not decided yet, by key (see `edits.ts`); kept in the file of the decisions. */
  edits = $state<Record<string, string>>({});
  /** Reports to the store the correction that is being typed in the page, right away (set by the editor of the green text that has it). */
  editFlusher: (() => void) | null = null;
  /** The proposal whose green text is being corrected in the page: its text is shown even when the correction empties it. */
  editingKey = $state<string | null>(null);
  /** Counts the changes of the corrections that did not come from the editor of the page (a restored text, a file read again): the page draws the green text again. */
  editRev = $state(0);
  private editTimer: ReturnType<typeof setTimeout> | undefined;
  /** The clock the lock is judged by: it ticks while a lock exists, so one that runs out is noticed. */
  now = $state(Date.now());
  /** The last stretch of work that ended, for the notification and the Claude tab. */
  ending = $state<Ending | null>(null);
  /** The proposal the panel shows, by key; the first one when none (or one that was treated). */
  currentKey = $state<string | null>(null);
  /** New proposals appeared (and Claude is not working on the text): the page goes to the first one. A new object each time. */
  arrival = $state<{ key: string } | null>(null);
  /** The identities of the changes of Word documents that were dealt with (accepted or refused): importing the document again does not bring them back. */
  wordHandled = new Set<string>();
  /** The comments of Claude that were made into comments of the project, by key (kept with the decisions). */
  private noted = new Set<string>();
  private noting = false;
  /** The proposal under the pointer, framed in the text (set by the small buttons that appear there). */
  hotKey = $state<string | null>(null);
  /** The session of the batch that the author's own revisions are written in (set by `revise`): its changes are not "arrivals". */
  mySession = "";
  /** Told when proposals of the author's own revisions were accepted or refused (the scenes they are in), and when the folder was read. */
  onDecided: ((sceneIds: Set<string>) => void) | null = null;
  onRead: (() => void) | null = null;
  /**
   * Batches that this application writes itself (the author's revisions, B39) and that are not on the disk yet, by file name: the text
   * of the batch to write, or null to remove the file. What is here wins over what a reading of the folder says, until it is written.
   */
  private unwritten = new Map<string, Batch | null>();
  private writeTimer: ReturnType<typeof setTimeout> | undefined;

  private ticker: ReturnType<typeof setInterval> | undefined;
  private sweeping = false;
  /** When Claude last held its lock (0: never this time): a chapter that changes within a minute of it was written behind the proposals. */
  private lastHeld = 0;
  /** Whether the chapter files are read-only now (null: not known yet, for this project). */
  private protectedFiles: boolean | null = null;
  private wasLocked = false;
  /** The proposals already seen, so that only a new one counts as an arrival; the first reading of a project only takes stock. */
  private known = new Set<string>();
  private primed = false;
  private wasLock: Lock | null = null;
  private acknowledged = "";
  private warned = new Set<string>();
  /** The author took over this session (the ack says so): the text is theirs again. */
  private takenOver = (lock: Lock | null) => !!lock && this.ack?.state === "revoked" && this.ack.session === lock.session;

  /** Claude is working on the text: it is read-only. */
  get locked(): boolean {
    return lockHeld(this.lock, this.now) && !this.takenOver(this.lock);
  }

  /** Claude is at work, or just was: a change of a chapter file now was not made through the proposals. */
  claudeWindow(): boolean {
    return claudeWindowOpen(this.lock, this.lastHeld, Date.now());
  }

  /** Every proposal not yet decided, with where it belongs now (or why it no longer belongs anywhere). */
  all = $derived.by((): PendingChange[] => {
    const order = sceneOrder();
    const out: (PendingChange & { sort: number[] })[] = [];
    for (const batch of this.batches) {
      for (const change of batch.changes) {
        const key = decisionKey(batch.name, change.id);
        if (this.decisions[key]) continue;
        const found = locate(doc.chapters, change, { projectTitle: doc.projectTitle });
        const edit = this.edits[key];
        if (found.ok) {
          const { place } = found;
          // the notes of a scene come after its text, in the order of the notes
          const noteAt = place.note ? (doc.findScene(place.sceneId)?.notes ?? []).findIndex((n) => n.label === place.note) : -1;
          out.push({
            key, batch: batch.name, change: withEdit(change, edit), proposed: change.after, edited: edit !== undefined, place, reason: "",
            chapterId: doc.chapterOf(place.sceneId)?.id ?? null,
            sort: [order.get(place.sceneId) ?? 0, place.note ? 1_000_000 + Math.max(noteAt, 0) * 1000 + place.block : place.block, place.start]
          });
        } else {
          out.push({ key, batch: batch.name, change: withEdit(change, edit), proposed: change.after, edited: edit !== undefined, place: null, reason: found.reason, chapterId: null, sort: [Infinity, 0, 0] });
        }
      }
    }
    out.sort((a, b) => a.sort[0] - b.sort[0] || a.sort[1] - b.sort[1] || a.sort[2] - b.sort[2]);
    return out;
  });

  /** The ones that can be validated, in reading order. */
  get placed(): PendingChange[] {
    return this.all.filter((c) => c.place);
  }
  /** The ones that no longer fit the text. */
  get obsolete(): PendingChange[] {
    return this.all.filter((c) => !c.place);
  }
  get current(): PendingChange | null {
    const placed = this.placed;
    return placed.find((c) => c.key === this.currentKey) ?? placed[0] ?? null;
  }
  /** How many waiting proposals each scene has (for the navigation's badges). */
  get perScene(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const c of this.placed) counts.set(c.place!.sceneId, (counts.get(c.place!.sceneId) ?? 0) + 1);
    return counts;
  }

  /** The title change waiting for a scene or a chapter (to show it on the title); a chapter is named by the id of the chapter. */
  titleChange(kind: "chapter" | "scene" | "project", id: string): PendingChange | null {
    return this.placed.find((c) => c.place?.title === kind && (kind === "project" ? true : kind === "scene" ? c.place.sceneId === id : c.chapterId === id)) ?? null;
  }

  select(key: string) {
    this.currentKey = key;
  }
  /** Moves to the next (or previous) proposal in reading order, wrapping around. */
  step(by: 1 | -1): PendingChange | null {
    const placed = this.placed;
    if (!placed.length) return null;
    const i = placed.findIndex((c) => c.key === this.current?.key);
    const next = placed[(i + by + placed.length) % placed.length];
    this.currentKey = next.key;
    return next;
  }

  /** Reads the files again: the lock, the proposals, the decisions. */
  async refresh() {
    if (!api.inTauri() || !doc.project) return;
    const files = await api.readExchange();
    this.lock = parseLock(files.lock);
    this.ack = parseAck(files.ack);
    this.decisions = parseDecisions(files.decisions);
    if (this.editTimer === undefined) {
      // (a correction not written yet is newer than the file)
      const read = parseEdits(files.decisions);
      if (JSON.stringify(read) !== JSON.stringify(this.edits)) {
        this.edits = read;
        this.editRev++;
      }
    }
    this.wordHandled = new Set(parseHandled(files.decisions));
    this.noted = new Set(parseNoted(files.decisions));
    const batches: Batch[] = [];
    const refused: { name: string; error: string }[] = [];
    for (const f of files.proposals) {
      const r = parseBatch(f.name, f.text);
      if (r.ok) batches.push(r.batch);
      else refused.push({ name: r.name, error: r.error });
    }
    // (what this application has not written yet is newer than the file)
    for (const [name, batch] of this.unwritten) {
      const at = batches.findIndex((b) => b.name === name);
      if (batch === null) {
        if (at >= 0) batches.splice(at, 1);
      } else if (at >= 0) batches[at] = batch;
      else batches.push(batch);
    }
    batches.sort((a, b) => a.name.localeCompare(b.name));
    this.batches = batches;
    this.refused = refused;
    for (const r of refused) {
      if (this.warned.has(r.name)) continue;
      this.warned.add(r.name);
      toast.show(t("A batch of proposals from Claude is refused: {error}", { error: r.error }));
    }
    await this.acknowledge();
    this.watchTime();
    this.settle();
    this.noteArrivals();
    this.onRead?.();
    await this.sweepLock();
    await this.takeComments();
    // a batch whose changes were all decided but not moved yet (the application stopped in between)
    if (this.batches.some((b) => this.dealtWith(b))) await this.persist();
  }

  /** Nothing of this batch is waiting: every change is decided, and every comment is among the comments of the project. */
  private dealtWith(b: Batch): boolean {
    return b.changes.every((c) => this.decisions[decisionKey(b.name, c.id)]) && (b.comments ?? []).every((c) => this.noted.has(decisionKey(b.name, c.id)));
  }

  /**
   * What Claude points out without proposing a correction becomes comments of the project, once each. It waits while Claude works (the
   * text must stay as it is under its eyes) and until the comments of the project are read; it is not done when some of them cannot be
   * read, since writing the file would lose those.
   */
  async takeComments() {
    if (this.noting || this.locked || !comments.ready) return;
    const waiting = this.batches.flatMap((b) => (b.comments ?? []).map((c) => ({ batch: b, comment: c, key: decisionKey(b.name, c.id) }))).filter((w) => !this.noted.has(w.key));
    if (!waiting.length) return;
    if (comments.problems.length) {
      if (!this.warned.has("comments.yaml")) {
        this.warned.add("comments.yaml");
        toast.show(t("The comments of Claude are not added: some comments of the project cannot be read."), { lasts: 10000 });
      }
      return;
    }
    this.noting = true;
    try {
      const { added, written } = await comments.addFromClaude(
        waiting.map((w) => ({
          anchor: anchorOfClaudeComment(doc.chapters, w.comment, doc.projectTitle),
          body: w.comment.body,
          by: w.batch.by,
          at: w.batch.created || new Date().toISOString()
        }))
      );
      if (!written) return;
      for (const w of waiting) this.noted.add(w.key);
      if (added.length) {
        toast.show(tn(added.length, "{n} comment of Claude is added.", "{n} comments of Claude are added."));
        if (!this.placed.length) rightTabs.openTab("comments");
      }
      await this.persist();
    } finally {
      this.noting = false;
    }
  }

  /** New proposals that appeared since the last reading: while Claude works they wait (the text is not to be moved
   * under the author's eyes), and count once the lock is lifted. The first one, in reading order, becomes the current one. */
  private noteArrivals() {
    // (the author's own revisions are made by the author: the page does not go to them)
    const mine = this.mySession ? this.batches.filter((b) => b.session === this.mySession).map((b) => decisionKey(b.name, "")) : [];
    const keys = this.placed.filter((c) => !mine.some((stem) => c.key.startsWith(stem))).map((c) => c.key);
    if (!this.primed) {
      this.known = new Set(keys);
      this.primed = true;
      return;
    }
    if (this.locked) return;
    const fresh = keys.filter((k) => !this.known.has(k));
    for (const k of keys) this.known.add(k);
    if (fresh.length) {
      this.currentKey = keys[0];
      this.arrival = { key: keys[0] };
    }
  }

  /** Puts a batch that this application writes itself (new, or changed): it is in memory at once, and written a moment later. */
  putBatch(batch: Batch) {
    const at = this.batches.findIndex((b) => b.name === batch.name);
    this.batches = at < 0 ? [...this.batches, batch].sort((a, b) => a.name.localeCompare(b.name)) : this.batches.map((b, i) => (i === at ? batch : b));
    this.unwritten.set(batch.name, batch);
    this.scheduleWrite();
  }

  /** Takes a batch that this application wrote out of the folder (it has no change left). */
  dropBatch(name: string) {
    this.batches = this.batches.filter((b) => b.name !== name);
    this.unwritten.set(name, null);
    this.scheduleWrite();
  }

  private scheduleWrite() {
    clearTimeout(this.writeTimer);
    this.writeTimer = setTimeout(() => void this.flushFiles(), 400);
  }

  /** Batches of this application's own revisions that are not on the disk yet. */
  get hasUnwritten(): boolean {
    return this.unwritten.size > 0;
  }

  /** Writes what is waiting to be written (also before the project is closed). */
  async flushFiles() {
    clearTimeout(this.writeTimer);
    if (!this.unwritten.size || !api.inTauri() || !doc.project) {
      this.unwritten.clear();
      return;
    }
    const todo = [...this.unwritten];
    for (const [name, batch] of todo) {
      try {
        if (batch === null) await api.deleteExchange(`proposals/${name}`);
        else {
          const { name: _name, ...rest } = batch;
          await api.writeExchange(`proposals/${name}`, serializeBatch(rest));
        }
        if (this.unwritten.get(name) === batch) this.unwritten.delete(name); // (not changed again while it was written)
      } catch (e) {
        toast.show(api.describeError(e));
        this.unwritten.delete(name);
      }
    }
  }

  /** The application is open and sees the lock: it says so (once per session), which tells Claude it can start. */
  private async acknowledge() {
    const lock = this.lock;
    if (!lock || !lockHeld(lock, Date.now()) || this.acknowledged === lock.session) return;
    if (this.ack?.session === lock.session) {
      this.acknowledged = lock.session;
      return;
    }
    this.acknowledged = lock.session;
    const ack: Ack = { session: lock.session, state: "locked", at: new Date().toISOString() };
    this.ack = ack;
    try {
      await api.writeExchange("lock-ack.yaml", serializeAck(ack));
    } catch (e) {
      toast.show(api.describeError(e));
    }
  }

  /**
   * A lock that has run out is ignored, but the file stays: Claude, with only a tool that writes files, cannot always delete
   * it. The application can, so it does (the file is then read again by the watcher of the folder). It is done after the end
   * of the work was noticed (`settle`), which looks at the lock.
   */
  private async sweepLock() {
    const lock = this.lock;
    if (!lock || lockHeld(lock, Date.now()) || this.sweeping) return;
    this.sweeping = true;
    try {
      await api.sweepLock();
    } catch {
      /* the file stays: it is ignored all the same */
    } finally {
      this.sweeping = false;
    }
  }

  /** The clock only runs while there is a lock to watch. */
  private watchTime() {
    const needed = !!this.lock && lockHeld(this.lock, Date.now());
    if (needed && !this.ticker) {
      this.ticker = setInterval(() => {
        this.settle();
        this.watchTime(); // stops itself once the lock is gone or has run out
        void this.sweepLock();
      }, 1000);
    } else if (!needed && this.ticker) {
      clearInterval(this.ticker);
      this.ticker = undefined;
    }
  }

  /** Notices when Claude's work on the text starts or ends. */
  private settle() {
    this.now = Date.now();
    if (lockHeld(this.lock, this.now)) this.lastHeld = this.now;
    const locked = this.locked;
    this.protect(locked);
    if (locked) {
      this.wasLock = this.lock;
      this.ending = null;
    } else if (this.wasLocked) {
      const lock = this.wasLock;
      const how = this.takenOver(lock) ? "taken" : this.lock && !lockHeld(this.lock, this.now) ? "expired" : "done";
      this.ending = { task: lock?.task ?? "", how };
    }
    this.wasLocked = locked;
  }

  /**
   * While Claude holds its lock the chapter files are read-only, so that a write that does not go through the proposals is
   * refused by the system and Claude sees it at once; they are writable again when the lock is lifted, run out, or taken back.
   * Done once per change (and once when a project is opened, so that a file left read-only by a crash is freed).
   */
  private protect(locked: boolean) {
    if (!api.inTauri() || !doc.project || this.protectedFiles === locked) return;
    this.protectedFiles = locked;
    const names = doc.chapters.filter((c) => !c.unloaded && c.filename).map((c) => c.filename!);
    void api.setChaptersReadOnly(names, locked).catch(() => {
      this.protectedFiles = null; // (tried again at the next reading)
    });
  }

  /** Frees the chapter files before the project (or the window) is closed: none is left read-only. */
  async release() {
    this.editFlusher?.();
    await this.writeEdits();
    await this.flushFiles();
    if (this.protectedFiles !== true || !api.inTauri() || !doc.project) return;
    this.protectedFiles = false;
    const names = doc.chapters.filter((c) => !c.unloaded && c.filename).map((c) => c.filename!);
    try {
      await api.setChaptersReadOnly(names, false);
    } catch {
      /* it is done again when the project is opened */
    }
  }

  /** "Reprendre la main": tells Claude to stop (it reads this before each deposit), and the text is the author's again. */
  async takeBack() {
    const lock = this.lock;
    if (!lock) return;
    const ack: Ack = { session: lock.session, state: "revoked", at: new Date().toISOString() };
    this.ack = ack;
    this.settle();
    try {
      await api.writeExchange("lock-ack.yaml", serializeAck(ack));
    } catch (e) {
      toast.show(api.describeError(e));
    }
  }

  /** The author corrected the proposed text (the green text of the page) of a proposal: it replaces it when the proposal is accepted. */
  setEdit(key: string, text: string) {
    const item = this.all.find((c) => c.key === key);
    if (!item || this.locked) return;
    const next = setEdit(this.edits, key, text, item.proposed);
    if (next[key] === this.edits[key]) return; // (nothing changed: both without a correction, or the same one)
    this.edits = next;
    this.scheduleEditsWrite();
  }
  /** The proposed text comes back, the correction is forgotten. */
  restoreEdit(key: string) {
    if (!(key in this.edits)) return;
    const { [key]: _gone, ...rest } = this.edits;
    this.edits = rest;
    this.editRev++; // (the page shows the proposed text again)
    this.scheduleEditsWrite();
  }
  private scheduleEditsWrite() {
    clearTimeout(this.editTimer);
    this.editTimer = setTimeout(() => void this.writeEdits(), 400);
  }
  /** Writes the corrections with the decisions (also before a decision, a save, or the closing of the project). */
  async writeEdits() {
    if (this.editTimer === undefined) return;
    clearTimeout(this.editTimer);
    this.editTimer = undefined;
    if (!api.inTauri() || !doc.project) return;
    try {
      await api.writeExchange("decisions.yaml", serializeDecisions(this.decisions, this.wordHandled, this.edits, this.noted));
    } catch (e) {
      toast.show(api.describeError(e));
    }
  }

  /** Validate (accept) or refuse proposals; they are decided in reading order, each one placed again after the one before. */
  async decide(keys: string[], decision: Decision) {
    if (this.locked) {
      toast.show(t("Claude is still working on the text: accept or refuse afterwards."));
      return;
    }
    this.editFlusher?.(); // (a correction being typed counts: it is what is accepted)
    activeEditor.flushAll();
    let skipped = 0;
    const mineScenes = new Set<string>();
    for (const key of keys) {
      const item = this.all.find((c) => c.key === key);
      if (!item) continue;
      if (item.place && this.mySession && this.batches.find((b) => b.name === item.batch)?.session === this.mySession) mineScenes.add(item.place.sceneId);
      if (decision === "accepted") {
        if (!item.place) {
          skipped++;
          continue;
        }
        const scene = doc.findScene(item.place.sceneId);
        if (!scene) {
          skipped++;
          continue;
        }
        if (item.place.title) {
          // the title of a scene, of a chapter or of the project (B37, B41)
          if (item.place.title === "scene") doc.setSceneTitle(scene.id, item.change.after);
          else if (item.place.title === "project") doc.setProjectTitle(item.change.after.trim());
          else {
            const owner = doc.chapterOf(scene.id);
            if (owner) doc.setChapterName(owner.id, item.change.after);
          }
        } else if (item.change.call === "remove" && item.place.call) {
          // the call of a note is taken out, and the note with it (B41)
          doc.replaceSceneBlocks(scene.id, withoutCall(scene.paragraphs, item.place.call));
          doc.deleteNote(scene.id, item.place.call);
        } else if (item.change.call === "add") {
          // a call is put in, with a note that has the text of the proposal (B41)
          const taken = [...callLabels(scene.paragraphs), ...(scene.notes ?? []).map((n) => n.label)];
          const label = newLabel(taken);
          const blocks = [...scene.paragraphs];
          blocks[item.place.block] = insertCall(blocks[item.place.block], item.place.start, label);
          doc.replaceSceneBlocks(scene.id, blocks);
          doc.replaceNoteText(scene.id, label, blocksOf(item.change.after));
        } else if (item.place.note) {
          const note = scene.notes?.find((n) => n.label === item.place!.note);
          if (!note) {
            skipped++;
            continue;
          }
          // (the comments that lie on the passage follow the new text: told before, settled after)
          const settle = comments.followChange(scene.id, note.label, item.place.block, { start: item.place.start, end: item.place.end, newLength: plainText(item.change.after).length });
          doc.replaceNoteText(scene.id, note.label, applyChange(note.paragraphs, item.place, item.change));
          settle();
        } else if (item.change.paragraphs) {
          const settle = comments.followParagraphs(scene.id, item.place.block, item.place.count ?? 0, blocksOf(item.change.after).length);
          doc.replaceSceneBlocks(scene.id, applyChange(scene.paragraphs, item.place, item.change));
          settle();
        } else {
          const settle = comments.followChange(scene.id, undefined, item.place.block, { start: item.place.start, end: item.place.end, newLength: plainText(item.change.after).length });
          doc.replaceSceneBlocks(scene.id, applyChange(scene.paragraphs, item.place, item.change));
          settle();
        }
      }
      if (this.batches.find((b) => b.name === item.batch)?.source === "word") this.wordHandled.add(item.change.id);
      // keep the panel where it is: on the next one, not back at the first
      if (this.currentKey === key) this.currentKey = null;
      this.decisions = { ...this.decisions, [key]: decision };
      if (key in this.edits) this.edits = keepEdits(this.edits, Object.keys(this.edits).filter((k) => k !== key)); // (a decided proposal needs no correction)
    }
    await this.persist();
    if (mineScenes.size) this.onDecided?.(mineScenes);
    if (skipped) toast.show(tn(skipped, "{n} change no longer applies to the text and is left as it is.", "{n} changes no longer apply to the text and are left as they are."));
  }

  /** Forgets an obsolete proposal (it is recorded as refused). */
  dismissObsolete() {
    return this.decide(this.obsolete.map((c) => c.key), "rejected");
  }

  /** Writes the decisions, and moves the batches that are fully decided to the archive. */
  private async persist() {
    clearTimeout(this.editTimer); // (the corrections are written with them)
    this.editTimer = undefined;
    try {
      const done = this.batches.filter((b) => this.dealtWith(b));
      if (done.length) await this.flushFiles(); // (the batch is archived as it is in memory)
      for (const b of done) {
        await api.archiveBatch(b.name);
        const stem = decisionKey(b.name, "");
        this.decisions = Object.fromEntries(Object.entries(this.decisions).filter(([k]) => !k.startsWith(stem)));
        this.noted = new Set([...this.noted].filter((k) => !k.startsWith(stem)));
      }
      if (done.length) this.batches = this.batches.filter((b) => !done.includes(b));
      await api.writeExchange("decisions.yaml", serializeDecisions(this.decisions, this.wordHandled, this.edits, this.noted));
    } catch (e) {
      toast.show(api.describeError(e));
    }
  }

  /** The project was closed. */
  reset() {
    clearInterval(this.ticker);
    clearTimeout(this.writeTimer);
    this.unwritten.clear();
    this.ticker = undefined;
    this.lock = null;
    this.ack = null;
    this.batches = [];
    this.refused = [];
    this.decisions = {};
    clearTimeout(this.editTimer);
    this.editTimer = undefined;
    this.edits = {};
    this.noted = new Set();
    this.editFlusher = null;
    this.ending = null;
    this.currentKey = null;
    this.arrival = null;
    this.known = new Set();
    this.primed = false;
    this.wasLocked = false;
    this.wasLock = null;
    this.acknowledged = "";
    this.warned.clear();
    this.lastHeld = 0;
    this.protectedFiles = null;
  }
}

export const exchange = new ExchangeStore();

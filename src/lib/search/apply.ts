// Replacing in the novel (GUIDE.md, A4): one occurrence at a time (Valider), or all
// of them after a confirmation, with a command to undo the last global replacement.
// The new text goes into the document like any typing, so the usual save writes
// the files; the editors of the scenes that changed are built again from it.
// The footnotes (B11) are part of the text: they are replaced like the rest.
import { t, tn } from "$lib/i18n";
import { doc } from "$lib/stores/document.svelte";
import { exchange, lockedMessage } from "$lib/stores/exchange.svelte";
import { search } from "$lib/stores/search.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { revise } from "$lib/stores/revise.svelte";
import { SceneMap, diffBlocks } from "$lib/revision/diff";
import { toast } from "$lib/stores/toast.svelte";
import * as api from "$lib/project/api";
import { callLabels } from "$lib/project/notes";
import { blockText, makeReplacer, type Hit, type Replacer } from "./engine";
import { replaceInScene } from "./replace";
import { reveal } from "./reveal";

type NoteChange = { label: string; before: string[]; after: string[] };
type SceneChange = { sceneId: string; before: string[]; after: string[]; notes: NoteChange[] };

const same = (a: string[], b: string[]) => a.join("\n") === b.join("\n");

/** The last global replacement, kept so it can be undone (until the project is closed). */
let lastGlobal: SceneChange[] = [];

/** The project was closed: the last global replacement can no longer be undone. */
export function clearGlobalUndo() {
  lastGlobal = [];
  search.hasGlobalUndo = false;
}

/** (With the mode "Propose changes" on, a replacement is a revision: the text of the files is not changed, the proposals are.) */
const setParagraphs = (sceneId: string, paragraphs: string[]) => revise.propose(sceneId, paragraphs);

/** Nothing is replaced while Claude works on the text. */
function refusedWhileLocked(): boolean {
  if (!exchange.locked) return false;
  toast.show(lockedMessage());
  return true;
}

function replacer() {
  return makeReplacer(search.query, search.options, search.replacement);
}

/** Valider: replaces the current occurrence, then moves on to the next one. */
export async function replaceCurrent() {
  if (refusedWhileLocked()) return;
  const hit = search.current;
  const run = replacer();
  if (!hit || !run) return;
  activeEditor.flushAll();
  if (hit.note) {
    await replaceCurrentInNote(hit, run);
    return;
  }
  const scene = doc.findScene(hit.sceneId);
  if (!scene) return;
  // (with the mode "Propose changes" on, the text that is replaced is the one of the editor: the place of the occurrence is laid on it)
  const blocks = revise.blocksFor(scene);
  let at = { block: hit.block, start: hit.start };
  if (blocks !== scene.paragraphs) {
    const spot = new SceneMap(diffBlocks(scene.paragraphs, blocks)).toProposed(hit.block, hit.start);
    if (!spot) {
      toast.show(t("This text is a proposed change: accept or refuse it before replacing it."));
      return;
    }
    at = { block: spot.block, start: spot.offset };
  }
  const done = replaceInScene(blocks, run, at);
  if (!done.count) return;
  const written = run(blockText(blocks[at.block] ?? "")).find((r) => r.start === at.start)?.text ?? "";
  const emptied = done.paragraphs.length < blocks.length; // the block had nothing left and went
  setParagraphs(hit.sceneId, done.paragraphs);
  // next: the first occurrence after what was just written (which may itself match the search)
  search.selectAfter(hit.sceneId, hit.part, hit.block, emptied ? 0 : hit.start + written.length);
  await reveal(search.current);
}

/** Valider on an occurrence in a footnote (the text of a note is read without calls in it). */
async function replaceCurrentInNote(hit: Hit, run: NonNullable<ReturnType<typeof replacer>>) {
  const note = doc.findScene(hit.sceneId)?.notes?.find((n) => n.label === hit.note);
  if (!note) return;
  const done = replaceInScene(note.paragraphs, run, { block: hit.block, start: hit.start }, false);
  if (!done.count) return;
  const written = run(blockText(note.paragraphs[hit.block], { notes: false })).find((r) => r.start === hit.start)?.text ?? "";
  const emptied = done.paragraphs.length < note.paragraphs.length;
  doc.replaceNoteText(hit.sceneId, note.label, done.paragraphs);
  search.selectAfter(hit.sceneId, hit.part, hit.block, emptied ? 0 : hit.start + written.length);
  await reveal(search.current);
}

/** Tout remplacer: counts, asks, replaces everywhere. */
export async function replaceAll() {
  if (refusedWhileLocked()) return;
  const run = replacer();
  if (!run) return;
  await replaceEverywhere(run, {
    title: t("Replace all"),
    ok: t("Replace"),
    none: t("No match to replace."),
    plan: (total, chapters) => t("{done} in {chapters}.", { done: tn(total, "{n} replacement", "{n} replacements"), chapters: tn(chapters, "{n} chapter", "{n} chapters") }),
    done: (total, chapters) => t("{done} in {chapters}.", { done: tn(total, "{n} replacement made", "{n} replacements made"), chapters: tn(chapters, "{n} chapter", "{n} chapters") })
  });
}

/** What a replacement in the whole novel says: the title and the button of the question, and the messages. */
export type EverywhereWords = {
  title: string;
  ok: string;
  none: string;
  plan: (total: number, chapters: number) => string;
  done: (total: number, chapters: number) => string;
};

/** Replaces, in every scene and note of the loaded chapters, what `run` finds, after a question that says how many replacements and where; the
 * last one can be undone (`undoGlobal`). Used by "Replace all" and by the tool of the no-break spaces. */
export async function replaceEverywhere(run: Replacer, words: EverywhereWords) {
  if (refusedWhileLocked()) return;
  activeEditor.flushAll();
  const changes: SceneChange[] = [];
  const chapters = new Set<string>();
  let total = 0;
  for (const chapter of doc.chapters) {
    if (chapter.unloaded) continue;
    for (const scene of chapter.scenes) {
      const blocks = revise.blocksFor(scene);
      const done = replaceInScene(blocks, run);
      // the notes that have a call are part of the novel too
      const called = new Set(callLabels(scene.paragraphs));
      const notes: NoteChange[] = [];
      for (const note of scene.notes ?? []) {
        if (!called.has(note.label)) continue;
        const inNote = replaceInScene(note.paragraphs, run, undefined, false);
        if (!inNote.count) continue;
        total += inNote.count;
        notes.push({ label: note.label, before: [...note.paragraphs], after: inNote.paragraphs });
      }
      if (!done.count && !notes.length) continue;
      total += done.count;
      chapters.add(chapter.id);
      changes.push({ sceneId: scene.id, before: [...blocks], after: done.paragraphs, notes });
    }
  }
  if (!total) {
    toast.show(words.none);
    return;
  }
  const message = words.plan(total, chapters.size) + "\n\n" + t("You will be able to undo the last global replacement.");
  if (!(await api.confirmReplaceAll(message, words.title, words.ok))) return;
  activeEditor.flushAll(); // typing during the question
  const noteText = (c: SceneChange, n: NoteChange) => doc.findScene(c.sceneId)?.notes?.find((x) => x.label === n.label)?.paragraphs ?? [];
  const fresh = changes.filter((c) => {
    const scene = doc.findScene(c.sceneId);
    return !!scene && same(revise.blocksFor(scene), c.before) && c.notes.every((n) => same(noteText(c, n), n.before));
  });
  for (const change of fresh) {
    if (!same(change.before, change.after)) setParagraphs(change.sceneId, change.after);
    for (const n of change.notes) doc.replaceNoteText(change.sceneId, n.label, n.after);
  }
  lastGlobal = fresh;
  search.hasGlobalUndo = fresh.length > 0;
  toast.show(words.done(total, chapters.size));
}

/** Annuler le dernier remplacement global: every scene it changed gets its text back, unless it was
 * edited since (it would lose that typing). */
export function undoGlobal() {
  if (refusedWhileLocked()) return;
  if (!lastGlobal.length) return;
  activeEditor.flushAll();
  let restored = 0;
  let kept = 0;
  for (const change of lastGlobal) {
    const scene = doc.findScene(change.sceneId);
    const untouched = (n: NoteChange) => same(scene?.notes?.find((x) => x.label === n.label)?.paragraphs ?? [], n.after);
    if (scene && same(revise.blocksFor(scene), change.after) && change.notes.every(untouched)) {
      if (!same(change.before, change.after)) setParagraphs(change.sceneId, change.before);
      for (const n of change.notes) doc.replaceNoteText(change.sceneId, n.label, n.before);
      restored++;
    } else kept++;
  }
  lastGlobal = [];
  search.hasGlobalUndo = false;
  toast.show(
    kept
      ? t("{restored}; {kept}.", {
          restored: tn(restored, "{n} scene restored", "{n} scenes restored"),
          kept: tn(kept, "{n} changed since, left as it is", "{n} changed since, left as they are")
        })
      : t("Last global replacement undone.")
  );
}

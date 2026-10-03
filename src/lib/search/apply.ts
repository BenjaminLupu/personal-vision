// Replacing in the novel (GUIDE.md, A4): one occurrence at a time (Valider), or all
// of them after a confirmation, with a command to undo the last global replacement.
// The new text goes into the document like any typing, so the usual save writes
// the files; the editors of the scenes that changed are built again from it.
import { t, tn } from "$lib/i18n";
import { doc } from "$lib/stores/document.svelte";
import { exchange, lockedMessage } from "$lib/stores/exchange.svelte";
import { search } from "$lib/stores/search.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { toast } from "$lib/stores/toast.svelte";
import * as api from "$lib/project/api";
import { blockText, makeReplacer } from "./engine";
import { replaceInScene } from "./replace";
import { reveal } from "./reveal";

type SceneChange = { sceneId: string; before: string[]; after: string[] };

/** The last global replacement, kept so it can be undone (until the project is closed). */
let lastGlobal: SceneChange[] = [];

/** The project was closed: the last global replacement can no longer be undone. */
export function clearGlobalUndo() {
  lastGlobal = [];
  search.hasGlobalUndo = false;
}

const setParagraphs = (sceneId: string, paragraphs: string[]) => doc.replaceSceneBlocks(sceneId, paragraphs);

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
  const scene = doc.findScene(hit.sceneId);
  if (!scene) return;
  const done = replaceInScene(scene.paragraphs, run, { block: hit.block, start: hit.start });
  if (!done.count) return;
  const written = run(blockText(scene.paragraphs[hit.block])).find((r) => r.start === hit.start)?.text ?? "";
  const emptied = done.paragraphs.length < scene.paragraphs.length; // the block had nothing left and went
  setParagraphs(hit.sceneId, done.paragraphs);
  // next: the first occurrence after what was just written (which may itself match the search)
  search.selectAfter(hit.sceneId, hit.block, emptied ? 0 : hit.start + written.length);
  await reveal(search.current);
}

/** Tout remplacer: counts, asks, replaces everywhere. */
export async function replaceAll() {
  if (refusedWhileLocked()) return;
  const run = replacer();
  if (!run) return;
  activeEditor.flushAll();
  const changes: SceneChange[] = [];
  const chapters = new Set<string>();
  let total = 0;
  for (const chapter of doc.chapters) {
    if (chapter.unloaded) continue;
    for (const scene of chapter.scenes) {
      const done = replaceInScene(scene.paragraphs, run);
      if (!done.count) continue;
      total += done.count;
      chapters.add(chapter.id);
      changes.push({ sceneId: scene.id, before: [...scene.paragraphs], after: done.paragraphs });
    }
  }
  if (!total) {
    toast.show(t("Aucune occurrence à remplacer."));
    return;
  }
  const message =
    t("{done} dans {chapters}.", { done: tn(total, "{n} remplacement", "{n} remplacements"), chapters: tn(chapters.size, "{n} chapitre", "{n} chapitres") }) +
    "\n\n" +
    t("Vous pourrez annuler le dernier remplacement global.");
  if (!(await api.confirmReplaceAll(message))) return;
  activeEditor.flushAll(); // typing during the question
  const fresh = changes.filter((c) => doc.findScene(c.sceneId)?.paragraphs.join("\n") === c.before.join("\n"));
  for (const change of fresh) setParagraphs(change.sceneId, change.after);
  lastGlobal = fresh;
  search.hasGlobalUndo = fresh.length > 0;
  toast.show(t("{done} dans {chapters}.", { done: tn(total, "{n} remplacement effectué", "{n} remplacements effectués"), chapters: tn(chapters.size, "{n} chapitre", "{n} chapitres") }));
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
    if (scene && scene.paragraphs.join("\n") === change.after.join("\n")) {
      setParagraphs(change.sceneId, change.before);
      restored++;
    } else kept++;
  }
  lastGlobal = [];
  search.hasGlobalUndo = false;
  toast.show(
    kept
      ? t("{restored} ; {kept}.", {
          restored: tn(restored, "{n} scène rétablie", "{n} scènes rétablies"),
          kept: tn(kept, "{n} modifiée depuis, laissée telle quelle", "{n} modifiées depuis, laissées telles quelles")
        })
      : t("Dernier remplacement global annulé.")
  );
}

// Structure operations on the open project (GUIDE.md, B4/B5): insert, delete…
// Each one is worked out as a plan (plan.ts), applied to the disk in one go
// (the Rust side writes everything to temporary files first), and only then
// shown in the document, so the navigation and the paper never get ahead of
// the files.
import { t, tn } from "$lib/i18n";
import { tick } from "svelte";
import { doc } from "$lib/stores/document.svelte";
import { save } from "$lib/stores/save.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { exchange, lockedMessage } from "$lib/stores/exchange.svelte";
import { comments } from "$lib/stores/comments.svelte";
import { planStructure, sceneHasText, type Op } from "./plan";
import { archiveWords, newChapterSlug, partWord } from "./styles";
import { excerpt, isAsterism, isBody, isEpigraph, isRaw } from "./scenes";
import * as api from "./api";

let busy = false;

function confirmationFor(id: string): { message: string; label: string } {
  const chapter = doc.chapters.find((c) => c.id === id);
  // a raw text (B27): by its chapter outside any chapter, or by its scene inside one
  const rawScene = chapter?.raw ? chapter.scenes[0] : doc.findScene(id);
  if (rawScene && isRaw(rawScene)) {
    return {
      message: sceneHasText(rawScene)
        ? t("Delete the raw text “{title}”?\n\nIts text will be kept in resources/little-darlings/.", { title: excerpt(rawScene.paragraphs, 40) })
        : t("Delete the empty raw text?"),
      label: t("Delete the raw text")
    };
  }
  if (rawScene && isEpigraph(rawScene)) {
    return {
      message: sceneHasText(rawScene)
        ? t("Delete the epigraph “{title}”?\n\nIts text will be kept in resources/little-darlings/.", { title: excerpt(rawScene.paragraphs, 40) })
        : t("Delete the empty epigraph?"),
      label: t("Delete the epigraph")
    };
  }
  // a part (B62) has no text: only its line goes, the chapters stay
  if (chapter?.part) {
    return { message: t("Delete the part “{title}”?\n\nThe chapters stay.", { title: doc.chapterTitle(chapter) }), label: t("Delete the part") };
  }
  // a text without scenes (B61): by its chapter, or by its one block of text
  const bare = chapter?.sceneless ? chapter : rawScene && isBody(rawScene) ? doc.chapterOf(rawScene.id) : undefined;
  if (bare) {
    return {
      message: bare.scenes.some(sceneHasText)
        ? t("Delete the text “{title}”?\n\nIts file will be kept in resources/little-darlings/.", { title: doc.chapterTitle(bare) })
        : t("Delete the empty text “{title}”?", { title: doc.chapterTitle(bare) }),
      label: t("Delete the text")
    };
  }
  if (chapter) {
    const n = chapter.scenes.length;
    return {
      message: chapter.scenes.some(sceneHasText)
        ? tn(
            n,
            "Delete the chapter “{title}” and its scene?\n\nIts file will be kept in resources/little-darlings/.",
            "Delete the chapter “{title}” and its {n} scenes?\n\nIts file will be kept in resources/little-darlings/.",
            { title: doc.chapterTitle(chapter) }
          )
        : t("Delete the empty chapter “{title}”?", { title: doc.chapterTitle(chapter) }), // no text: nothing is kept
      label: t("Delete the chapter")
    };
  }
  const scene = doc.findScene(id);
  return {
    message: scene && sceneHasText(scene)
      ? t("Delete the scene “{title}”?\n\nIts text will be kept in resources/little-darlings/.", { title: scene.title })
      : t("Delete the empty scene “{title}”?", { title: scene?.title ?? "" }),
    label: t("Delete the scene")
  };
}

let showSeq = 0;
/**
 * Takes the page to what has just been made, `id` being the scene whose text the cursor goes to (what a plan gives as `focusId`): the page scrolls to it
 * and the cursor is put at the start of its text. When that scene is the first one of a chapter, what is shown is the title of the chapter: a new chapter,
 * an unnumbered chapter, a text without scenes, an epigraph at the head of a chapter are read from their title.
 */
export async function showNew(id: string | null | undefined): Promise<void> {
  if (!id) return;
  const owner = doc.chapterOf(id);
  const mine = ++showSeq;
  doc.navigating = true; // (as when the navigation takes the page somewhere: the chapters that load around must not pull it back)
  try {
    const target = doc.goTo(id);
    if (!target) return;
    doc.readingId = id;
    doc.readingPinned = true;
    await tick(); // its editor is built
    if (doc.chapters.find((c) => c.id === id)?.part) {
      // a part has no text: the cursor goes to its title (when the titles of the parts are shown)
      const span = document.querySelector<HTMLElement>(`#ch-${id} .title-text`);
      span?.focus();
      if (span) getSelection()?.selectAllChildren(span); // (the "…" of an empty title is selected: what is typed replaces it)
    } else activeEditor.focusStart(id);
    const title = owner && !owner.raw && owner.scenes[0]?.id === id ? document.getElementById("ch-" + owner.id) : null;
    (title ?? document.getElementById(target))?.scrollIntoView({ block: "start", behavior: "instant" });
    await new Promise((resolve) => setTimeout(resolve, 100));
  } finally {
    if (mine === showSeq) doc.navigating = false;
  }
}

export type StructureResult = {
  /** Where the cursor should go: the new item, or one next to the deleted one. */
  focusId: string | null;
  /** The chapter or scene a copy created. */
  createdId?: string;
  /** The operation was valid but changed nothing (an item dropped where it already is). */
  noop?: boolean;
};

/** Runs a structure operation. Resolves to null when it was refused, failed or cancelled. */
export async function runStructure(op: Op): Promise<StructureResult | null> {
  if (busy) return null;
  if (exchange.locked) {
    toast.show(lockedMessage());
    return null;
  }
  busy = true;
  try {
    if (op.kind === "delete") {
      const target = doc.findScene(op.id);
      if (!(target && isAsterism(target))) {
        // an asterism has nothing in it to lose: no question
        const { message, label } = confirmationFor(op.id);
        if (!(await api.confirmDelete(message, label))) return null;
      }
    }
    activeEditor.flushAll(); // the last typing must be in the document before it is rewritten
    const real = doc.project !== null;
    const run = async () => {
      const plan = planStructure(doc.chapters, op, { numbering: doc.numbering, real, now: new Date(), partWord: partWord(doc.language), slug: newChapterSlug(doc.language), words: archiveWords(doc.language) });
      if ("noop" in plan) return { focusId: null, noop: true };
      if ("error" in plan) {
        toast.show(plan.error);
        return null;
      }
      if (real) {
        try {
          await api.applyChanges({ write: plan.write, remove: plan.remove, archive: plan.archive });
        } catch (e) {
          toast.show(t("Operation cancelled — {error}", { error: api.describeError(e) }));
          return null;
        }
      }
      // a scene or a chapter that is deleted takes its comments with it (told before: afterwards its passages are no longer found)
      const doomed = op.kind === "delete" ? comments.idsIn(doc.chapters.filter((c) => c.id === op.id).flatMap((c) => c.scenes.map((s) => s.id)).concat(doc.findScene(op.id) ? [op.id] : [])) : [];
      doc.commitStructure(plan.chapters, plan.removedIds);
      if (doomed.length) comments.drop(doomed);
      // the cursor follows a scene that has moved to another chapter
      if (op.kind === "move-scene" && doc.currentSceneId === op.id) {
        doc.setCurrentScene(op.id);
        doc.mountAround(doc.currentChapterId);
        await tick(); // its editor is rebuilt in the new chapter
        activeEditor.focusStart(op.id);
      }
      return { focusId: plan.focusId, createdId: plan.createdId };
    };
    return real ? await save.exclusive(run) : await run();
  } finally {
    busy = false;
  }
}

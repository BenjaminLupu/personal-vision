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
import { planStructure, sceneHasText, type Op } from "./plan";
import { isAsterism } from "./scenes";
import * as api from "./api";

let busy = false;

function confirmationFor(id: string): { message: string; label: string } {
  const chapter = doc.chapters.find((c) => c.id === id);
  if (chapter) {
    const n = chapter.scenes.length;
    return {
      message: chapter.scenes.some(sceneHasText)
        ? tn(
            n,
            "Supprimer le chapitre « {title} » et sa scène ?\n\nSon fichier sera conservé dans resources/little-darlings/.",
            "Supprimer le chapitre « {title} » et ses {n} scènes ?\n\nSon fichier sera conservé dans resources/little-darlings/.",
            { title: doc.chapterTitle(chapter) }
          )
        : t("Supprimer le chapitre vide « {title} » ?", { title: doc.chapterTitle(chapter) }), // no text: nothing is kept
      label: t("Supprimer le chapitre")
    };
  }
  const scene = doc.findScene(id);
  return {
    message: scene && sceneHasText(scene)
      ? t("Supprimer la scène « {title} » ?\n\nSon texte sera conservé dans resources/little-darlings/.", { title: scene.title })
      : t("Supprimer la scène vide « {title} » ?", { title: scene?.title ?? "" }),
    label: t("Supprimer la scène")
  };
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
      const plan = planStructure(doc.chapters, op, { numbering: doc.numbering, real, now: new Date() });
      if ("noop" in plan) return { focusId: null, noop: true };
      if ("error" in plan) {
        toast.show(plan.error);
        return null;
      }
      if (real) {
        try {
          await api.applyChanges({ write: plan.write, remove: plan.remove, archive: plan.archive });
        } catch (e) {
          toast.show(t("Opération annulée — {error}", { error: api.describeError(e) }));
          return null;
        }
      }
      doc.commitStructure(plan.chapters, plan.removedIds);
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

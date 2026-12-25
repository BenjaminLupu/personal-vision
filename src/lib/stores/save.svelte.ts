// Saving (GUIDE.md, C1): after a short pause in typing, with a maximum delay
// between two saves; only the chapters that changed are rewritten; the
// indicator shows saved / unsaved / error and when the last save happened.
import { t } from "$lib/i18n";
import { doc } from "./document.svelte";
import { activeEditor } from "./activeEditor.svelte";
import { toast } from "./toast.svelte";
import { serializeChapter } from "$lib/project/serialize";
import { needsFile, serializeProjectMeta } from "$lib/project/meta";
import * as api from "$lib/project/api";

const IDLE_MS = 2000; // pause in typing before saving
const MAX_MS = 30000; // longest an edit may wait (default of C1, to be made configurable)

export type SaveState = "saved" | "dirty" | "error";

class SaveStore {
  state = $state<SaveState>("saved");
  lastSaved = $state<Date | null>(null);
  error = $state("");
  /** Counts the saves that have just ended (and the voluntary ones that found nothing
   * to save): the indicator blinks once for each. */
  pulse = $state(0);

  private idle: ReturnType<typeof setTimeout> | undefined;
  private maxWait: ReturnType<typeof setTimeout> | undefined;
  private saving = false;
  private again = false;

  constructor() {
    doc.onChange = () => this.schedule();
  }

  private clearTimers() {
    clearTimeout(this.idle);
    clearTimeout(this.maxWait);
    this.maxWait = undefined;
  }

  /** The project was closed: nothing is pending and nothing has been saved. */
  reset() {
    this.clearTimers();
    this.state = "saved";
    this.error = "";
    this.lastSaved = null;
  }

  schedule() {
    if (this.state !== "error") this.state = "dirty";
    clearTimeout(this.idle);
    this.idle = setTimeout(() => void this.saveAll(), IDLE_MS);
    this.maxWait ??= setTimeout(() => void this.saveAll(), MAX_MS);
  }

  /** Voluntary save (Ctrl+S, the menu): saves now, and when there was nothing to
   * save — the dot is already green — makes it blink once as feedback. */
  async saveNow(): Promise<boolean> {
    activeEditor.flushAll();
    const nothingToSave = this.state === "saved" && !doc.hasUnsaved && !this.saving;
    const ok = await this.saveAll();
    if (ok && nothingToSave && doc.project) this.pulse++;
    return ok;
  }

  /** Runs `fn` (a structure operation, which rewrites and renames files) with no
   * save in progress and none able to start: what is typed is written first,
   * and a save that comes due meanwhile waits for the end. Resolves to null
   * when the pending text could not be written. */
  async exclusive<T>(fn: () => Promise<T>): Promise<T | null> {
    while (this.saving) await new Promise((r) => setTimeout(r, 25));
    if (!(await this.saveAll())) return null;
    while (this.saving) await new Promise((r) => setTimeout(r, 25));
    this.saving = true;
    try {
      return await fn();
    } finally {
      this.saving = false;
      this.again = false;
      if (doc.hasUnsaved) this.schedule();
    }
  }

  /** Writes every changed chapter now. Resolves to false if any write failed. */
  async saveAll(): Promise<boolean> {
    activeEditor.flushAll();
    this.clearTimers();
    if (!doc.project) return true;
    if (this.saving) {
      this.again = true;
      return true;
    }
    this.saving = true;
    let ok = true;
    let wrote = false;
    try {
      for (const chapter of doc.dirtyChapters) {
        const version = chapter.version ?? 0;
        const text = serializeChapter(chapter, doc.numbering, doc.chapterNumber(chapter.id), doc.firstSceneNumber(chapter.id), { number: doc.partNumber(chapter.id), word: doc.partWord });
        try {
          await api.writeChapter(chapter.filename!, text);
          chapter.savedText = text;
          wrote = true;
          // typing that happened while the file was being written stays unsaved
          if ((chapter.version ?? 0) === version) chapter.dirty = false;
        } catch (e) {
          ok = false;
          this.error = `${chapter.filename} : ${api.describeError(e)}`;
        }
      }
      if (doc.metaDirty) {
        // the title of the project: no file is made for a title that was never set
        const version = doc.metaVersion;
        const settings = { title: doc.projectTitle, chapterTitles: doc.chapterTitles, partTitles: doc.partTitles, noChapters: doc.noChapters, chapterCounter: doc.chapterCounter, partCounter: doc.partCounter, sceneCounter: doc.sceneCounter, countSigns: doc.countSigns, countWords: doc.countWords, language: doc.language, spellcheck: doc.spellcheck, frenchTypography: doc.frenchTypography };
        const text = serializeProjectMeta(settings, doc.metaSavedText);
        try {
          if (needsFile(settings) || doc.metaSavedText !== null) {
            await api.writeProjectMeta(text);
            doc.metaSavedText = text;
            wrote = true;
          }
          if (doc.metaVersion === version) doc.metaDirty = false;
        } catch (e) {
          ok = false;
          this.error = `project.yaml : ${api.describeError(e)}`;
        }
      }
    } finally {
      this.saving = false;
    }
    if (!ok) {
      this.state = "error";
      toast.show(t("Could not save — {error}", { error: this.error }));
    } else if (doc.hasUnsaved || this.again) {
      this.again = false;
      this.schedule();
    } else {
      this.state = "saved";
      this.error = "";
      this.lastSaved = new Date();
      if (wrote) this.pulse++; // the end of a save, automatic or not
    }
    return ok;
  }
}

export const save = new SaveStore();

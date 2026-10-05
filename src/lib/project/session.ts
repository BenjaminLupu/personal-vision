// Opening a project and keeping it in step with the disk: reads every local
// chapter through the backend, parses it, and hands the result to the document
// store. Online-only chapters are listed but never read (reading one would
// download it — GUIDE.md, D1). Changes made outside the app are folded in
// chapter by chapter, without ever overwriting unsaved typing.
import { t } from "$lib/i18n";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { doc, newId, type Chapter, type Scene } from "$lib/stores/document.svelte";
import { save } from "$lib/stores/save.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { DEFAULT_TITLE, parseChapter, type ParsedChapter } from "./markdown";
import { DEFAULT_NUMBERING, parseNumbering, type Numbering } from "./styles";
import { serializeChapter } from "./serialize";
import { parseProjectMeta } from "./meta";
import { filenameFor } from "./plan";
import { clearGlobalUndo } from "$lib/search/apply";
import { exchange } from "$lib/stores/exchange.svelte";
import { recent } from "$lib/stores/recent.svelte";
import { splitPath } from "./recent";
import * as api from "./api";

/** "03-les-hauts-plateaux.md" → "les hauts plateaux" (all we know of a chapter we cannot read). */
function nameFromFilename(filename: string): string {
  return filename.replace(/\.md$/i, "").replace(/^\d+[-_ ]*/, "").replace(/[-_]+/g, " ") || "…";
}

/** `collapsedBefore`: which scenes were folded, by rank, when the chapter is read again. */
function scenesOf(parsed: ParsedChapter, collapsedBefore?: boolean[]): Scene[] {
  return parsed.scenes.map((s, i) => ({ id: newId("s"), kind: s.kind, title: s.title, collapsed: collapsedBefore?.[i] ?? false, paragraphs: s.paragraphs }));
}

async function readOne(file: api.ChapterFile, numbering: Numbering): Promise<Chapter> {
  const base = { id: newId("c"), filename: file.filename, mounted: false };
  if (file.state === "online-only") {
    return { ...base, name: nameFromFilename(file.filename), unloaded: true, scenes: [] };
  }
  try {
    const text = await api.readChapter(file.filename);
    const parsed = parseChapter(text, numbering);
    return { ...base, name: parsed.name, unloaded: false, scenes: scenesOf(parsed), savedText: text };
  } catch {
    return { ...base, name: nameFromFilename(file.filename), unloaded: false, note: "illisible", scenes: [] };
  }
}

async function load(info: api.ProjectInfo) {
  const { numbering, warning } = parseNumbering(info.styles);
  const chapters = await Promise.all(info.chapters.map((f) => readOne(f, numbering)));
  doc.loadProject({ path: info.path, name: info.name, provider: info.provider }, chapters, numbering, parseProjectMeta(info.meta), info.meta);
  exchange.reset();
  await exchange.refresh().catch(() => {}); // what Claude left or is doing
  const unreadable = chapters.filter((c) => c.note).length;
  if (warning) toast.show(warning);
  else if (unreadable) toast.show(`${unreadable} chapitre(s) illisible(s) (fichier non UTF-8 ?).`);
}

export async function openProject(path: string): Promise<boolean> {
  // another project (not a reload of this one) while Claude works: ask first
  if (doc.project && doc.project.path !== path && !(await confirmLeaving(t("Changer de projet")))) return false;
  // typing not yet written must reach the disk before the project is replaced
  if (doc.hasUnsaved && !(await save.saveAll())) {
    toast.show(t("Ouverture annulée : des modifications n’ont pas pu être enregistrées."));
    return false;
  }
  try {
    const info = await api.openProjectAt(path);
    await load(info);
    recent.add(info.path);
    return true;
  } catch (e) {
    const code = e && typeof e === "object" && "code" in e ? (e as api.ApiError).code : "";
    if ((code === "not-found" || code === "not-a-folder") && recent.has(path)) {
      // a recent project whose folder is gone (moved, deleted, a drive or OneDrive that is not there): told, and forgotten
      recent.remove(path);
      toast.show(t("Le dossier « {name} » est introuvable : il est retiré des projets récents.", { name: splitPath(path).name }));
    } else {
      toast.show(api.describeError(e));
    }
    return false;
  }
}

export async function openProjectFromDialog() {
  if (!api.inTauri()) {
    toast.show(t("L’ouverture d’un projet nécessite l’application (pas le navigateur)."));
    return;
  }
  const path = await api.pickProjectFolder();
  if (path) await openProject(path);
}

/** While Claude works on the text, leaving the project is asked about first. */
async function confirmLeaving(okLabel: string): Promise<boolean> {
  return !exchange.locked || (await api.askLeaveWhileClaudeWorks(okLabel));
}

/** Nouveau: a new project — one chapter with one scene — in an empty folder chosen in the native box
 * (which can create it). Replaces what is open, after saving it. */
export async function newProject() {
  if (!api.inTauri()) {
    toast.show(t("La création d’un projet nécessite l’application (pas le navigateur)."));
    return;
  }
  if (!(await confirmLeaving(t("Changer de projet")))) return;
  const path = await api.pickProjectFolder(t("Nouveau projet : choisissez un dossier vide"));
  if (!path) return;
  if (doc.hasUnsaved && !(await save.saveAll())) {
    toast.show(t("Création annulée : des modifications n’ont pas pu être enregistrées."));
    return;
  }
  try {
    const text = serializeChapter({ name: DEFAULT_TITLE, scenes: [{ title: DEFAULT_TITLE, paragraphs: [] }] }, DEFAULT_NUMBERING, 1, 1);
    await api.createProject(path, filenameFor(1, 2), text);
  } catch (e) {
    toast.show(api.describeError(e));
    return;
  }
  await openProject(path);
}

/** Fermer: the project is closed, the editor stays and goes back to its empty state. What was typed
 * is saved first; if that fails the project stays open. */
export async function closeProject() {
  if (!doc.project) return;
  if (!(await confirmLeaving(t("Fermer le projet")))) return;
  if (!(await save.saveAll())) {
    toast.show(t("Fermeture annulée : des modifications n’ont pas pu être enregistrées."));
    return;
  }
  await api.closeProject(); // releases the lock on the folder and stops watching it
  doc.reset();
  clearGlobalUndo();
  save.reset();
  exchange.reset();
}

/** Folds a change made outside the app into the open project. */
async function syncExternal(paths: string[]) {
  const project = doc.project;
  if (!project) return;
  const byFile = new Map(doc.chapters.map((c) => [c.filename, c]));
  let structural = paths.includes("resources/styles.yaml"); // numbering formats may have changed
  const changed: { chapter: Chapter; text: string }[] = [];

  let exchangeChanged = false;
  for (const path of paths) {
    if (path === "resources/styles.yaml") continue;
    if (path.startsWith("resources/ai/")) {
      exchangeChanged = true; // Claude's files: read together once the others are dealt with
      continue;
    }
    if (path === "resources/project.yaml") {
      // the title changed outside the app: take it, unless there is a title of ours still waiting to be written
      const text = (await api.openProjectAt(project.path)).meta;
      if (text !== doc.metaSavedText && !doc.metaDirty) {
        doc.applyMeta(parseProjectMeta(text), text);
        toast.show(t("Réglages du projet rechargés : modification externe."));
      }
      continue;
    }
    const chapter = byFile.get(path);
    if (!chapter) {
      structural = true; // a new file
      continue;
    }
    if (chapter.unloaded) continue;
    try {
      const text = await api.readChapter(path);
      if (text !== chapter.savedText) changed.push({ chapter, text }); // equal = our own write
    } catch (e) {
      if ((e as api.ApiError)?.code === "not-found") structural = true; // the file is gone
    }
  }

  if (exchangeChanged) await exchange.refresh();

  if (structural && !paths.includes("resources/styles.yaml")) {
    // our own structure changes also show up as files appearing and disappearing:
    // only a listing that differs from what we hold is a real external change
    const listed = (await api.openProjectAt(project.path)).chapters.map((f) => f.filename);
    structural = listed.length !== doc.chapters.length || listed.some((f, i) => f !== doc.chapters[i].filename);
  }

  if (structural) {
    if (doc.hasUnsaved) {
      toast.show(t("Des fichiers du projet ont changé ailleurs : enregistrez, puis rouvrez le projet (Ctrl+O)."));
    } else if (await openProject(project.path)) {
      toast.show(t("Projet rechargé : modification externe."));
    }
    return;
  }

  for (const { chapter, text } of changed) {
    if (chapter.dirty) {
      const keepMine = await api.askKeepMine(chapter.filename ?? "");
      if (keepMine) {
        chapter.savedText = text; // what is on disk now; the next save overwrites it, as chosen
        save.schedule();
        continue;
      }
    }
    const collapsed = chapter.scenes.map((s) => s.collapsed);
    const parsed = parseChapter(text, doc.numbering);
    doc.replaceChapterContent(chapter.id, parsed.name, scenesOf(parsed, collapsed), text);
    toast.show(t("« {file} » rechargé : modification externe.", { file: chapter.filename ?? "" }));
  }
}

/** Opens the folder given on the command line, if any, follows changes made
 * outside the app, and saves what is pending when the window closes. Returns
 * a function that stops all of it. */
export async function startProjectSession(): Promise<() => void> {
  if (!api.inTauri()) {
    // developing the interface in a plain browser: "?demo" shows the sample chapters of the mockups
    if (new URLSearchParams(location.search).has("demo")) doc.loadDemo();
    return () => {};
  }

  const startup = await api.startupProject();
  if (startup) await openProject(startup);

  let queue: Promise<void> = Promise.resolve();
  const unlistenChanges = await api.onProjectChanged((paths) => {
    queue = queue.then(() => syncExternal(paths)).catch((e) => toast.show(api.describeError(e)));
  });

  const win = getCurrentWindow();
  const unlistenClose = await win.onCloseRequested(async (event) => {
    activeEditor.flushAll(); // typing from the last moment is not in the document yet
    if (!doc.hasUnsaved && !exchange.locked) return;
    event.preventDefault();
    if (!(await confirmLeaving(t("Fermer quand même")))) return;
    if (!doc.hasUnsaved || (await save.saveAll()) || (await api.askQuitAnyway())) await win.destroy();
  });

  return () => {
    unlistenChanges();
    unlistenClose();
  };
}

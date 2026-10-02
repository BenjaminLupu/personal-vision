// Opening a project and keeping it in step with the disk: reads every local
// chapter through the backend, parses it, and hands the result to the document
// store. Online-only chapters are listed but never read (reading one would
// download it — GUIDE.md, D1). Changes made outside the app are folded in
// chapter by chapter, without ever overwriting unsaved typing.
import { getCurrentWindow } from "@tauri-apps/api/window";
import { doc, newId, type Chapter, type Scene } from "$lib/stores/document.svelte";
import { save } from "$lib/stores/save.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { DEFAULT_TITLE, parseChapter, type ParsedChapter } from "./markdown";
import { parseNumbering, type Numbering } from "./styles";
import * as api from "./api";

/** "03-les-hauts-plateaux.md" → "les hauts plateaux" (all we know of a chapter we cannot read). */
function nameFromFilename(filename: string): string {
  return filename.replace(/\.md$/i, "").replace(/^\d+[-_ ]*/, "").replace(/[-_]+/g, " ") || "…";
}

/** `collapsedBefore`: which scenes were folded, by rank, when the chapter is read again. */
function scenesOf(parsed: ParsedChapter, collapsedBefore?: boolean[]): Scene[] {
  // a chapter always has at least one scene: a file with only a title gets an empty one
  const scenes = parsed.scenes.length ? parsed.scenes : [{ title: DEFAULT_TITLE, paragraphs: [] }];
  return scenes.map((s, i) => ({ id: newId("s"), title: s.title, collapsed: collapsedBefore?.[i] ?? false, paragraphs: s.paragraphs }));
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
  doc.loadProject({ path: info.path, name: info.name, provider: info.provider }, chapters, numbering);
  const unreadable = chapters.filter((c) => c.note).length;
  if (warning) toast.show(warning);
  else if (unreadable) toast.show(`${unreadable} chapitre(s) illisible(s) (fichier non UTF-8 ?).`);
}

export async function openProject(path: string): Promise<boolean> {
  // typing not yet written must reach the disk before the project is replaced
  if (doc.dirtyChapters.length && !(await save.saveAll())) {
    toast.show("Ouverture annulée : des modifications n’ont pas pu être enregistrées.");
    return false;
  }
  try {
    await load(await api.openProjectAt(path));
    return true;
  } catch (e) {
    toast.show(api.describeError(e));
    return false;
  }
}

export async function openProjectFromDialog() {
  if (!api.inTauri()) {
    toast.show("L’ouverture d’un projet nécessite l’application (pas le navigateur).");
    return;
  }
  const path = await api.pickProjectFolder();
  if (path) await openProject(path);
}

/** Closes the window — and with it the project, since one window holds one project.
 * Unsaved typing is written first by the close handler set up in `startProjectSession`. */
export async function closeWindow() {
  if (!api.inTauri()) {
    toast.show("Fermer n’a d’effet que dans l’application (pas dans le navigateur).");
    return;
  }
  await getCurrentWindow().close();
}

/** Folds a change made outside the app into the open project. */
async function syncExternal(paths: string[]) {
  const project = doc.project;
  if (!project) return;
  const byFile = new Map(doc.chapters.map((c) => [c.filename, c]));
  let structural = paths.includes("resources/styles.yaml"); // numbering formats may have changed
  const changed: { chapter: Chapter; text: string }[] = [];

  for (const path of paths) {
    if (path === "resources/styles.yaml") continue;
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

  if (structural && !paths.includes("resources/styles.yaml")) {
    // our own structure changes also show up as files appearing and disappearing:
    // only a listing that differs from what we hold is a real external change
    const listed = (await api.openProjectAt(project.path)).chapters.map((f) => f.filename);
    structural = listed.length !== doc.chapters.length || listed.some((f, i) => f !== doc.chapters[i].filename);
  }

  if (structural) {
    if (doc.dirtyChapters.length) {
      toast.show("Des fichiers du projet ont changé ailleurs : enregistrez, puis rouvrez le projet (Ctrl+O).");
    } else if (await openProject(project.path)) {
      toast.show("Projet rechargé : modification externe.");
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
    toast.show(`« ${chapter.filename} » rechargé : modification externe.`);
  }
}

/** Opens the folder given on the command line, if any, follows changes made
 * outside the app, and saves what is pending when the window closes. Returns
 * a function that stops all of it. */
export async function startProjectSession(): Promise<() => void> {
  if (!api.inTauri()) return () => {};

  const startup = await api.startupProject();
  if (startup) await openProject(startup);

  let queue: Promise<void> = Promise.resolve();
  const unlistenChanges = await api.onProjectChanged((paths) => {
    queue = queue.then(() => syncExternal(paths)).catch((e) => toast.show(api.describeError(e)));
  });

  const win = getCurrentWindow();
  const unlistenClose = await win.onCloseRequested(async (event) => {
    activeEditor.flushAll(); // typing from the last moment is not in the document yet
    if (!doc.dirtyChapters.length) return;
    event.preventDefault();
    if ((await save.saveAll()) || (await api.askQuitAnyway())) await win.destroy();
  });

  return () => {
    unlistenChanges();
    unlistenClose();
  };
}

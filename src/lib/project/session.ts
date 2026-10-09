// Opening a project and keeping it in step with the disk: reads every local
// chapter through the backend, parses it, and hands the result to the document
// store. Online-only chapters are listed but never read (reading one would
// download it — GUIDE.md, D1). Changes made outside the app are folded in
// chapter by chapter, without ever overwriting unsaved typing.
import { t, tn } from "$lib/i18n";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { doc, newId, type Chapter, type Scene } from "$lib/stores/document.svelte";
import { save } from "$lib/stores/save.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { settings } from "$lib/stores/settings.svelte";
import { DEFAULT_TITLE, parseChapter, type ParsedChapter } from "./markdown";
import { newChapterSlug, numberingFor, parseNumbering, stylesFor, type Numbering } from "./styles";
import { serializeChapter } from "./serialize";
import { buildImport, DEFAULT_STYLE_MAP, type StyleMap } from "$lib/import/docx";
import { parseStyleMap } from "$lib/import/styleMap";
import { parseProjectMeta, serializeProjectMeta, type TextLanguage } from "./meta";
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

function scenesOf(parsed: ParsedChapter): Scene[] {
  return parsed.scenes.map((s) => ({ id: newId("s"), kind: s.kind, title: s.title, paragraphs: s.paragraphs, notes: s.notes }));
}

async function readOne(file: api.ChapterFile, numbering: Numbering): Promise<Chapter> {
  const base = { id: newId("c"), filename: file.filename, mounted: false };
  if (file.state === "online-only") {
    return { ...base, name: nameFromFilename(file.filename), unloaded: true, scenes: [] };
  }
  try {
    const text = await api.readChapter(file.filename);
    const parsed = parseChapter(text, numbering);
    return { ...base, name: parsed.name, raw: parsed.raw, unloaded: false, scenes: scenesOf(parsed), savedText: text };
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
  else if (unreadable) toast.show(tn(unreadable, "{n} chapter cannot be read (not a UTF-8 file?).", "{n} chapters cannot be read (not UTF-8 files?)."));
}

export async function openProject(path: string): Promise<boolean> {
  // another project (not a reload of this one) while Claude works: ask first
  if (doc.project && doc.project.path !== path && !(await confirmLeaving(t("Change project")))) return false;
  // typing not yet written must reach the disk before the project is replaced
  if (doc.hasUnsaved && !(await save.saveAll())) {
    toast.show(t("Opening cancelled: some changes could not be saved."));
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
      toast.show(t("The folder “{name}” cannot be found: it is removed from the recent projects.", { name: splitPath(path).name }));
    } else {
      toast.show(api.describeError(e));
    }
    return false;
  }
}

export async function openProjectFromDialog() {
  if (!api.inTauri()) {
    toast.show(t("Opening a project needs the application (not the browser)."));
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
    toast.show(t("Creating a project needs the application (not the browser)."));
    return;
  }
  if (!(await confirmLeaving(t("Change project")))) return;
  const path = await api.pickProjectFolder(t("New project: choose an empty folder"));
  if (!path) return;
  if (doc.hasUnsaved && !(await save.saveAll())) {
    toast.show(t("Creation cancelled: some changes could not be saved."));
    return;
  }
  try {
    // the text of a new project is in the language of the interface it was made in: its heading words are written in its files
    const language: TextLanguage = settings.language;
    const text = serializeChapter({ name: DEFAULT_TITLE, scenes: [{ title: DEFAULT_TITLE, paragraphs: [] }] }, numberingFor(language), 1, 1);
    const meta = language === "fr" ? null : serializeProjectMeta({ title: "", chapterTitles: true, noChapters: false, language });
    await api.createProject(path, filenameFor(1, 2, undefined, newChapterSlug(language)), text, meta, stylesFor(language));
  } catch (e) {
    toast.show(api.describeError(e));
    return;
  }
  await openProject(path);
}

const STYLE_MAP_KEY = "pv-import-style-map";
const lastStyleMap = (): string | undefined => {
  try {
    return localStorage.getItem(STYLE_MAP_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};
const rememberStyleMap = (path: string) => {
  try {
    localStorage.setItem(STYLE_MAP_KEY, path);
  } catch {
    /* unavailable: it will not be remembered */
  }
};

/** The styles of the document that mean a title, a chapter, a scene, an asterism: asked for at each import (BACKLOG.md, B29).
 * Null when the import is given up; the styles of Word when the author has no file of correspondence. */
async function chooseStyleMap(): Promise<{ map: StyleMap; problems: string[] } | null> {
  const message =
    t("Do you have a file of correspondence of the styles for this document?") +
    "\n\n" +
    t("Without one, the styles of Word are used: “Title” for the title of the book, “Heading 1” for the chapters, “Heading 2” for the scenes.");
  if (!(await api.askBetween(message, t("Import"), t("Choose a file…"), t("No: the styles of Word")))) return { map: DEFAULT_STYLE_MAP, problems: [] };
  const file = await api.pickStyleMapFile(lastStyleMap());
  if (!file) return null;
  try {
    const parsed = parseStyleMap(await api.readTextFile(file));
    rememberStyleMap(file);
    return parsed;
  } catch (e) {
    toast.show(t("File of correspondence: {error}", { error: api.describeError(e) }));
    return null;
  }
}

/** Importer: a Word document becomes a new project (BACKLOG.md, B28), in an empty folder chosen in the native box. Nothing
 * existing is touched: what is open is saved and replaced, as for a new project. */
export async function importWord() {
  if (!api.inTauri()) {
    toast.show(t("Importing a document needs the application (not the browser)."));
    return;
  }
  if (!(await confirmLeaving(t("Change project")))) return;
  const file = await api.pickDocxFile();
  if (!file) return;
  const styles = await chooseStyleMap();
  if (!styles) return;
  const path = await api.pickProjectFolder(t("Import: choose an empty folder for the new project"));
  if (!path) return;
  if (doc.hasUnsaved && !(await save.saveAll())) {
    toast.show(t("Import cancelled: some changes could not be saved."));
    return;
  }
  let result;
  try {
    result = buildImport(await api.importDocx(file), { interfaceLanguage: settings.language, styleMap: styles.map });
  } catch (e) {
    toast.show(api.describeError(e));
    return;
  }
  if (!result) {
    toast.show(t("There is no text to import in this document."));
    return;
  }
  try {
    const [first, ...more] = result.files;
    await api.createProject(path, first.filename, first.text, result.meta, result.styles, more);
  } catch (e) {
    toast.show(api.describeError(e));
    return;
  }
  if (!(await openProject(path))) return;
  const { chapters, scenes, rawTexts, notes } = result.counts;
  const said = t("Imported: {chapters}, {scenes}, {raw}{notes}.", {
    chapters: tn(chapters, "{n} chapter", "{n} chapters"),
    scenes: tn(scenes, "{n} scene", "{n} scenes"),
    raw: tn(rawTexts, "{n} raw text", "{n} raw texts"),
    notes: notes ? `, ${tn(notes, "{n} footnote", "{n} footnotes")}` : ""
  });
  // what in the file of correspondence did not fit: a style that the document does not have, a word that is not a role
  const warnings = [
    ...(result.notFound.length ? [t("Styles not found in the document: {names}.", { names: result.notFound.map((n) => `“${n}”`).join(", ") })] : []),
    ...styles.problems.map((p) => p + ".")
  ];
  toast.show([said, ...warnings].join(" "));
}

/** Fermer: the project is closed, the editor stays and goes back to its empty state. What was typed
 * is saved first; if that fails the project stays open. */
export async function closeProject() {
  if (!doc.project) return;
  if (!(await confirmLeaving(t("Close the project")))) return;
  if (!(await save.saveAll())) {
    toast.show(t("Closing cancelled: some changes could not be saved."));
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
        toast.show(t("Project settings reloaded: changed outside the application."));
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
      toast.show(t("Project files changed elsewhere: save, then reopen the project (Ctrl+O)."));
    } else if (await openProject(project.path)) {
      toast.show(t("Project reloaded: changed outside the application."));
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
    const parsed = parseChapter(text, doc.numbering);
    doc.replaceChapterContent(chapter.id, parsed.name, scenesOf(parsed), text, parsed.raw === true);
    toast.show(t("“{file}” reloaded: changed outside the application.", { file: chapter.filename ?? "" }));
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
    if (!(await confirmLeaving(t("Close anyway")))) return;
    if (!doc.hasUnsaved || (await save.saveAll()) || (await api.askQuitAnyway())) await win.destroy();
  });

  return () => {
    unlistenChanges();
    unlistenClose();
  };
}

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
import { buildImportWithRevisions, importedComments } from "$lib/import/revisionsImport";
import type { ImportedComment } from "$lib/import/comments";
import { depositWordChanges } from "$lib/import/revisionsRun";
import { reportMarkdown, reportSummary, type ImportReport } from "$lib/import/report";
import { importDialog } from "$lib/stores/importDialog.svelte";
import { parseProjectMeta, serializeProjectMeta, type TextLanguage } from "./meta";
import { filenameFor } from "./plan";
import { clearGlobalUndo } from "$lib/search/apply";
import { exchange } from "$lib/stores/exchange.svelte";
import { revise } from "$lib/stores/revise.svelte";
import { bookmark } from "$lib/stores/bookmark.svelte";
import { revealBookmark } from "$lib/bookmark/reveal";
import { directEdits } from "$lib/stores/directEdits.svelte";
import { comments } from "$lib/stores/comments.svelte";
import { rightTabs } from "$lib/stores/rightTabs.svelte";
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
    return { ...base, name: parsed.name, raw: parsed.raw, unnumbered: parsed.unnumbered, sceneless: parsed.sceneless, part: parsed.part, unloaded: false, scenes: scenesOf(parsed), savedText: text };
  } catch {
    return { ...base, name: nameFromFilename(file.filename), unloaded: false, note: "illisible", scenes: [] };
  }
}

async function load(info: api.ProjectInfo) {
  const { numbering, warning } = parseNumbering(info.styles);
  const chapters = await Promise.all(info.chapters.map((f) => readOne(f, numbering)));
  doc.loadProject({ path: info.path, name: info.name, provider: info.provider }, chapters, numbering, parseProjectMeta(info.meta), info.meta);
  exchange.reset();
  revise.reset();
  directEdits.clear();
  comments.reset();
  bookmark.reset();
  await exchange.refresh().catch(() => {}); // what Claude left or is doing
  revise.load(info.path); // the mode "Propose changes" of this project, on this computer
  await comments.load();
  await bookmark.load(info.path); // the marker "where I am"
  const unreadable = chapters.filter((c) => c.note).length;
  // the project opens where the marker is (its arrow beats once, as for any command that goes to it)
  if (bookmark.active) void revealBookmark();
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
  await exchange.release(); // (no chapter of the project being left stays read-only)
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

/** Importer: opens the window of the import (BACKLOG.md, B28): the Word document, the file of correspondence of the styles
 * (optional) and the folder of the new project, chosen there; `performImport` does it when the author says Import. */
export async function importWord() {
  if (!api.inTauri()) {
    toast.show(t("Importing a document needs the application (not the browser)."));
    return;
  }
  if (!(await confirmLeaving(t("Change project")))) return;
  importDialog.show();
}

/** A Word document becomes a new project in the empty folder chosen, with the styles of the file of correspondence if there is
 * one. Nothing existing is touched: what is open is saved and replaced, as for a new project. Resolves to what the report
 * says, or to why the import did not happen. */
export async function performImport(options: { docx: string; folder: string; styleMap: { file: string; map: StyleMap; problems: string[] } | null; revisions?: boolean }): Promise<{ summary: string } | { error: string }> {
  if (doc.hasUnsaved && !(await save.saveAll())) return { error: t("Import cancelled: some changes could not be saved.") };
  const styles = options.styleMap ?? { file: null, map: DEFAULT_STYLE_MAP, problems: [] as string[] };
  let result;
  let revisions = null;
  let wordComments: { comments: ImportedComment[]; report: { threads: number; replies: number; closed: number; toAttach: number } } | null = null;
  try {
    const build = { interfaceLanguage: settings.language, styleMap: styles.map };
    if (options.revisions === false) {
      // the tracked changes are accepted: the text is the final text
      const model = await api.importDocx(options.docx);
      result = buildImport(model, build);
      if (result && model.comments?.length) wordComments = importedComments(model, result);
    } else {
      // the text is the text before the tracked changes, which are proposals
      const model = await api.importDocxRevisions(options.docx);
      const made = buildImportWithRevisions(model, build);
      result = made?.result ?? null;
      revisions = made?.revisions ?? null;
      if (result && model.comments?.length) wordComments = importedComments(model, result);
    }
  } catch (e) {
    return { error: api.describeError(e) };
  }
  if (!result) return { error: t("There is no text to import in this document.") };
  const withComments = wordComments && wordComments.comments.length ? wordComments : null;
  // the report (BACKLOG.md, B31): kept in the project, and shown once the project is open
  const report: ImportReport = {
    ...result.report,
    // (the comments of the document are not left aside: they are the project's)
    ...(withComments ? { ignored: { ...result.report.ignored, comments: 0 }, comments: { threads: withComments.report.threads, replies: withComments.report.replies, closed: withComments.report.closed, toAttach: withComments.report.toAttach } } : {}),
    source: splitPath(options.docx).name,
    styleMapFile: styles.file ? splitPath(styles.file).name : null,
    problems: styles.problems,
    ...(revisions ? { revisions: { imported: revisions.changes.length, report: revisions.report } } : {})
  };
  try {
    const [first, ...more] = result.files;
    await api.createProject(options.folder, first.filename, first.text, result.meta, result.styles, more, reportMarkdown(report));
  } catch (e) {
    return { error: api.describeError(e) };
  }
  if (!(await openProject(options.folder))) return { error: t("The project was made, but it could not be opened.") };
  if (revisions?.changes.length) {
    try {
      await depositWordChanges(revisions.changes, report.source);
    } catch (e) {
      toast.show(t("The project was made, but its tracked changes could not be put in the Changes tab — {error}", { error: api.describeError(e) }));
    }
  }
  if (withComments) {
    comments.addImported(withComments.comments);
    await comments.flush();
    if (!revisions?.changes.length) rightTabs.openTab("comments");
  }
  return { summary: reportSummary(report) };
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
  await exchange.release();
  await api.closeProject(); // releases the lock on the folder and stops watching it
  doc.reset();
  clearGlobalUndo();
  save.reset();
  exchange.reset();
  revise.reset();
  directEdits.clear();
  comments.reset();
  bookmark.reset();
}

/** Folds a change made outside the app into the open project. */
async function syncExternal(paths: string[]) {
  const project = doc.project;
  if (!project) return;
  const byFile = new Map(doc.chapters.map((c) => [c.filename, c]));
  let structural = paths.includes("resources/styles.yaml"); // numbering formats may have changed
  const changed: { chapter: Chapter; text: string }[] = [];

  let exchangeChanged = false;
  let commentsChanged = false;
  for (const path of paths) {
    if (path === "resources/styles.yaml") continue;
    if (path.startsWith("resources/revisions/")) {
      exchangeChanged = true; // Claude's files: read together once the others are dealt with
      continue;
    }
    if (path === "resources/comments.yaml") {
      commentsChanged = true; // read again below, once the other files are dealt with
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
  if (commentsChanged) await comments.reload();
  // a chapter that changes while Claude is at work (or has just finished) was not changed through the proposals
  const behindProposals = exchange.claudeWindow();

  if (structural && !paths.includes("resources/styles.yaml")) {
    // our own structure changes also show up as files appearing and disappearing:
    // only a listing that differs from what we hold is a real external change
    const listed = (await api.openProjectAt(project.path)).chapters.map((f) => f.filename);
    structural = listed.length !== doc.chapters.length || listed.some((f, i) => f !== doc.chapters[i].filename);
  }

  if (structural) {
    if (behindProposals) toast.show(t("Files of the project were created or removed while Claude was working, without going through the proposals."), { lasts: 10000 });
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
    const before = chapter.savedText;
    const parsed = parseChapter(text, doc.numbering);
    doc.replaceChapterContent(chapter.id, parsed.name, scenesOf(parsed), text, parsed.raw === true, parsed.unnumbered === true, parsed.sceneless === true, parsed.part === true);
    if (behindProposals && before !== undefined) {
      // kept with its previous text, so that the author can put it back (the banner of the page says it)
      directEdits.note(chapter.filename ?? "", before);
    } else {
      toast.show(t("“{file}” reloaded: changed outside the application.", { file: chapter.filename ?? "" }));
    }
  }
}

/** Puts back the text that the chapters had before Claude wrote in them directly (the banner of the page offers it). */
export async function undoDirectEdits() {
  const left: typeof directEdits.list = [];
  for (const edit of directEdits.list) {
    const chapter = doc.chapters.find((c) => c.filename === edit.filename);
    if (!chapter || chapter.unloaded) continue;
    if (chapter.dirty) {
      toast.show(t("“{file}” has been edited since: it is not restored.", { file: edit.filename }));
      left.push(edit);
      continue;
    }
    try {
      await api.writeChapter(edit.filename, edit.before);
      const parsed = parseChapter(edit.before, doc.numbering);
      doc.replaceChapterContent(chapter.id, parsed.name, scenesOf(parsed), edit.before, parsed.raw === true, parsed.unnumbered === true, parsed.sceneless === true, parsed.part === true);
    } catch (e) {
      toast.show(api.describeError(e));
      left.push(edit);
    }
  }
  directEdits.list = left;
  if (!left.length) toast.show(t("The previous text is back."));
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
    if (!doc.hasUnsaved && !exchange.locked) {
      // (the revisions made here are written a moment after they are typed: the window waits for them)
      if (exchange.hasUnwritten) {
        event.preventDefault();
        await exchange.flushFiles();
        await win.destroy();
      }
      return;
    }
    event.preventDefault();
    if (!(await confirmLeaving(t("Close anyway")))) return;
    if (!doc.hasUnsaved || (await save.saveAll()) || (await api.askQuitAnyway())) {
      await exchange.release(); // (the chapters are not left read-only)
      await win.destroy();
    }
  });

  return () => {
    unlistenChanges();
    unlistenClose();
  };
}

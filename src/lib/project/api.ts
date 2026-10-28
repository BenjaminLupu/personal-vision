// Typed bridge to the Rust commands (src-tauri/src/lib.rs). Everything the
// interface knows about files goes through here, so the sync-service details
// stay on the Rust side (GUIDE.md, D1).
import { t } from "$lib/i18n";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { ask, message, open, save } from "@tauri-apps/plugin-dialog";
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";
import type { DocxModel } from "$lib/import/docx";
import type { Lookup } from "$lib/dictionary/model";

export type FileState = "local" | "online-only";
export type ChapterFile = { filename: string; state: FileState };
export type ProjectInfo = {
  path: string;
  name: string;
  provider: string;
  chapters: ChapterFile[];
  styles: string | null;
  meta: string | null;
};
export type ApiError = { code: string; message: string };

/** False in a plain browser (the Vite preview), where there is no backend. */
export const inTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const startupProject = () => invoke<string | null>("startup_project");
export const openProjectAt = (path: string) => invoke<ProjectInfo>("open_project", { path });
export const closeProject = () => invoke<void>("close_project");
/** Opens a `.docx` document with the program of the system (Word). */
export const openDocument = (path: string) => invoke<void>("open_document", { path });

/** Shows the folder of the open project in the file manager. */
export const openProjectFolder = () => invoke<void>("open_project_folder");

/** `force` reads an online-only file anyway, which downloads it. */
export const readChapter = (filename: string, force = false) => invoke<string>("read_chapter", { filename, force });
export const writeChapter = (filename: string, text: string) => invoke<void>("write_chapter", { filename, text });

/** A structure operation as files: see `Changes` in src-tauri/src/project.rs. */
export type Changes = {
  write: { filename: string; text: string }[];
  remove: string[];
  archive: { name: string; text: string }[];
};
export const writeProjectMeta = (text: string) => invoke<void>("write_project_meta", { text });
export const applyChanges = (changes: Changes) => invoke<void>("apply_changes", { changes });

/** What Claude and the application exchange, as raw texts (see src-tauri/src/exchange.rs). */
export type ExchangeFiles = {
  lock: string | null;
  ack: string | null;
  decisions: string | null;
  proposals: { name: string; text: string }[];
};
export const readExchange = () => invoke<ExchangeFiles>("read_exchange");
export const writeExchange = (name: string, text: string) => invoke<void>("write_exchange", { name, text });
export const deleteExchange = (name: string) => invoke<void>("delete_exchange", { name });
/** Makes the chapters read-only while Claude holds its lock, and writable again after; says how many files were changed. */
export const setChaptersReadOnly = (names: string[], readonly: boolean) => invoke<number>("set_chapters_readonly", { names, readonly });
/** Removes the lock of Claude if it has run out; says whether a file was removed. */
export const sweepLock = () => invoke<boolean>("sweep_lock");
/** A batch whose changes are all decided leaves `proposals/` for `archive/`. */
export const archiveBatch = (name: string) => invoke<void>("archive_batch", { name });

/** The skill for Claude Desktop, as a zip written where the author chooses (the native box asks where). */
export const exportSkill = (path: string) => invoke<void>("export_skill", { path });
export async function pickSkillFile(): Promise<string | null> {
  return save({ title: t("Save the skill for Claude Desktop"), defaultPath: "personalvision-skill.zip", filters: [{ name: t("ZIP archive"), extensions: ["zip"] }] });
}

/** The novel as a Word file (see src/lib/export/docx.ts for what `model` holds). */
export const exportDocx = (path: string, model: unknown) => invoke<void>("export_docx", { path, export: model });

/** The comments of the project: the text of `resources/comments.yaml` (null: there is none). */
export const readComments = () => invoke<string | null>("read_comments");
export const writeComments = (text: string) => invoke<void>("write_comments", { text });
export const readBookmark = () => invoke<string | null>("read_bookmark");
/** The French dictionary of the Dictionary tab: the lemmas that a word is a form of, with their forms and synonyms, or the words near it. */
export const dictionaryLookup = (word: string) => invoke<Lookup>("dictionary_lookup", { word });
export const writeBookmark = (text: string) => invoke<void>("write_bookmark", { text });

/** The Word template of the project: its styles and the text of the file of the roles (null: no template). */
export type ExportTemplateInfo = { styles: { id: string; name: string; kind: string; basedOn?: string | null; numbered: boolean }[]; roles: string | null };
export const exportTemplate = () => invoke<ExportTemplateInfo | null>("export_template");
/** Keeps a copy of a Word document in the project as its template. */
export const chooseExportTemplate = (source: string) => invoke<ExportTemplateInfo | null>("choose_export_template", { source });
export const removeExportTemplate = () => invoke<void>("remove_export_template");
export const writeExportStyles = (text: string) => invoke<void>("write_export_styles", { text });
export async function pickExportFile(defaultName: string): Promise<string | null> {
  return save({ title: t("Export the novel"), defaultPath: defaultName, filters: [{ name: t("Word document"), extensions: ["docx"] }] });
}

/** The system clipboard, as text (the browser's own in a plain browser, where there is no backend). */
export async function clipboardRead(): Promise<string> {
  return inTauri() ? ((await readText()) ?? "") : navigator.clipboard.readText();
}
export async function clipboardWrite(text: string): Promise<void> {
  if (inTauri()) await writeText(text);
  else await navigator.clipboard.writeText(text);
}

/** Asks before something is deleted; a plain browser confirm outside the app. */
export async function confirmDelete(message: string, okLabel = t("Delete")): Promise<boolean> {
  if (!inTauri()) return window.confirm(message);
  return ask(message, { title: t("Delete"), kind: "warning", okLabel, cancelLabel: t("Cancel") });
}

/** A confirmation with its own title and button; a plain browser confirm outside the app. */
export async function confirmAction(message: string, title: string, okLabel: string): Promise<boolean> {
  if (!inTauri()) return window.confirm(message);
  return ask(message, { title, kind: "warning", okLabel, cancelLabel: t("Cancel") });
}

/** A message in a window of its own, to be read and closed; a plain browser alert outside the app. */
export async function showMessage(text: string, title: string): Promise<void> {
  if (!inTauri()) {
    window.alert(text);
    return;
  }
  await message(text, { title, kind: "info" });
}

/** Asks before a global replacement; a plain browser confirm outside the app. */
export async function confirmReplaceAll(message: string): Promise<boolean> {
  if (!inTauri()) return window.confirm(message);
  return ask(message, { title: t("Replace all"), kind: "warning", okLabel: t("Replace"), cancelLabel: t("Cancel") });
}

/** Writes the first chapter of a new project into an empty folder (the folder is then opened). */
export const createProject = (path: string, filename: string, text: string, meta: string | null = null, styles: string | null = null, more: { filename: string; text: string }[] = [], report: string | null = null) =>
  invoke<void>("create_project", { path, filename, text, meta, styles, more, report });

/** Reads a Word document: its paragraphs, their styles and their text (see src-tauri/src/import.rs). */
export const importDocx = (path: string) => invoke<DocxModel>("import_docx", { path });
/** The same document with its tracked changes read, not accepted. */
export const importDocxRevisions = (path: string) => invoke<DocxModel>("import_docx_revisions", { path });
/** A small text file chosen by the author (a file of correspondence of styles). */
export const readTextFile = (path: string) => invoke<string>("read_text_file", { path });
/** The native box to pick the file of correspondence of an import; it opens where the last one was. */
export async function pickStyleMapFile(defaultPath?: string): Promise<string | null> {
  const picked = await open({ multiple: false, directory: false, title: t("Choose the file of correspondence of the styles"), defaultPath, filters: [{ name: t("File of correspondence"), extensions: ["yaml", "yml", "txt"] }] });
  return typeof picked === "string" ? picked : null;
}
/** The native box to pick the Word document to import. */
export async function pickDocxFile(): Promise<string | null> {
  const picked = await open({ multiple: false, directory: false, title: t("Import a Word document"), filters: [{ name: t("Word document"), extensions: ["docx"] }] });
  return typeof picked === "string" ? picked : null;
}

/** The native folder box (it lets the user create a folder, which is how a new project gets its place). */
export async function pickProjectFolder(title = t("Open a project")): Promise<string | null> {
  const picked = await open({ directory: true, multiple: false, title });
  return typeof picked === "string" ? picked : null;
}

/** Called with the project-relative paths that changed outside the app. */
export const onProjectChanged = (handler: (paths: string[]) => void): Promise<UnlistenFn> =>
  listen<string[]>("project-changed", (e) => handler(e.payload));

/** A chapter changed on disk while it has unsaved typing: whose version wins? */
export const askKeepMine = (filename: string) =>
  ask(t("“{file}” was changed elsewhere while you have unsaved changes.", { file: filename }), {
    title: t("Changed outside the application"),
    kind: "warning",
    okLabel: t("Keep my changes"),
    cancelLabel: t("Reload the file")
  });

/** Closing the window or leaving the project while Claude works on the text: what is not finished is lost. */
export const askLeaveWhileClaudeWorks = (okLabel: string) =>
  ask(
    t("If you close now, Claude will not be able to finish: what it has already proposed is kept, but the rest is lost. You will find the project again with the text unchanged."),
    { title: t("Claude is still working on your text"), kind: "warning", okLabel, cancelLabel: t("Stay") }
  );

export const askQuitAnyway = () =>
  ask(t("Some changes could not be saved. Quit anyway?"), {
    title: t("Could not save"),
    kind: "warning",
    okLabel: t("Quit"),
    cancelLabel: t("Stay")
  });

/** The text of an error of the backend. Its messages are English; the ones the author can meet are told again in the
 * language of the interface, from their code (the name they are about is taken out of the English message). */
export function describeError(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) {
    const { code, message } = e as ApiError;
    // the name between quotes (“name”, or «name» in an older message), else what follows the colon: "Invalid …: name"
    const name = /[«“]\s*(.*?)\s*[»”]/.exec(message)?.[1] ?? /:\s+(.*)$/.exec(message)?.[1] ?? "";
    switch (code) {
      case "no-project":
        return t("No project is open.");
      case "locked":
        return t("This project is already open in another PersonalVision window.");
      case "not-a-folder":
        return t("“{name}” is not a folder.", { name });
      case "online-only":
        return t("“{name}” is only available online.", { name });
      case "not-utf8":
        return t("“{name}” is not a UTF-8 file.", { name });
      case "not-empty":
        return t("This folder is not empty: choose an empty folder (the box lets you create one), or use “Open” for an existing project.");
      case "invalid-name":
        return t("Invalid file name: {name}", { name });
    }
    return String(message);
  }
  return String(e);
}

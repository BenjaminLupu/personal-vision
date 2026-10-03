// Typed bridge to the Rust commands (src-tauri/src/lib.rs). Everything the
// interface knows about files goes through here, so the sync-service details
// stay on the Rust side (GUIDE.md, D1).
import { t } from "$lib/i18n";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { ask, open, save } from "@tauri-apps/plugin-dialog";
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";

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
/** A batch whose changes are all decided leaves `proposals/` for `archive/`. */
export const archiveBatch = (name: string) => invoke<void>("archive_batch", { name });

/** The skill for Claude Desktop, as a zip written where the author chooses (the native box asks where). */
export const exportSkill = (path: string) => invoke<void>("export_skill", { path });
export async function pickSkillFile(): Promise<string | null> {
  return save({ title: t("Enregistrer le skill pour Claude Desktop"), defaultPath: "personalvision-skill.zip", filters: [{ name: t("Archive ZIP"), extensions: ["zip"] }] });
}

/** The novel as a Word file (see src/lib/export/docx.ts for what `model` holds). */
export const exportDocx = (path: string, model: unknown) => invoke<void>("export_docx", { path, export: model });
export async function pickExportFile(defaultName: string): Promise<string | null> {
  return save({ title: t("Exporter le roman"), defaultPath: defaultName, filters: [{ name: t("Document Word"), extensions: ["docx"] }] });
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
export async function confirmDelete(message: string, okLabel = t("Supprimer")): Promise<boolean> {
  if (!inTauri()) return window.confirm(message);
  return ask(message, { title: t("Supprimer"), kind: "warning", okLabel, cancelLabel: t("Annuler") });
}

/** A confirmation with its own title and button; a plain browser confirm outside the app. */
export async function confirmAction(message: string, title: string, okLabel: string): Promise<boolean> {
  if (!inTauri()) return window.confirm(message);
  return ask(message, { title, kind: "warning", okLabel, cancelLabel: t("Annuler") });
}

/** Asks before a global replacement; a plain browser confirm outside the app. */
export async function confirmReplaceAll(message: string): Promise<boolean> {
  if (!inTauri()) return window.confirm(message);
  return ask(message, { title: t("Tout remplacer"), kind: "warning", okLabel: t("Remplacer"), cancelLabel: t("Annuler") });
}

/** Writes the first chapter of a new project into an empty folder (the folder is then opened). */
export const createProject = (path: string, filename: string, text: string) => invoke<void>("create_project", { path, filename, text });

/** The native folder box (it lets the user create a folder, which is how a new project gets its place). */
export async function pickProjectFolder(title = t("Ouvrir un projet")): Promise<string | null> {
  const picked = await open({ directory: true, multiple: false, title });
  return typeof picked === "string" ? picked : null;
}

/** Called with the project-relative paths that changed outside the app. */
export const onProjectChanged = (handler: (paths: string[]) => void): Promise<UnlistenFn> =>
  listen<string[]>("project-changed", (e) => handler(e.payload));

/** A chapter changed on disk while it has unsaved typing: whose version wins? */
export const askKeepMine = (filename: string) =>
  ask(t("« {file} » a été modifié ailleurs alors que vous avez des modifications non enregistrées.", { file: filename }), {
    title: t("Modification externe"),
    kind: "warning",
    okLabel: t("Garder mes modifications"),
    cancelLabel: t("Recharger le fichier")
  });

/** Closing the window or leaving the project while Claude works on the text: what is not finished is lost. */
export const askLeaveWhileClaudeWorks = (okLabel: string) =>
  ask(
    t("Si vous fermez maintenant, Claude ne pourra pas finir : ce qu’il a déjà proposé est conservé, mais le reste est perdu. Vous retrouverez le projet avec le texte inchangé."),
    { title: t("Claude travaille encore sur votre texte"), kind: "warning", okLabel, cancelLabel: t("Rester") }
  );

export const askQuitAnyway = () =>
  ask(t("Des modifications n’ont pas pu être enregistrées. Quitter quand même ?"), {
    title: t("Enregistrement impossible"),
    kind: "warning",
    okLabel: t("Quitter"),
    cancelLabel: t("Rester")
  });

/** The text of an error of the backend. Its messages are French; the ones the author can meet are told again in the
 * language of the interface, from their code (the name they are about is taken out of the French message). */
export function describeError(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) {
    const { code, message } = e as ApiError;
    const name = /«\s*(.*?)\s*»/.exec(message)?.[1] ?? message.split(" : ").slice(1).join(" : ");
    switch (code) {
      case "no-project":
        return t("Aucun projet n'est ouvert.");
      case "locked":
        return t("Ce projet est déjà ouvert dans une autre fenêtre de PersonalVision.");
      case "not-a-folder":
        return t("« {name} » n'est pas un dossier.", { name });
      case "online-only":
        return t("« {name} » n'est disponible qu'en ligne.", { name });
      case "not-utf8":
        return t("« {name} » n'est pas un fichier UTF-8.", { name });
      case "not-empty":
        return t("Ce dossier n'est pas vide : choisissez un dossier vide (la boîte permet d'en créer un), ou utilisez « Ouvrir » pour un projet existant.");
      case "invalid-name":
        return t("Nom de fichier invalide : {name}", { name });
    }
    return String(message);
  }
  return String(e);
}

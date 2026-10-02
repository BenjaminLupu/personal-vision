// Typed bridge to the Rust commands (src-tauri/src/lib.rs). Everything the
// interface knows about files goes through here, so the sync-service details
// stay on the Rust side (GUIDE.md, D1).
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";

export type FileState = "local" | "online-only";
export type ChapterFile = { filename: string; state: FileState };
export type ProjectInfo = {
  path: string;
  name: string;
  provider: string;
  chapters: ChapterFile[];
  styles: string | null;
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

export async function pickProjectFolder(): Promise<string | null> {
  const picked = await open({ directory: true, multiple: false, title: "Ouvrir un projet" });
  return typeof picked === "string" ? picked : null;
}

/** Called with the project-relative paths that changed outside the app. */
export const onProjectChanged = (handler: (paths: string[]) => void): Promise<UnlistenFn> =>
  listen<string[]>("project-changed", (e) => handler(e.payload));

export function describeError(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as ApiError).message);
  return String(e);
}

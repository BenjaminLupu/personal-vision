// The project's own settings, `resources/project.yaml` (GUIDE.md, section 4): its title,
// which is optional, and whether chapters have titles. A project that was never given any
// setting has no file; keys this version does not know are kept when the file is rewritten.
import { parse, stringify } from "yaml";

export type ProjectSettings = {
  /** The title of the project; empty means none. */
  title: string;
  /** Chapters have titles (the default). When off, they are hidden — kept in the files, not exported. */
  chapterTitles: boolean;
  /** No chapters (a short story): the text is a run of scenes in one file, the chapter level is not shown. */
  noChapters: boolean;
  /** Each chapter shows, beside its title, how many signs (spaces included) it holds. Off by default. */
  chapterCounter?: boolean;
};

export const DEFAULT_SETTINGS: ProjectSettings = { title: "", chapterTitles: true, noChapters: false, chapterCounter: false };

function read(text: string | null | undefined): Record<string, unknown> {
  if (!text) return {};
  try {
    const value = parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The settings in a `project.yaml`; defaults for a missing, unreadable or incomplete file. */
export function parseProjectMeta(text: string | null | undefined): ProjectSettings {
  const o = read(text);
  return { title: typeof o.title === "string" ? o.title : "", chapterTitles: o.chapterTitles !== false, noChapters: o.noChapters === true, chapterCounter: o.chapterCounter === true };
}

/** The file for these settings, over what the previous file held (its other keys stay). */
export function serializeProjectMeta(settings: ProjectSettings, previous?: string | null): string {
  const o = read(previous);
  o.title = settings.title;
  if (settings.chapterTitles) delete o.chapterTitles;
  else o.chapterTitles = false;
  if (settings.noChapters) o.noChapters = true;
  else delete o.noChapters;
  if (settings.chapterCounter) o.chapterCounter = true;
  else delete o.chapterCounter;
  return stringify(o);
}

/** Whether these settings would need a file at all. */
export const needsFile = (settings: ProjectSettings) => settings.title !== "" || !settings.chapterTitles || settings.noChapters || settings.chapterCounter === true;

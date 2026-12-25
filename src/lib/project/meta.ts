// The project's own settings, `resources/project.yaml` (GUIDE.md, section 4): its title,
// which is optional, and whether chapters have titles. A project that was never given any
// setting has no file; keys this version does not know are kept when the file is rewritten.
import { parse, stringify } from "yaml";

/** The language of the text of the novel (not of the interface): it sets the proofing language of the exported file and the
 * language the editor declares for the text. French is the default (a project with no `language` is French). */
export type TextLanguage = "fr" | "en";
export const TEXT_LANGUAGES: { code: TextLanguage; label: string; proofing: string }[] = [
  { code: "fr", label: "Français", proofing: "fr-FR" },
  { code: "en", label: "English", proofing: "en-US" }
];
/** The language code Word proofs in, for a language of the text. */
export const proofingOf = (language: TextLanguage | undefined): string => TEXT_LANGUAGES.find((l) => l.code === language)?.proofing ?? "fr-FR";

export type ProjectSettings = {
  /** The title of the project; empty means none. */
  title: string;
  /** Chapters have titles (the default). When off, they are hidden — kept in the files, not exported. */
  chapterTitles: boolean;
  /** Parts have titles (the default). When off, a part is only "Partie 2": the titles are hidden — kept in the files, not exported. */
  partTitles?: boolean;
  /** No chapters (a short story): the text is a run of scenes in one file, the chapter level is not shown. */
  noChapters: boolean;
  /** Each chapter shows, beside its title, its counts (signs and/or words, as chosen below). Off by default. */
  chapterCounter?: boolean;
  /** Each part shows, beside its title, the counts of the part: its title and its chapters, up to the next part. Off by default. */
  partCounter?: boolean;
  /** Each scene shows its counts beside its title (a raw text, on its frame). Off by default. */
  sceneCounter?: boolean;
  /** The counts shown in the status bar and beside the chapters: the signs (spaces included), on by default, and the words, off by default;
   * the two are chosen apart. */
  countSigns?: boolean;
  countWords?: boolean;
  /** The navigation shows, beside each scene, how many footnotes it holds (B11). Off by default. */
  /** The language of the text; French when absent. */
  language?: TextLanguage;
  /** The editor underlines misspelled words, in the language of the text. On by default. */
  spellcheck?: boolean;
  /** The editors put the no-break spaces of French typography as the author types (; ! ? :). On by default; it only acts on a text in French. */
  frenchTypography?: boolean;
};

export const DEFAULT_SETTINGS: ProjectSettings = { title: "", chapterTitles: true, partTitles: true, noChapters: false, chapterCounter: false, partCounter: false, sceneCounter: false, countSigns: true, countWords: false, language: "fr", spellcheck: true, frenchTypography: true };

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
  return { title: typeof o.title === "string" ? o.title : "", chapterTitles: o.chapterTitles !== false, partTitles: o.partTitles !== false, noChapters: o.noChapters === true, chapterCounter: o.chapterCounter === true, partCounter: o.partCounter === true, sceneCounter: o.sceneCounter === true, countSigns: o.countSigns !== false, countWords: o.countWords === true, language: o.language === "en" ? "en" : "fr", spellcheck: o.spellcheck !== false, frenchTypography: o.frenchTypography !== false };
}

/** The file for these settings, over what the previous file held (its other keys stay). */
export function serializeProjectMeta(settings: ProjectSettings, previous?: string | null): string {
  const o = read(previous);
  o.title = settings.title;
  if (settings.chapterTitles) delete o.chapterTitles;
  else o.chapterTitles = false;
  if (settings.partTitles === false) o.partTitles = false;
  else delete o.partTitles;
  if (settings.noChapters) o.noChapters = true;
  else delete o.noChapters;
  if (settings.chapterCounter) o.chapterCounter = true;
  else delete o.chapterCounter;
  if (settings.partCounter) o.partCounter = true;
  else delete o.partCounter;
  if (settings.sceneCounter) o.sceneCounter = true;
  else delete o.sceneCounter;
  if (settings.countSigns === false) o.countSigns = false;
  else delete o.countSigns;
  if (settings.countWords) o.countWords = true;
  else delete o.countWords;
  delete o.noteCounter; // (the option is gone: the counters of the navigation are a choice of the device)
  if (settings.language && settings.language !== "fr") o.language = settings.language;
  else delete o.language;
  if (settings.spellcheck === false) o.spellcheck = false;
  else delete o.spellcheck;
  if (settings.frenchTypography === false) o.frenchTypography = false;
  else delete o.frenchTypography;
  return stringify(o);
}

/** Whether these settings would need a file at all. */
export const needsFile = (settings: ProjectSettings) => settings.title !== "" || !settings.chapterTitles || settings.partTitles === false || settings.noChapters || settings.chapterCounter === true || settings.partCounter === true || settings.sceneCounter === true || settings.countSigns === false || settings.countWords === true || (settings.language ?? "fr") !== "fr" || settings.spellcheck === false || settings.frenchTypography === false;

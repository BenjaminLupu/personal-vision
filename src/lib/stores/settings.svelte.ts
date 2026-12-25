// The settings of this device (menu ☰ › Réglages): who the author is, for the files that are exported, and the
// language of the interface. Remembered on this device only, like the zoom and the width of the panels; not in
// the project, which can be opened elsewhere by someone else.

const AUTHOR = "pv-author";
const LANGUAGE = "pv-language";
const SHOW_NBSP = "pv-show-nbsp";

export type Language = "fr" | "en";
/** The languages the interface can be shown in. English is offered once its translation exists. */
export const LANGUAGES: { code: Language; label: string; available: boolean }[] = [
  { code: "fr", label: "Français", available: true },
  { code: "en", label: "English", available: true }
];

/** The language to start with when none was chosen (BACKLOG.md, B15): the first language the system gives is French →
 * French; anything else (English, or a language the interface does not have yet) → English, the language of the code. */
export function languageOf(systemLanguages: readonly string[] | undefined): Language {
  const first = (systemLanguages?.[0] ?? "").toLowerCase();
  return first === "fr" || first.startsWith("fr-") ? "fr" : "en";
}

const systemLanguages = (): readonly string[] | undefined => (typeof navigator === "undefined" ? undefined : navigator.languages?.length ? navigator.languages : [navigator.language]);

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return ""; // unavailable (private window, cleared data…): the default applies
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* the setting still applies for this session */
  }
}

class SettingsStore {
  /** The dialog is showing. */
  open = $state(false);
  /** Written as the author in the Word files that are exported (empty: none). */
  author = $state(read(AUTHOR));
  language = $state<Language>(LANGUAGES.some((l) => l.code === read(LANGUAGE) && l.available) ? (read(LANGUAGE) as Language) : languageOf(systemLanguages()));

  /** The no-break spaces are marked in the text by a small dot (a choice of this device, off by default). */
  showNbsp = $state(read(SHOW_NBSP) === "1");

  setShowNbsp(on: boolean) {
    this.showNbsp = on;
    write(SHOW_NBSP, on ? "1" : "0");
  }
  setAuthor(value: string) {
    this.author = value;
    write(AUTHOR, value);
  }
  setLanguage(code: Language) {
    if (!LANGUAGES.find((l) => l.code === code)?.available) return;
    this.language = code;
    write(LANGUAGE, code);
  }
}

export const settings = new SettingsStore();

import { parse } from "yaml";
import { t } from "$lib/i18n";

/** Numbering prefix format per heading level; `null` means numbering is off. */
export type Numbering = { chapter: string | null; scene: string | null };

export const DEFAULT_NUMBERING: Numbering = { chapter: "Chapitre {n} – ", scene: "-{n}- " };

/** The word of a part (B62): the author cannot change it, it follows the language of the text. */
export const partWord = (language: string | undefined): string => (language?.startsWith("en") ? "Part" : "Partie");

/** The heading of a part: "Partie 2 – Les Hauts-Plateaux", or "Partie 2" when it has no title. */
export const partHeading = (word: string, n: number, title: string): string => (title.trim() ? `${word} ${n} – ${title.trim()}` : `${word} ${n}`);

const PART_PREFIX = /^(?:partie|part)\s+\d+\s*(?:[–—-]\s*|$)/i;
/** The title of a part as its file writes it, without the "Partie 2 – " before it (empty when it has none). */
export const stripPartPrefix = (heading: string): string => heading.trim().replace(PART_PREFIX, "").trim();

/** The word of a chapter heading for a language of the text ("fr", "en", or a code such as "en-US"). */
export const chapterWord = (language: string | undefined): string => (language?.startsWith("en") ? "Chapter" : "Chapitre");

/** The numbering a new project of this language starts with: its words are written in its files, so they follow the language
 * the project was made in; changing the language of the text later does not rewrite them. */
export const numberingFor = (language: string | undefined): Numbering => (language?.startsWith("en") ? { chapter: "Chapter {n} – ", scene: "-{n}- " } : DEFAULT_NUMBERING);

/** The `resources/styles.yaml` a new project starts with: none for French (the defaults are French), the heading words for English. */
export const stylesFor = (language: string | undefined): string | null => (language?.startsWith("en") ? 'heading1:\n  numbering:\n    format: "Chapter {n} – "\n' : null);

/** The words in the names of the files kept in `resources/little-darlings/` ("… - scene - …"): in English whatever the language of the text
 * (the names of the files are technical; the author's choice, 0.2.x). The parameter is kept for the callers. */
export const archiveWords = (_language?: string): { chapter: string; scene: string; raw: string; epigraph: string } => ({ chapter: "chapter", scene: "scene", raw: "raw text", epigraph: "epigraph" });

/** The name a new chapter file gets (after its number) when its title is not set yet: in English whatever the language of the text. */
export const newChapterSlug = (_language?: string): string => "untitled";

function levelFormat(level: unknown, fallback: string): string | null {
  const numbering = (level as { numbering?: { enabled?: unknown; format?: unknown } } | null | undefined)?.numbering;
  if (numbering?.enabled === false) return null;
  return typeof numbering?.format === "string" ? numbering.format : fallback;
}

/**
 * Reads the numbering formats out of a project's `styles.yaml` (GUIDE.md,
 * section 4). A missing file or property falls back to the defaults, like the
 * property-by-property inheritance from the global styles will; a file that
 * is not valid YAML falls back too, with a warning to show.
 */
export function parseNumbering(yamlText: string | null | undefined): { numbering: Numbering; warning?: string } {
  if (!yamlText) return { numbering: DEFAULT_NUMBERING };
  try {
    const doc = parse(yamlText) as { heading1?: unknown; heading2?: unknown } | null;
    return {
      numbering: {
        chapter: levelFormat(doc?.heading1, DEFAULT_NUMBERING.chapter!),
        scene: levelFormat(doc?.heading2, DEFAULT_NUMBERING.scene!)
      }
    };
  } catch (e) {
    return { numbering: DEFAULT_NUMBERING, warning: t("styles.yaml cannot be read: {error}", { error: (e as Error).message.split("\n")[0] }) };
  }
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The text a title gets in front of it for number `n` (empty if numbering is off). */
export function prefixFor(format: string | null, n: number): string {
  return format ? format.replace("{n}", String(n)) : "";
}

/** The number alone ("Chapitre 3"): the prefix without its separator, or a plain label if numbering is off. */
export function bareLabel(prefix: string, n: number, word = "Chapitre"): string {
  return prefix.replace(/[\s–—:·.-]+$/u, "") || `${word} ${n}`;
}

/** Removes the numbering prefix from a heading, but only if it matches the
 * configured format exactly (GUIDE.md: a title that merely starts with a
 * number must not be mistaken for a prefix). */
export function stripPrefix(title: string, format: string | null): string {
  if (!format || !format.includes("{n}")) return title;
  const [before, after] = format.split("{n}");
  const re = new RegExp(`^${escapeRegex(before)}\\d+${escapeRegex(after)}`);
  return title.replace(re, "");
}

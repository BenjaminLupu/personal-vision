// The file of correspondence of an import (BACKLOG.md, B29): which styles of a Word document are the title of the book,
// the chapters, the scenes, the asterisms. The author writes it by hand, in a folder of their own, and gives it for each
// import (it is the same for all the books that use the same styles):
//
//   project-title: ["Titre"]
//   chapter: ["Titre 2", "Prologue/Épilogue"]
//   scene: ["Titre 3"]
//   asterism: ["Astérisque"]
//   chapter-title: ["Titre 1"]       (the title of a chapter, on a line of its own after an empty chapter paragraph)
//   unnumbered: ["Prologue", "Épilogue"]   (an unnumbered chapter: a chapter with a title and no number; "Section", "Prologue", "Épilogue", "Interlude" are known)
//   part: ["Partie"]                 (a part: a separator between chapters, with a number and a title that may be empty; "Part" and "Partie" are known)
//   sceneless: ["Préface"]          (a text without scenes: a foreword, a preface, acknowledgements; "Préface", "Avant-propos", "Remerciements", "Postface", "Preface", "Foreword", "Acknowledgements", "Afterword" are known)
//   epigraph: ["Épigraphe"]          (a short quotation at the head of a chapter or of the book; "Epigraph" and "Épigraphe" are known)
//
// The names are the ones Word shows. A style based on one of them counts as it. A role that the file does not mention keeps
// Word's own style for it (Title, Heading 1, Heading 2), unless the file gives that style to another role.
import { parse } from "yaml";
import { t } from "$lib/i18n";

/** The names of the styles (as Word names them) that mean each role. */
export type StyleMap = { title: string[]; chapter: string[]; scene: string[]; asterism: string[]; chapterTitle?: string[]; epigraph?: string[]; unnumbered?: string[]; sceneless?: string[]; part?: string[] };
/** Word's own styles: "Title" is the title of the book, "Heading 1" a chapter, "Heading 2" a scene. */
export const DEFAULT_STYLE_MAP: StyleMap = { title: ["title"], chapter: ["heading 1"], scene: ["heading 2"], asterism: [] };

/** The styles that mean an epigraph when the file of correspondence says nothing of it (the style that the export writes, and its French name). */
export const DEFAULT_EPIGRAPH_STYLES = ["epigraph", "épigraphe"];

/** The styles that mean an unnumbered chapter (B58) when the file of correspondence says nothing of it: the style that the export writes, and the usual names. */
/** The styles that mean a text without scenes (B61) when the file of correspondence says nothing of it: the usual names of the texts that have no scenes. */
export const DEFAULT_SCENELESS_STYLES = [
  "text without scenes",
  "texte sans scène",
  "préface",
  "preface",
  "avant-propos",
  "foreword",
  "remerciements",
  "acknowledgements",
  "acknowledgments",
  "postface",
  "afterword",
  "avertissement",
  "avis au lecteur"
];

/** The styles that mean a part (B62) when the file of correspondence says nothing of it: the style that the export writes, and its French name. */
export const DEFAULT_PART_STYLES = ["part", "partie"];

export const DEFAULT_UNNUMBERED_STYLES = ["unnumbered chapter", "chapitre hors numérotation", "chapitre non numéroté", "section", "section libre", "prologue", "épilogue", "epilogue", "interlude"];

type Role = keyof StyleMap;

/** The keys of the file, in English, and the role each one names (`title` is accepted for `project-title`). */
const KEYS: Record<string, Role> = { "project-title": "title", title: "title", chapter: "chapter", scene: "scene", asterism: "asterism", "chapter-title": "chapterTitle", epigraph: "epigraph", unnumbered: "unnumbered", sceneless: "sceneless", part: "part" };

// Word writes the names of its own styles in English in the file, and shows them in the language of the program:
// "Titre 2", "Überschrift 2", "Título 2" are all "heading 2".
const HEADING = /^(?:heading|titre|überschrift|título|titolo|rubrik|kop)\s*([1-9])$/;
const TITLE = /^(?:title|titre|titel|título|titolo|titel)$/;
const SUBTITLE = /^(?:subtitle|sous-titre|untertitel|subtítulo|sottotitolo|ondertitel)$/;

/** A style name in one form, whatever the language it is shown in: the same style has the same form in Word's file and in a file of correspondence. */
export function canonicalStyle(name: string): string {
  const n = name.trim().toLowerCase().replace(/\s+/g, " ");
  const heading = HEADING.exec(n);
  if (heading) return `heading ${heading[1]}`;
  if (TITLE.test(n)) return "title";
  if (SUBTITLE.test(n)) return "subtitle";
  return n;
}

export type StyleMapResult = { map: StyleMap; problems: string[] };

/** The styles of a file of correspondence. Throws with a message for a file that cannot be used at all; `problems` are things to say. */
export function parseStyleMap(text: string): StyleMapResult {
  let data: unknown;
  try {
    data = parse(text);
  } catch (e) {
    throw new Error(t("the file is not valid YAML ({detail})", { detail: e instanceof Error ? e.message.split("\n")[0] : String(e) }));
  }
  if (data === null || data === undefined) return { map: DEFAULT_STYLE_MAP, problems: [] };
  if (typeof data !== "object" || Array.isArray(data)) throw new Error(t("the file must list roles: project-title, chapter, chapter-title, scene, asterism, epigraph, unnumbered, sceneless, part"));

  const problems: string[] = [];
  const given: Partial<Record<Role, string[]>> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const role = KEYS[key];
    if (!role) {
      problems.push(t("“{key}” is not a role (project-title, chapter, chapter-title, scene, asterism, epigraph, unnumbered, sceneless, part)", { key }));
      continue;
    }
    const names = (Array.isArray(value) ? value : [value]).filter((v) => v !== null && v !== undefined).map((v) => String(v).trim()).filter(Boolean);
    given[role] = [...(given[role] ?? []), ...names];
  }

  // a style cannot be two roles
  const owner = new Map<string, Role>();
  for (const role of Object.keys(given) as Role[]) {
    for (const name of given[role]!) {
      const known = owner.get(canonicalStyle(name));
      if (known && known !== role) throw new Error(t("the style “{name}” is both {first} and {second}", { name, first: known, second: role }));
      owner.set(canonicalStyle(name), role);
    }
  }

  // a role that the file does not mention keeps Word's style, unless the file gave that style to another role
  const map: StyleMap = { title: [], chapter: [], scene: [], asterism: [] };
  for (const role of ["title", "chapter", "scene", "asterism"] as const) {
    map[role] = given[role] ?? DEFAULT_STYLE_MAP[role].filter((n) => !owner.has(canonicalStyle(n)));
  }
  if (given.chapterTitle) map.chapterTitle = given.chapterTitle;
  if (given.epigraph) map.epigraph = given.epigraph;
  if (given.unnumbered) map.unnumbered = given.unnumbered;
  if (given.sceneless) map.sceneless = given.sceneless;
  if (given.part) map.part = given.part;
  return { map, problems };
}

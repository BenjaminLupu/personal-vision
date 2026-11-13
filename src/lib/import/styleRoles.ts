// The styles of a Word document and the role that each one is given at the import (BACKLOG.md, B71): the window lists the styles
// that the document uses, each with a first guess of its role that the author corrects, and the choices become the
// correspondence that `buildImport` reads (styleMap.ts). Pure.
import { DEFAULT_EPIGRAPH_STYLES, DEFAULT_PART_STYLES, DEFAULT_SCENELESS_STYLES, DEFAULT_UNNUMBERED_STYLES, canonicalStyle, type StyleMap } from "./styleMap";
import type { DocxModel } from "./docx";

/** What a style can be at the import, in the order of the list. An asterism is not a style: it is a paragraph of asterisks alone. */
export const ROLE_CHOICES = ["text", "title", "part", "chapter", "chapter-title", "unnumbered", "sceneless", "scene", "epigraph"] as const;
export type RoleChoice = (typeof ROLE_CHOICES)[number];

/** A style of the document: how many paragraphs have it, what it is taken for, and whether the guess is a real one. */
export type StyleRow = { name: string; count: number; role: RoleChoice; toCheck: boolean };

/** Names of the styles that are the text itself: they are not worth a second look. */
const BODY_STYLES = [
  "normal",
  "standard",
  "body text",
  "corps de texte",
  "text body",
  "first paragraph",
  "premier paragraphe",
  "no spacing",
  "sans interligne",
  "list paragraph",
  "paragraphe de liste",
  "plain text",
  "texte brut"
];

/** The names of the styles for the roles that are not Word's headings (the template of the export, and the usual names). */
const CHAPTER_STYLES = ["chapitre", "chapitres", "chapter", "chapters"];
const SCENE_STYLES = ["scène", "scènes", "scene", "scenes"];

const norm = canonicalStyle;
const among = (names: string[], style: string) => names.some((n) => norm(n) === norm(style));

/** The role that a name of style means by itself, or null (Word's own: Title, Heading 1, Heading 2). */
function roleOfName(style: string): RoleChoice | null {
  const n = norm(style);
  if (n === "title") return "title";
  if (n === "heading 1" || among(CHAPTER_STYLES, n)) return "chapter";
  if (n === "heading 2" || among(SCENE_STYLES, n)) return "scene";
  if (among(DEFAULT_PART_STYLES, n)) return "part";
  if (among(DEFAULT_EPIGRAPH_STYLES, n)) return "epigraph";
  if (among(DEFAULT_UNNUMBERED_STYLES, n)) return "unnumbered";
  if (among(DEFAULT_SCENELESS_STYLES, n)) return "sceneless";
  return null;
}

/** The first guess for a style, from its name and then from the styles it is based on (`chain`: its own first, as the model lists them). */
export function guessRole(chain: string[]): { role: RoleChoice; toCheck: boolean } {
  for (const style of chain) {
    const role = roleOfName(style);
    if (role) return { role, toCheck: false };
  }
  // no name says anything: the text, which is not a surprise for Word's own text styles and is one for the others
  return { role: "text", toCheck: !(chain[0] === undefined || among(BODY_STYLES, chain[0])) };
}

/** The rows of the window: the styles that the document uses (those to check first, then the most used first). */
export function rowsFromModel(model: Pick<DocxModel, "paragraphs" | "styles">): StyleRow[] {
  const chains = new Map<string, string[]>();
  for (const p of model.paragraphs) {
    const own = p.styles[0] ?? "Normal";
    if (!chains.has(own)) chains.set(own, p.styles.length ? p.styles : ["Normal"]);
  }
  const rows = model.styles.map((s) => ({ name: s.name, count: s.count, ...guessRole(chains.get(s.name) ?? [s.name]) }));
  // (a stable sort: the more used first, as the model lists them, inside each group)
  return [...rows.filter((r) => r.toCheck), ...rows.filter((r) => !r.toCheck)];
}

/** The correspondence that the rows make. Every role has its list, empty or not: a style given to the text is the text, whatever it is based on. */
export function styleMapFromRows(rows: StyleRow[]): StyleMap {
  const of = (role: RoleChoice) => rows.filter((r) => r.role === role).map((r) => r.name);
  return {
    title: of("title"),
    chapter: of("chapter"),
    scene: of("scene"),
    asterism: [],
    chapterTitle: of("chapter-title"),
    epigraph: of("epigraph"),
    unnumbered: of("unnumbered"),
    sceneless: of("sceneless"),
    part: of("part"),
    text: of("text")
  };
}

/** The rows give the document some structure: a title of the book, chapters, scenes, parts… (else it is imported as one raw text). */
export const hasStructure = (rows: StyleRow[]): boolean => rows.some((r) => r.role !== "text" && r.role !== "title" && r.role !== "epigraph");

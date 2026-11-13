// The correspondence of an import: which styles of a Word document are the title of the book, the chapters, the scenes, and so
// on. The author makes it in the window of the import, by giving a role to each style of the document (styleRoles.ts builds it
// from what is chosen there); this file holds its shape, the names that are known without being told, and the way the names of
// the styles are compared.
//
// The names are the ones Word shows. A style based on one of them counts as it, unless the correspondence says that the style
// itself is plain text (`text`). A role that the correspondence does not mention keeps Word's own style for it (Title, Heading 1,
// Heading 2), unless the correspondence gives that style to another role.

/** The names of the styles (as Word names them) that mean each role. */
export type StyleMap = {
  title: string[];
  chapter: string[];
  scene: string[];
  asterism: string[];
  /** The title of a chapter, on a line of its own after an empty chapter paragraph. */
  chapterTitle?: string[];
  epigraph?: string[];
  unnumbered?: string[];
  sceneless?: string[];
  part?: string[];
  /** Styles that are plain text: the styles they are based on are not looked at. */
  text?: string[];
};
/** Word's own styles: "Title" is the title of the book, "Heading 1" a chapter, "Heading 2" a scene. */
export const DEFAULT_STYLE_MAP: StyleMap = { title: ["title"], chapter: ["heading 1"], scene: ["heading 2"], asterism: [] };

/** The styles that mean an epigraph when the correspondence says nothing of it (the style that the export writes, and its French name). */
export const DEFAULT_EPIGRAPH_STYLES = ["epigraph", "épigraphe"];

/** The styles that mean a text without scenes (B61) when the correspondence says nothing of it: the usual names of the texts that have no scenes. */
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

/** The styles that mean a part (B62) when the correspondence says nothing of it: the style that the export writes, and its French name. */
export const DEFAULT_PART_STYLES = ["part", "partie"];

/** The styles that mean an unnumbered chapter (B58) when the correspondence says nothing of it: the style that the export writes, and the usual names. */
export const DEFAULT_UNNUMBERED_STYLES = ["unnumbered chapter", "chapitre hors numérotation", "chapitre non numéroté", "section", "section libre", "prologue", "épilogue", "epilogue", "interlude"];

// Word writes the names of its own styles in English in the file, and shows them in the language of the program:
// "Titre 2", "Überschrift 2", "Título 2" are all "heading 2".
const HEADING = /^(?:heading|titre|überschrift|título|titolo|rubrik|kop)\s*([1-9])$/;
const TITLE = /^(?:title|titre|titel|título|titolo|titel)$/;
const SUBTITLE = /^(?:subtitle|sous-titre|untertitel|subtítulo|sottotitolo|ondertitel)$/;

/** A style name in one form, whatever the language it is shown in: the same style has the same form in Word's file and in a correspondence. */
export function canonicalStyle(name: string): string {
  const n = name.trim().toLowerCase().replace(/\s+/g, " ");
  const heading = HEADING.exec(n);
  if (heading) return `heading ${heading[1]}`;
  if (TITLE.test(n)) return "title";
  if (SUBTITLE.test(n)) return "subtitle";
  return n;
}

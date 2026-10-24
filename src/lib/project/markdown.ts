import { stripPartPrefix, stripPrefix, type Numbering } from "./styles";
import { ASTERISM_LINE, EPIGRAPH_LINE, PART_LINE, RAW_LINE, SCENELESS_LINE, UNNUMBERED_LINE } from "./scenes";
import { NOTE_DEFINITION, withNotesForCalls, type Note } from "./notes";
import { EMPTY_LINE, LIST_MARK, isListItem, tidyEmpties } from "./paragraphs";

export const DEFAULT_TITLE = "…"; // GUIDE.md, decision 84

export type ParsedScene = { title: string; paragraphs: string[]; kind?: "asterism" | "raw" | "epigraph" | "body"; notes?: Note[] };
/** `raw`: the file holds one raw text (or one epigraph) and nothing else (no chapter title): a raw text outside any chapter (B27), or the epigraph of the book (B57). */
/** `unnumbered`: an unnumbered chapter (B58): a chapter with a title that has no number (the line `<!-- unnumbered -->` under its title). */
/** `sceneless`: a text without scenes (B61): an unnumbered chapter with one block of text (a scene of the kind `body`) and nothing else. */
/** `part`: a part (B62): a separator between chapters, with no text, a number (written by the application) and a title that may be empty (`name`). */
export type ParsedChapter = { name: string; scenes: ParsedScene[]; raw?: boolean; unnumbered?: boolean; sceneless?: boolean; part?: boolean };

const HEADING = /^(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;
/** The indentation of the lines of a note after its first one: four spaces, or a tab. */
const NOTE_INDENT = /^(?: {1,4}|\t)/;
const IS_INDENTED = /^(?: {4}|\t)/;

/**
 * Reads a chapter file: H1 is the chapter title, each H2 opens a scene, the
 * rest is paragraphs kept as raw Markdown (rendered by `inline.ts` for now;
 * ProseMirror takes over in phase 3). A numbering prefix is removed from a
 * title only when it matches the project's configured format exactly.
 *
 * A footnote (`[^label]: text`, B11) belongs to the scene it is written in: its first
 * paragraph is the rest of its line, the next paragraphs are indented by four spaces. A
 * call in the text (`[^label]`) that has no note gets an empty one.
 *
 * A raw text (B27) starts at a line `<!-- raw -->`: it has no title, and runs to the next scene,
 * asterism or raw text. A file that holds only one, with no chapter title, is a raw text of its own.
 * An epigraph (B57) is the same with the line `<!-- epigraph -->`: no title, no number; alone in a file, it is the epigraph of the book.
 * An unnumbered chapter (B58) is a chapter that is not numbered: the line `<!-- unnumbered -->` right under its title.
 * A part (B62) is a file with the line `<!-- part -->` right under its title ("Partie 2 – Les Hauts-Plateaux") and nothing else.
 * A text without scenes (B61) is one that has no scenes: the line `<!-- sceneless -->` right under its title, and its text after it.
 */
export function parseChapter(text: string, numbering: Numbering): ParsedChapter {
  let name: string | null = null;
  const scenes: ParsedScene[] = [];
  let scene: ParsedScene | null = null;
  let note: Note | null = null; // the note being read: the lines indented after it are its text
  let block: string[] = [];
  let unnumbered = false;
  let sceneless = false;
  let part = false;
  let titleLine = ""; // the title as written, for a part: "Partie 2 – Titre"

  const ensureScene = (): ParsedScene => {
    if (!scene) {
      scene = { title: DEFAULT_TITLE, paragraphs: [] };
      scenes.push(scene);
    }
    return scene;
  };

  const flushBlock = () => {
    if (!block.length) return;
    // consecutive lines are one paragraph; a line ending in two spaces is a hard break (the next lines of an item of a list are indented)
    const lines = isListItem(block[0]) ? block.map((l, i) => (i === 0 ? l : l.replace(/^ {1,2}/, ""))) : block;
    const joined = lines.reduce(
      (acc, line, i) => (i === 0 ? line : / {2}$/.test(lines[i - 1]) ? acc.replace(/ +$/, "") + "\n" + line : acc + " " + line),
      ""
    );
    const text = joined.trim();
    if (note) {
      if (text !== EMPTY_LINE) note.paragraphs.push(text); // an empty paragraph means nothing in a note
    } else ensureScene().paragraphs.push(text === EMPTY_LINE ? "" : text); // an empty paragraph (B26)
    block = [];
  };

  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (line.trim() === ASTERISM_LINE) {
      // an asterism ends the scene before it; what follows starts a scene of its own
      flushBlock();
      scenes.push({ kind: "asterism", title: "*", paragraphs: [] });
      scene = null;
      note = null;
      continue;
    }
    if (line.trim() === RAW_LINE) {
      flushBlock();
      scene = { kind: "raw", title: "", paragraphs: [] };
      scenes.push(scene);
      note = null;
      continue;
    }
    if (line.trim() === UNNUMBERED_LINE && name !== null && scenes.length === 0 && block.length === 0) {
      unnumbered = true; // (only before anything else: later it is just a line of text)
      continue;
    }
    if (line.trim() === PART_LINE && name !== null && scenes.length === 0 && block.length === 0) {
      part = true; // (only right under the title)
      continue;
    }
    if (line.trim() === SCENELESS_LINE && name !== null && scenes.length === 0 && block.length === 0) {
      // (only right under the title) the text that follows is the one block of text of the chapter, which is not numbered either
      unnumbered = true;
      sceneless = true;
      scene = { kind: "body", title: "", paragraphs: [] };
      scenes.push(scene);
      continue;
    }
    if (line.trim() === EPIGRAPH_LINE) {
      flushBlock();
      scene = { kind: "epigraph", title: "", paragraphs: [] };
      scenes.push(scene);
      note = null;
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading && heading[1].length <= 2) {
      flushBlock();
      note = null;
      const raw = heading[2] ?? "";
      if (heading[1].length === 1) {
        if (name === null) {
          name = stripPrefix(raw, numbering.chapter) || DEFAULT_TITLE;
          titleLine = raw;
          continue;
        }
        // a second H1 is not a valid chapter title: keep it as text
        block.push(line);
        continue;
      }
      scene = { title: stripPrefix(raw, numbering.scene) || DEFAULT_TITLE, paragraphs: [] };
      scenes.push(scene);
      continue;
    }
    if (line.trim() === "") {
      flushBlock();
      continue;
    }
    const definition = NOTE_DEFINITION.exec(line);
    if (definition) {
      flushBlock();
      const owner = ensureScene();
      note = { label: definition[1], paragraphs: [] };
      (owner.notes ??= []).push(note);
      if (definition[2].trim()) block.push(definition[2].trimStart()); // (trailing spaces may be a hard break)
      continue;
    }
    if (note) {
      if (block.length) {
        block.push(line.replace(NOTE_INDENT, "")); // the next line of the same paragraph of the note
        continue;
      }
      if (IS_INDENTED.test(line)) {
        block.push(line.replace(NOTE_INDENT, "")); // a new paragraph of the note
        continue;
      }
      note = null; // not indented: the note is over, this is the text of the scene again
    }
    if (line.startsWith(LIST_MARK)) flushBlock(); // an item of a list (B34) is a block of its own
    block.push(line);
  }
  flushBlock();
  for (const s of scenes) {
    if (s.kind === "asterism") continue;
    s.paragraphs = tidyEmpties(s.paragraphs);
    const notes = withNotesForCalls(s.paragraphs, s.notes);
    if (notes.length) s.notes = notes;
    else delete s.notes;
  }
  if (name === null && scenes.length === 1 && (scenes[0].kind === "raw" || scenes[0].kind === "epigraph")) return { name: DEFAULT_TITLE, scenes, raw: true };
  // a part has no text: when something was written under it, it is a chapter after all
  if (part && scenes.length === 0) return { name: stripPartPrefix(titleLine), scenes, part: true };
  if (sceneless && scenes.some((s) => s.kind !== "body")) {
    // something was written under it that a text without scenes cannot hold (a scene, an asterism…): it is a chapter with scenes after all
    for (const s of scenes) {
      if (s.kind === "body") {
        delete s.kind;
        s.title = DEFAULT_TITLE;
      }
    }
    sceneless = false;
  }
  return { name: name ?? DEFAULT_TITLE, scenes, ...(unnumbered ? { unnumbered } : {}), ...(sceneless ? { sceneless } : {}) };
}

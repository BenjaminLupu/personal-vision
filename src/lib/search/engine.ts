// Searching and replacing in the text of the novel (GUIDE.md, A4). Everything
// here is pure: it takes text and options and returns ranges, so the panel, the
// editors that highlight, and the replacement all read the same matches. The
// query is always taken literally: there are no regular expressions.
import { plainText } from "$lib/project/inline";
import { callLabels } from "$lib/project/notes";
import { isListItem, listItemText } from "$lib/project/paragraphs";

export type SearchOptions = {
  caseSensitive: boolean;
  wholeWord: boolean;
  ignoreAccents: boolean;
};

/** A range in the text of one block (a paragraph): `[start, end)`. */
export type Range = [number, number];

export type Matcher = (text: string) => Range[];

const HEADING_BLOCK = /^#{3,6}[ \t]+(.*)$/;

/** What the reader sees of a block of a scene: its text without the Markdown marks, hard
 * breaks as "\n". It is also what a ProseMirror textblock holds, so ranges mean the same in both. */
export function blockText(markdown: string, options: { notes?: boolean } = {}): string {
  return plainText(blockBody(markdown), options);
}

/** The Markdown of a block without what is not text: the bullet of a list item, the `###` of a free heading. */
export function blockBody(markdown: string): string {
  if (isListItem(markdown)) return listItemText(markdown); // the bullet is not searched
  const heading = HEADING_BLOCK.exec(markdown);
  return heading ? heading[1] : markdown;
}

/** The ligatures, as the two letters that a search sees in them: "coeur" finds "cœur", and "cœur" finds "coeur". */
const LIGATURES: Record<string, string> = { œ: "oe", Œ: "Oe", æ: "ae", Æ: "Ae" };
const LIGATURE = /[œŒæÆ]/;
const expandLigatures = (s: string) => s.replace(/[œŒæÆ]/g, (c) => LIGATURES[c]);

/** Text with its ligatures as two letters (and, when asked, without accents), and for each character of the result the index it had in the original. */
function fold(text: string, accents: boolean): { folded: string; origin: number[] } {
  let folded = "";
  const origin: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let base = LIGATURES[text[i]] ?? text[i];
    if (accents) base = base.normalize("NFD").replace(/\p{M}/gu, "");
    for (let k = 0; k < base.length; k++) origin.push(i);
    folded += base;
  }
  return { folded, origin };
}

const stripAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "");
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const WORD = "[\\p{L}\\p{N}_]";
/** The spaces of a text: the plain one, the no-break one (U+00A0) and the narrow no-break one (U+202F) that French typography puts before « ? » and « : ». */
const SPACES = " " + String.fromCharCode(0xa0, 0x202f);
const SPACE_IN_QUERY = new RegExp(`[${SPACES}]`, "g");

/** Builds the function that finds every occurrence in a text. An empty query is no search. */
export function makeMatcher(query: string, options: SearchOptions): Matcher | null {
  if (query === "") return null;
  // an apostrophe typed on the keyboard (') finds the typographic one of the text (’), and the other way round
  // (and a space typed on the keyboard finds the no-break spaces of the text, and the other way round)
  let source = escapeRegex(expandLigatures(query)).replace(/['’]/g, "['’]").replace(SPACE_IN_QUERY, `[${SPACES}]`);
  if (options.ignoreAccents) source = stripAccents(source);
  if (options.wholeWord) source = `(?<!${WORD})(?:${source})(?!${WORD})`;
  const re = new RegExp(source, "gu" + (options.caseSensitive ? "" : "i"));

  return (text) => {
    const { folded, origin } = options.ignoreAccents || LIGATURE.test(text) ? fold(text, options.ignoreAccents) : { folded: text, origin: null };
    const found: Range[] = [];
    re.lastIndex = 0;
    for (let m = re.exec(folded); m; m = re.exec(folded)) {
      if (m[0] === "") {
        re.lastIndex++; // cannot happen with a literal query; kept so that nothing can loop
        continue;
      }
      let start = m.index;
      let end = m.index + m[0].length;
      if (origin) {
        start = origin[start];
        end = origin[end - 1] + 1;
        while (end < text.length && /\p{M}/u.test(text[end])) end++; // the accents that follow the last letter
      }
      found.push([start, end]);
    }
    return found;
  };
}

export type Replacement = { start: number; end: number; text: string };
export type Replacer = (text: string) => Replacement[];

/** Builds the function that finds every occurrence in a text and what replaces each one:
 * the text as typed, nothing in it has a special meaning. */
export function makeReplacer(query: string, options: SearchOptions, replacement: string): Replacer | null {
  const matcher = makeMatcher(query, options);
  if (!matcher) return null;
  return (text) => matcher(text).map(([start, end]) => ({ start, end, text: replacement }));
}

export type Hit = {
  chapterId: string;
  sceneId: string;
  /** Position among the occurrences of its text (the scene's, or the note's), in reading order. */
  ordinal: number;
  /** The block of the text (index in the `paragraphs` of the scene, or of the note) and the range inside its text. */
  block: number;
  start: number;
  end: number;
  /** Footnotes (B11): the label of the note when the occurrence is in a note, not in the text of the scene. */
  note?: string;
  /** Reading order inside the scene: 0 is the text of the scene, then 1, 2… its notes. */
  part: number;
};

type ChapterLike = {
  id: string;
  unloaded: boolean;
  scenes: { id: string; paragraphs: string[]; notes?: { label: string; paragraphs: string[] }[] }[];
};

/** Every occurrence in the loaded chapters, in reading order: the text of each scene, then its notes. A chapter
 * that is only online has no text here, so it has no occurrence. */
export function searchChapters(chapters: ChapterLike[], matcher: Matcher | null): Hit[] {
  if (!matcher) return [];
  const hits: Hit[] = [];
  for (const chapter of chapters) {
    if (chapter.unloaded) continue;
    for (const scene of chapter.scenes) {
      let ordinal = 0;
      scene.paragraphs.forEach((paragraph, block) => {
        for (const [start, end] of matcher(blockText(paragraph))) {
          hits.push({ chapterId: chapter.id, sceneId: scene.id, ordinal: ordinal++, block, start, end, part: 0 });
        }
      });
      // the notes that have a call: the others are not in the novel
      const called = new Set(callLabels(scene.paragraphs));
      (scene.notes ?? []).forEach((note, at) => {
        if (!called.has(note.label)) return;
        let inNote = 0;
        note.paragraphs.forEach((paragraph, block) => {
          for (const [start, end] of matcher(blockText(paragraph, { notes: false }))) {
            hits.push({ chapterId: chapter.id, sceneId: scene.id, ordinal: inNote++, block, start, end, note: note.label, part: 1 + at });
          }
        });
      });
    }
  }
  return hits;
}

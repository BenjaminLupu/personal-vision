// Searching the text of the novel (GUIDE.md, A4). Everything here is pure: it
// takes text and options and returns ranges, so the panel, the editors that
// highlight, and the replacement all read the same matches.
import { plainText } from "$lib/project/inline";

export type SearchOptions = {
  caseSensitive: boolean;
  wholeWord: boolean;
  regex: boolean;
  ignoreAccents: boolean;
};

/** A range in the text of one block (a paragraph): `[start, end)`. */
export type Range = [number, number];

export type Matcher = (text: string) => Range[];

const HEADING_BLOCK = /^#{3,6}[ \t]+(.*)$/;

/** What the reader sees of a block of a scene: its text without the Markdown marks, hard
 * breaks as "\n". It is also what a ProseMirror textblock holds, so ranges mean the same in both. */
export function blockText(markdown: string): string {
  const heading = HEADING_BLOCK.exec(markdown);
  return plainText(heading ? heading[1] : markdown);
}

/** Text without accents, and for each character of the result the index it had in the original. */
function fold(text: string): { folded: string; origin: number[] } {
  let folded = "";
  const origin: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const base = text[i].normalize("NFD").replace(/\p{M}/gu, "");
    for (let k = 0; k < base.length; k++) origin.push(i);
    folded += base;
  }
  return { folded, origin };
}

const stripAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "");
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const WORD = "[\\p{L}\\p{N}_]";

/** Builds the function that finds every occurrence in a text, or says why it cannot. */
export function makeMatcher(query: string, options: SearchOptions): { matcher: Matcher | null; error?: string } {
  if (query === "") return { matcher: null };
  let source = options.regex ? query : escapeRegex(query);
  if (options.ignoreAccents) source = stripAccents(source);
  if (options.wholeWord) source = `(?<!${WORD})(?:${source})(?!${WORD})`;
  let re: RegExp;
  try {
    re = new RegExp(source, "gu" + (options.caseSensitive ? "" : "i"));
  } catch {
    return { matcher: null, error: "Expression régulière invalide." };
  }

  const matcher: Matcher = (text) => {
    const { folded, origin } = options.ignoreAccents ? fold(text) : { folded: text, origin: null };
    const found: Range[] = [];
    re.lastIndex = 0;
    for (let m = re.exec(folded); m; m = re.exec(folded)) {
      if (m[0] === "") {
        re.lastIndex++; // an empty match is no occurrence, and must not loop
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
  return { matcher };
}

export type Hit = {
  chapterId: string;
  sceneId: string;
  /** Position among the occurrences of its scene, in reading order. */
  ordinal: number;
  /** The block of the scene (index in its `paragraphs`) and the range inside its text. */
  block: number;
  start: number;
  end: number;
};

type ChapterLike = { id: string; unloaded: boolean; scenes: { id: string; paragraphs: string[] }[] };

/** Every occurrence in the loaded chapters, in reading order. A chapter that is only online
 * has no text here, so it has no occurrence. */
export function searchChapters(chapters: ChapterLike[], matcher: Matcher | null): Hit[] {
  if (!matcher) return [];
  const hits: Hit[] = [];
  for (const chapter of chapters) {
    if (chapter.unloaded) continue;
    for (const scene of chapter.scenes) {
      let ordinal = 0;
      scene.paragraphs.forEach((paragraph, block) => {
        for (const [start, end] of matcher(blockText(paragraph))) {
          hits.push({ chapterId: chapter.id, sceneId: scene.id, ordinal: ordinal++, block, start, end });
        }
      });
    }
  }
  return hits;
}

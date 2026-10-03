// Searching and replacing in the text of the novel (GUIDE.md, A4). Everything
// here is pure: it takes text and options and returns ranges, so the panel, the
// editors that highlight, and the replacement all read the same matches.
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

/** One occurrence, with the text of the groups of a regular expression (as in the original text). */
type Found = { start: number; end: number; groups: (string | undefined)[]; named: Record<string, string | undefined> };
type Scanner = (text: string) => Found[];

function makeScanner(query: string, options: SearchOptions): { scan: Scanner | null; error?: string } {
  if (query === "") return { scan: null };
  let source = options.regex ? query : escapeRegex(query);
  if (options.ignoreAccents) source = stripAccents(source);
  if (options.wholeWord) source = `(?<!${WORD})(?:${source})(?!${WORD})`;
  let re: RegExp;
  try {
    re = new RegExp(source, "gud" + (options.caseSensitive ? "" : "i"));
  } catch {
    return { scan: null, error: "Expression régulière invalide." };
  }

  const scan: Scanner = (text) => {
    const { folded, origin } = options.ignoreAccents ? fold(text) : { folded: text, origin: null };
    // a range of the searched text, as a range and the text of the original
    const back = (from: number, to: number): [number, number] => {
      if (!origin) return [from, to];
      let end = origin[to - 1] + 1;
      while (end < text.length && /\p{M}/u.test(text[end])) end++; // the accents that follow the last letter
      return [origin[from], end];
    };
    const slice = (span: [number, number] | undefined) => {
      if (!span) return undefined;
      if (span[1] <= span[0]) return "";
      const [a, b] = back(span[0], span[1]);
      return text.slice(a, b);
    };
    const found: Found[] = [];
    re.lastIndex = 0;
    for (let m = re.exec(folded); m; m = re.exec(folded)) {
      if (m[0] === "") {
        re.lastIndex++; // an empty match is no occurrence, and must not loop
        continue;
      }
      const [start, end] = back(m.index, m.index + m[0].length);
      const indices = (m as RegExpExecArray & { indices: ([number, number] | undefined)[] & { groups?: Record<string, [number, number] | undefined> } }).indices;
      const named: Record<string, string | undefined> = {};
      for (const [name, span] of Object.entries(indices.groups ?? {})) named[name] = slice(span);
      found.push({ start, end, groups: indices.slice(1).map(slice), named });
    }
    return found;
  };
  return { scan };
}

/** Builds the function that finds every occurrence in a text, or says why it cannot. */
export function makeMatcher(query: string, options: SearchOptions): { matcher: Matcher | null; error?: string } {
  const { scan, error } = makeScanner(query, options);
  if (!scan) return { matcher: null, error };
  return { matcher: (text) => scan(text).map((f): Range => [f.start, f.end]) };
}

/** What replaces one occurrence: the template, in which a regular expression may use
 * `$&`, `$1`…, `$<name>` and `$$`, as in JavaScript. Without a regular expression it is taken literally. */
function expand(template: string, text: string, found: Found, regex: boolean): string {
  if (!regex) return template;
  return template.replace(/\$(\$|&|\d{1,2}|<[^>]*>)/g, (all, token: string) => {
    if (token === "$") return "$";
    if (token === "&") return text.slice(found.start, found.end);
    if (token.startsWith("<")) {
      const name = token.slice(1, -1);
      return name in found.named ? (found.named[name] ?? "") : all;
    }
    const n = Number(token);
    return n >= 1 && n <= found.groups.length ? (found.groups[n - 1] ?? "") : all;
  });
}

export type Replacement = { start: number; end: number; text: string };
export type Replacer = (text: string) => Replacement[];

/** Builds the function that finds every occurrence in a text and what replaces each one. */
export function makeReplacer(query: string, options: SearchOptions, template: string): { replacer: Replacer | null; error?: string } {
  const { scan, error } = makeScanner(query, options);
  if (!scan) return { replacer: null, error };
  return { replacer: (text) => scan(text).map((f) => ({ start: f.start, end: f.end, text: expand(template, text, f, options.regex) })) };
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

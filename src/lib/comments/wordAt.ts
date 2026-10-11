// The word that a comment is attached to when nothing is selected, as Word does it: a comment is always attached to a selection. The
// cursor in a word takes the word; at the end of a word, that word (the one before); at the start of a word, that word (the one after).
// Where it touches no word (between two spaces, after a lone punctuation mark), the nearest word of the paragraph is taken, the one
// before first; null only when the paragraph has no word at all.
export type Span = { start: number; end: number };

const LETTER = /[\p{L}\p{N}]/u;
const JOINERS = new Set(["’", "'", "-", "‑"]);

/** Is the character at `i` part of a word: a letter or a digit, or an apostrophe or hyphen between two of them (« l’article », « peut-être »). */
function inWord(text: string, i: number): boolean {
  if (i < 0 || i >= text.length) return false;
  if (LETTER.test(text[i])) return true;
  return JOINERS.has(text[i]) && i > 0 && i + 1 < text.length && LETTER.test(text[i - 1]) && LETTER.test(text[i + 1]);
}

function around(text: string, i: number): Span {
  let start = i;
  let end = i + 1;
  while (inWord(text, start - 1)) start--;
  while (inWord(text, end)) end++;
  return { start, end };
}

/** The word to comment for a cursor at `offset` of `text`; null when the text has no word. */
export function wordAt(text: string, offset: number): Span | null {
  if (inWord(text, offset - 1)) return around(text, offset - 1); // in a word, or at its end
  if (inWord(text, offset)) return around(text, offset); // at the start of a word
  for (let i = offset - 2; i >= 0; i--) if (inWord(text, i)) return around(text, i);
  for (let i = offset + 1; i < text.length; i++) if (inWord(text, i)) return around(text, i);
  return null;
}

/** The last word of a text, or null when it has none. */
export function lastWord(text: string): Span | null {
  for (let i = text.length - 1; i >= 0; i--) if (inWord(text, i)) return around(text, i);
  return null;
}

/** The first word of a text, or null when it has none. */
export function firstWord(text: string): Span | null {
  for (let i = 0; i < text.length; i++) if (inWord(text, i)) return around(text, i);
  return null;
}

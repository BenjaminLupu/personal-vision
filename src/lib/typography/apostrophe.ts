// The typographic apostrophe (’): typed as the apostrophe of the keyboard (') after a letter or a digit, and the tool that rewrites those of a text.
import type { Edit } from "./french";

export const APOSTROPHE = "\u2019";
const STRAIGHT = "'";
const LETTER = /[\p{L}\p{M}\p{N}]/u;
// what closes a word or a sentence: an apostrophe after it is a closing one
const CLOSING = /[.,;:!?\u2026)\]}\u00bb\u201d\u2019\ufffc]/u;

const lastChar = (text: string) => [...text.slice(-2)].pop() ?? "";

/** An apostrophe typed here (after a letter or a digit: "l'", "aujourd'hui", "n°3's") is the typographic one. At the start of a line or after a space it
 * may be an opening quote: it is left as typed. */
export function typedApostrophe(before: string): boolean {
  const c = lastChar(before);
  return c !== "" && LETTER.test(c);
}

/** The apostrophes of the keyboard of a text, rewritten: ’ after a letter, a digit or a closing sign (an apostrophe, or a closing single quote), ‘ before a
 * letter when it follows a space, an opening sign or the start (an opening single quote), ’ in any other place. Ascending, one character each. */
export function apostropheEdits(text: string): Edit[] {
  const edits: Edit[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== STRAIGHT) continue;
    const prev = lastChar(text.slice(0, i));
    const next = text[i + 1] ?? "";
    const closing = prev !== "" && (LETTER.test(prev) || CLOSING.test(prev));
    const opening = !closing && next !== "" && /[\p{L}\p{M}]/u.test(next);
    edits.push({ from: i, to: i + 1, text: opening ? "\u2018" : APOSTROPHE });
  }
  return edits;
}

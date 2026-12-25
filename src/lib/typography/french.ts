// French typography: the no-break spaces, put by the rules of the trade. Two characters are at work:
//   - the narrow no-break space (U+202F, "fine") goes before ; ! ? and % ‰, and between the groups of digits of a number (1 000 000);
//   - the no-break space (U+00A0) goes before a colon, inside the guillemets, after the dash of a line of dialogue, before € $ £, after
//     M. Mme Dr…, after p. n° art. … and before an ellipsis that follows a space.
// Pure functions of a text, so that the editors (typing), the tool of the Formatting tab and the replacement in the whole novel use the same
// rules. Offsets are in the plain text of a paragraph, a call of a note counting for nothing there (as in the search): see `search/engine.ts`.

/** The no-break space. */
export const NBSP = "\u00a0";
/** The narrow no-break space (the "fine"). */
export const THIN = "\u202f";

/** Part of a text, `[from, to)`, to be replaced by `text`. A space that is put in is written as the replacement of its neighbour by itself
 * with the space beside it, so an edit is never empty. */
export type Edit = { from: number; to: number; text: string };

const SPACES = " " + NBSP + THIN;
const isSpace = (c: string | undefined): boolean => !!c && SPACES.includes(c);

/** What stands for the call of a note in the text before the cursor (see `accents.ts`). */
const CALL = "￼";
/** What can end the word that ; ! ? stand after (a letter, a digit, a closing sign, a call of a note). */
const ENDS_WORD = /[\p{L}\p{N})\]»”￼]/u;
/** What can end the word that a colon stands after (a number before a colon is a time: 12:30). */
const ENDS_WORD_COLON = /[\p{L})\]»”￼]/u;
/** An address, an e-mail, a path, an entity (&nbsp;): the signs in it are not those of a sentence. */
const looksLikeAddress = (token: string) => /[/@\\=#&]|^www\./i.test(token);

/** The word (or whatever has no space in it) that ends at `end`. */
function tokenBefore(text: string, end: number): string {
  let start = end;
  while (start > 0 && !isSpace(text[start - 1]) && text[start - 1] !== "\n") start--;
  return text.slice(start, end);
}

/** The signs that call for a space before them: the one they want. */
const wanted = (sign: string) => (sign === ":" ? NBSP : THIN);

/**
 * `typed` (one of ; ! ? :) is typed after `before` (the text of the line up to the cursor): the space that it wants, as an edit that gives
 * the sign too. A space typed before it is replaced; with none typed, one is put in for ; ! ? (a colon only takes the one that was typed,
 * so that 12:30 and http:// are left alone). Null when there is nothing to do: a no-break space is already there (the author's choice
 * is not undone), the sign starts the line, or what is before it is an address.
 */
export function typedSpacing(before: string, typed: string): Edit | null {
  if (typed.length !== 1 || !";!?:".includes(typed)) return null;
  const n = before.length;
  const last = before[n - 1];
  if (last === " ") {
    const prev = before[n - 2];
    if (prev === undefined || isSpace(prev) || prev === "\n") return null;
    return { from: n - 1, to: n, text: wanted(typed) + typed };
  }
  if (last === undefined || last === "\n" || isSpace(last)) return null;
  if (typed === ":" || !ENDS_WORD.test(last) || looksLikeAddress(tokenBefore(before, n))) return null;
  return { from: n, to: n, text: THIN + typed };
}

/** The edits that put the no-break spaces in a paragraph, where the rules of French typography want them (and take the wrong ones out):
 * in ascending order, none of them overlapping. Nothing to do on a text that is right (running them again gives none). */
export function spacingEdits(text: string): Edit[] {
  const out: Edit[] = [];
  const set = (from: number, to: number, spaces: string) => {
    if (text.slice(from, to) !== spaces) out.push({ from, to, text: spaces });
  };
  /** A space put in before the character at `i`. */
  const before = (i: number, spaces: string) => out.push({ from: i, to: i + 1, text: spaces + text[i] });
  /** A space put in after the character at `i`. */
  const after = (i: number, spaces: string) => out.push({ from: i, to: i + 1, text: text[i] + spaces });
  const runBefore = (i: number) => {
    let k = i;
    while (k > 0 && isSpace(text[k - 1])) k--;
    return k;
  };
  const runAfter = (i: number) => {
    let e = i;
    while (e < text.length && isSpace(text[e])) e++;
    return e;
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (";!?:".includes(c)) {
      // the sign has its space: the one of the author is made the right one; with none, one is put in where a sentence ends with the sign
      const k = runBefore(i);
      const prev = text[k - 1];
      if (prev === undefined || prev === "\n") continue;
      if (k < i) {
        if (!"—–".includes(prev)) set(k, i, wanted(c));
        continue;
      }
      if (looksLikeAddress(tokenBefore(text, k))) continue; // (a sign that touches an address is part of it)
      const next = text[i + 1];
      const closes = c === ":" ? next === undefined || isSpace(next) || next === "\n" : next === undefined || /[\s\u00a0\u202f?!;:.…,)\]»”"]/u.test(next);
      if ((c === ":" ? ENDS_WORD_COLON : ENDS_WORD).test(prev) && closes) before(i, wanted(c));
    } else if (c === "«") {
      const e = runAfter(i + 1);
      if (text[e] === undefined || text[e] === "\n") continue; // (the quotation goes on in the next paragraph)
      if (e > i + 1) set(i + 1, e, NBSP);
      else after(i, NBSP);
    } else if (c === "»") {
      const k = runBefore(i);
      if (text[k - 1] === undefined || text[k - 1] === "\n") continue;
      if (k < i) set(k, i, NBSP);
      else before(i, NBSP);
    } else if (c === "…") {
      // an ellipsis that follows a space does not start a line; one that starts the paragraph keeps its word with it
      const k = runBefore(i);
      if (k > 0 && k < i && text[k - 1] !== "\n") set(k, i, NBSP);
      else if (i === 0) {
        const e = runAfter(1);
        if (e > 1 && text[e] !== undefined && text[e] !== "\n") set(1, e, NBSP);
      }
    }
  }

  // the dash of a line of dialogue
  if (text[0] === "—") {
    const e = runAfter(1);
    if (text[e] !== undefined && text[e] !== "\n") {
      if (e > 1) set(1, e, NBSP);
      else after(0, NBSP);
    }
  }

  // the groups of digits of a number: 1 000 000 (not a decimal one, not a longer string of digits)
  for (const m of text.matchAll(/(?<![\p{L}\p{N}.,])\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)/gu)) {
    for (let j = 0; j < m[0].length; j++) if (isSpace(m[0][j])) set(m.index + j, m.index + j + 1, THIN);
  }

  // the sign of a percentage or of a currency after a number
  for (const m of text.matchAll(/(\d)([ \u00a0\u202f]*)([%‰€$£])/gu)) {
    const sign = m[3];
    const spaces = sign === "%" || sign === "‰" ? THIN : NBSP;
    const at = m.index + 1;
    if (m[2]) set(at, at + m[2].length, spaces);
    else if (!/[\p{L}\p{N}]/u.test(text[at + 1] ?? "")) before(at, spaces);
  }

  // after a title and before the number of a reference
  const abbreviation = /(?<![\p{L}\p{N}])(?:M\.|MM\.|Mme|Mmes|Mlle|Mlles|Dr|Pr|Mgr|St|Ste)([ \u00a0\u202f]+)(?=\p{L})/gu;
  const reference = /(?<![\p{L}\p{N}])(?:pp?\.|n°s?|art\.|chap\.|vol\.|fig\.)([ \u00a0\u202f]+)(?=\d|[IVXLCDM]+(?![\p{L}]))/gu;
  for (const re of [abbreviation, reference]) {
    for (const m of text.matchAll(re)) {
      const at = m.index + m[0].length - m[1].length;
      set(at, at + m[1].length, NBSP);
    }
  }

  // in order, and each place only once
  out.sort((a, b) => a.from - b.from || a.to - b.to);
  const kept: Edit[] = [];
  let end = 0;
  for (const edit of out) {
    if (edit.from < end) continue;
    kept.push(edit);
    end = edit.to;
  }
  return kept;
}

/** The text with all the edits made (for tests, and for what is not an editor). */
export function withSpacing(text: string): string {
  let out = text;
  for (const e of spacingEdits(text).reverse()) out = out.slice(0, e.from) + e.text + out.slice(e.to);
  return out;
}

/** A call of a note, as the text before the cursor of an editor holds it. */
export { CALL };

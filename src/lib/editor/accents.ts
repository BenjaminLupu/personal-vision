// Capitals with accents, ligatures, dashes and guillemets, for a keyboard that hardly gives them (BACKLOG.md, B56). A lowercase accented
// letter followed by "*" becomes its capital ("é*" gives "É"); "oe*" and "ae*" give the ligatures; "-*" gives an en dash and "--*" an
// em dash; "\"*" gives an opening guillemet and "*\"" a closing one, each with its no-break space; and the words that are written with
// the ligature œ get it when they are finished ("coeur " gives "cœur "); and three dots typed become the ellipsis character. The rules are pure functions of the text before the cursor,
// so the editors of the text and the fields of the titles use the same ones.
import { Plugin, type EditorState, type Transaction } from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import { schema } from "./schema";
import { typedSpacing } from "$lib/typography/french";
import { APOSTROPHE, typedApostrophe } from "$lib/typography/apostrophe";

/** Part of the text of a line, `[from, to)`, to be replaced by `text`. */
export type Edit = { from: number; to: number; text: string };

const CAPITALS: Record<string, string> = {
  à: "À", â: "Â", ä: "Ä", é: "É", è: "È", ê: "Ê", ë: "Ë", î: "Î", ï: "Ï", ô: "Ô", ö: "Ö", ù: "Ù", û: "Û", ü: "Ü", ÿ: "Ÿ", ç: "Ç", œ: "Œ", æ: "Æ"
};

/** The no-break space that French typography puts inside the guillemets. */
const NBSP = "\u00a0";
const SPACE = /[ \u00a0\u202f]/;

/** What "*" does after this text (the text of the line up to the cursor): the letter before it, if it has a capital, "oe" and "ae", the
 * dashes and the opening guillemet. */
export function starEdit(before: string): Edit | null {
  const n = before.length;
  const last = before.slice(-1);
  // (the em dash of a line of dialogue, at the start of the paragraph, takes its no-break space)
  if (before === "--") return { from: 0, to: 2, text: "—" + NBSP };
  if (before.endsWith("--")) return { from: n - 2, to: n, text: "—" };
  if (last === "-") return { from: n - 1, to: n, text: "–" };
  if (last === '"') return { from: n - 1, to: n, text: "«" + NBSP };
  if (CAPITALS[last]) return { from: n - 1, to: n, text: CAPITALS[last] };
  const two = before.slice(-2);
  // (a letter written as a base letter and a combining accent)
  const composed = two.normalize("NFC");
  if (composed.length === 1 && CAPITALS[composed]) return { from: n - 2, to: n, text: CAPITALS[composed] };
  if (/^[oO][eE]$/.test(two)) return { from: n - 2, to: n, text: two[0] === "O" ? "Œ" : "œ" };
  if (/^[aA][eE]$/.test(two)) return { from: n - 2, to: n, text: two[0] === "A" ? "Æ" : "æ" };
  return null;
}

/** A space typed right after the no-break space that the rules gave to an opening guillemet or to the dash of a line of dialogue is not
 * written: it would be a second one (the habit of typing a space after them). */
export const absorbsSpace = (before: string, typed: string) => typed === " " && (before === "—" + NBSP || before.endsWith("«" + NBSP));

/** What a typed `"` does after this text: after a "*", the pair is a closing guillemet, with a no-break space before it (a space that was
 * typed before the star is the one that is used). */
export function closingQuoteEdit(before: string): Edit | null {
  const n = before.length;
  if (before.slice(-1) !== "*") return null;
  return { from: n >= 2 && SPACE.test(before[n - 2]) ? n - 2 : n - 1, to: n, text: NBSP + "»" };
}

/** What the character that was just typed (`*` or `"`) does after this text. */
export const typedEdit = (before: string, typed: string): Edit | null => (typed === "*" ? starEdit(before) : typed === '"' ? closingQuoteEdit(before) : null);

/** The words that take the ligature œ, as typed without it (in lowercase). A short list, not a dictionary: a word that is not in it
 * (coefficient, coexister, moelle, Joe…) is left alone, and "oe*" gives the ligature to one that is missing. */
const LIGATURE_WORDS: RegExp[] = [
  /^(?:ran|contre)?coeurs?$/, // cœur, rancœur, contrecœur
  /^choeurs?$/,
  /^soeur(?:s|ette|ettes)?$/,
  /^boeufs?$/,
  /^noeuds?$/,
  /^voeux?$/,
  /^moeurs$/,
  /^oeil/, // œil, œillet, œillade, œillère
  /^oeufs?$/,
  /^(?:man|d[eé]s)?oeuvr/, // œuvre, œuvrer, manœuvre, désœuvré
  /^oes(?:ophag|tr)/, // œsophage, œstrogène
  /^oed(?:[eè]m|ip)/, // œdème, Œdipe
  /^oecum[eé]n/,
  /^oeno/, // œnologie
  /^foet(?:us|al)/,
  /^coel[ai]/ // cœlacanthe, cœliaque
];

const WORD_CHAR = /[\p{L}\p{M}]/u;
/** A character that ends a word when it is typed: neither a letter nor a digit. */
export const isDelimiter = (typed: string) => typed.length === 1 && !/[\p{L}\p{M}\p{N}_]/u.test(typed);

/** Three dots, and no more than three: "...." is left alone (the first three are not taken for an ellipsis, the fourth one is a dot). */
const THREE_DOTS = /(?<!\.)\.{3}(?!\.)/g;

/** The text with its three dots written as the ellipsis character (for the text that comes from outside, a Word document). */
export const ellipsize = (text: string) => text.replace(THREE_DOTS, "…");

/** What the third dot does: the text of the line up to the cursor, with that dot in it, ends with three dots that nothing joins. */
export function ellipsisEdit(before: string): Edit | null {
  const n = before.length;
  return /(?<!\.)\.{3}$/.test(before) ? { from: n - 3, to: n, text: "…" } : null;
}

/** The ligature that the word right before the cursor takes, if it is one of the words of the list. */
export function ligatureEdit(before: string): Edit | null {
  let start = before.length;
  while (start > 0 && WORD_CHAR.test(before[start - 1])) start--;
  const word = before.slice(start);
  if (word.length < 3) return null;
  const lower = word.toLowerCase();
  if (lower.length !== word.length || !LIGATURE_WORDS.some((re) => re.test(lower))) return null;
  const at = lower.indexOf("oe");
  if (at < 0) return null;
  return { from: start + at, to: start + at + 2, text: word[at] === "O" ? "Œ" : "œ" };
}

/** The text of the line up to a position, a leaf (a call of a note, a line break) counting for one character. */
function lineBefore(state: EditorState, pos: number) {
  const $pos = state.doc.resolve(pos);
  if (!$pos.parent.isTextblock) return null;
  return { text: $pos.parent.textBetween(0, $pos.parentOffset, undefined, "￼"), base: $pos.start(), $pos };
}

/** "*" (or `"`) typed at `pos`: what is before it is rewritten (a capital, a ligature, a dash, a guillemet). The character does not go in.
 * It is a group of its own in the history, so that undoing gives back what was there. */
export function starTransaction(state: EditorState, pos: number, typed = "*"): Transaction | null {
  const line = lineBefore(state, pos);
  const edit = line && typedEdit(line.text, typed);
  if (!line || !edit) return null;
  const marks = state.storedMarks ?? line.$pos.marks();
  const tr = state.tr.replaceWith(line.base + edit.from, pos, schema.text(edit.text, marks));
  return closeHistory(tr);
}

/** The word that ends at `pos` is rewritten with its ligature, if it takes one (a group of its own in the history). */
export function wordTransaction(state: EditorState, pos: number): Transaction | null {
  const line = lineBefore(state, pos);
  const edit = line && ligatureEdit(line.text);
  if (!line || !edit) return null;
  const at = line.base + edit.from;
  const tr = state.tr.replaceWith(at, at + 2, schema.text(edit.text, state.doc.resolve(at + 1).marks()));
  return closeHistory(tr);
}

/** The three dots that end at `pos` are rewritten as the ellipsis character (a group of its own in the history: undoing gives the dots back). */
export function dotsTransaction(state: EditorState, pos: number): Transaction | null {
  const line = lineBefore(state, pos);
  const edit = line && ellipsisEdit(line.text);
  if (!line || !edit) return null;
  const tr = state.tr.replaceWith(line.base + edit.from, pos, schema.text(edit.text, state.doc.resolve(pos).marks()));
  return closeHistory(tr);
}

/** The typing rules, for the editors of the text and of the notes. `spacing` says whether the no-break spaces of French typography are put as
 * ; ! ? : are typed (the option of the project). */
export function accentsPlugin(spacing: () => boolean = () => false): Plugin {
  return new Plugin({
    props: {
      handleTextInput(view, from, to, text) {
        if (from !== to) return false;
        if (text === "*" || text === '"') {
          const tr = starTransaction(view.state, from, text);
          if (!tr) return false;
          view.dispatch(tr.scrollIntoView());
          return true;
        }
        if (text === " ") {
          const line = lineBefore(view.state, from);
          if (line && absorbsSpace(line.text, text)) return true;
        }
        if (text === ".") {
          const line = lineBefore(view.state, from);
          if (line && ellipsisEdit(line.text + ".")) {
            view.dispatch(view.state.tr.insertText(text, from, to)); // the third dot goes in…
            const dots = dotsTransaction(view.state, from + 1); // …then the three dots become one character
            if (dots) view.dispatch(dots);
            return true;
          }
        }
        if (";!?:".includes(text) && text.length === 1 && spacing()) {
          // the space of the sign is put in, as one step of the history of its own; the word before it is finished too (a ligature)
          const line = lineBefore(view.state, from);
          const edit = line && typedSpacing(line.text, text);
          if (line && edit) {
            const marks = view.state.storedMarks ?? line.$pos.marks();
            view.dispatch(closeHistory(view.state.tr.replaceWith(line.base + edit.from, from, schema.text(edit.text, marks))).scrollIntoView());
            const fix = wordTransaction(view.state, line.base + edit.from);
            if (fix) view.dispatch(fix);
            return true;
          }
        }
        if (text === "'") {
          // an apostrophe after a letter or a digit goes in as typed, then becomes the typographic one (two steps, so that undoing gives back the one typed)
          const line = lineBefore(view.state, from);
          if (line && typedApostrophe(line.text)) {
            view.dispatch(view.state.tr.insertText(text, from, to));
            const marks = view.state.doc.resolve(from).nodeAfter?.marks ?? [];
            view.dispatch(closeHistory(view.state.tr.replaceWith(from, from + 1, schema.text(APOSTROPHE, marks))));
            const fix = wordTransaction(view.state, from);
            if (fix) view.dispatch(fix);
            return true;
          }
        }
        if (!isDelimiter(text) || !wordTransaction(view.state, from)) return false;
        view.dispatch(view.state.tr.insertText(text, from, to)); // the character goes in as usual…
        const fix = wordTransaction(view.state, from); // …then the word before it is rewritten
        if (fix) view.dispatch(fix);
        return true;
      },
      // the end of a paragraph ends a word too
      handleKeyDown(view, event) {
        if (event.key !== "Enter" || event.isComposing || !view.state.selection.empty) return false;
        const fix = wordTransaction(view.state, view.state.selection.from);
        if (fix) view.dispatch(fix);
        return false; // (Enter goes on)
      }
    }
  });
}

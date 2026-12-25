// The typing rules of `accents.ts` ("é*" gives "É", "oe*" gives "œ", "-*" an en dash, guillemets, "coeur " gives "cœur ", three dots give
// the ellipsis) for a plain field of the interface: the textareas of the comments. As an action: `use:accentsField`.
import { absorbsSpace, ellipsisEdit, isDelimiter, ligatureEdit, typedEdit } from "./accents";
import { typedSpacing } from "$lib/typography/french";
import { APOSTROPHE, typedApostrophe } from "$lib/typography/apostrophe";
import { frenchSpacingOn } from "$lib/typography/enabled";

export function accentsField(field: HTMLTextAreaElement | HTMLInputElement) {
  /** Writes `text` in place of the characters `start` to `end`, as typing would, so that the browser's own undo gives them back. */
  function replaceRange(start: number, end: number, text: string) {
    field.setSelectionRange(start, end);
    if (document.execCommand?.("insertText", false, text)) return;
    // (no editing command: the field is written directly, and told that its value changed)
    field.setRangeText(text, start, end, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function onBeforeInput(e: InputEvent) {
    if (e.inputType !== "insertText" || !e.data || e.isComposing) return;
    const at = field.selectionStart;
    if (at === null || at !== field.selectionEnd) return;
    const before = field.value.slice(0, at);
    if (e.data === "*" || e.data === '"') {
      const edit = typedEdit(before, e.data);
      if (!edit) return;
      e.preventDefault();
      replaceRange(edit.from, at, edit.text);
    } else if (absorbsSpace(before, e.data)) {
      e.preventDefault(); // (no second space after the one of a guillemet or of a dash of dialogue)
    } else if (e.data === "." && ellipsisEdit(before + ".")) {
      // the third dot goes in, then the three dots become one character (two steps, so that undoing gives the dots back)
      e.preventDefault();
      replaceRange(at, at, ".");
      replaceRange(at - 2, at + 1, "…");
    } else if (";!?:".includes(e.data) && frenchSpacingOn() && typedSpacing(before, e.data)) {
      // the space of the sign (and the ligature of the word before it, if it takes one)
      const space = typedSpacing(before, e.data)!;
      const lig = ligatureEdit(before.slice(0, space.from));
      e.preventDefault();
      if (lig) replaceRange(lig.from, at, lig.text + before.slice(lig.to, space.from) + space.text);
      else replaceRange(space.from, at, space.text);
    } else if (e.data === "'" && typedApostrophe(before)) {
      // the typographic apostrophe (two steps, so that undoing gives back the one typed; the ligature of the word before it, if it takes one)
      e.preventDefault();
      const lig = ligatureEdit(before);
      if (lig) {
        replaceRange(lig.from, at, lig.text + before.slice(lig.to) + APOSTROPHE);
      } else {
        replaceRange(at, at, "'");
        replaceRange(at, at + 1, APOSTROPHE);
      }
    } else if (isDelimiter(e.data)) {
      const edit = ligatureEdit(before);
      if (!edit) return;
      e.preventDefault();
      replaceRange(edit.from, at, edit.text + before.slice(edit.to) + e.data);
    }
  }

  const listener = onBeforeInput as (e: Event) => void;
  field.addEventListener("beforeinput", listener);
  return { destroy: () => field.removeEventListener("beforeinput", listener) };
}

// The tool of the Formatting tab that puts the no-break spaces where French typography wants them (rules: french.ts): in the selection, or in
// the scene (or the note) that has the cursor, as one step of the history of that editor; or in the whole novel, after a question, as a global
// replacement that can be undone from the Search tab. The two spaces are also written at the cursor, from the buttons and the keyboard.
import { t, tn } from "$lib/i18n";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { exchange, lockedMessage } from "$lib/stores/exchange.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { replaceEverywhere } from "$lib/search/apply";
import { replaceInScene } from "$lib/search/replace";
import { NBSP, THIN, spacingEdits } from "./french";
import { apostropheEdits } from "./apostrophe";
import { apostropheTransaction, spacingTransaction } from "./transaction";
import type { EditorState, Transaction } from "prosemirror-state";

/** "Selection or scene": the selection of the editor in use, or all of its text when nothing is selected (the scene, or the note). */
function fixIn(rule: (state: EditorState, range?: { from: number; to: number }) => { tr: Transaction; count: number } | null, none: string, done: (n: number) => string) {
  if (exchange.locked) return void toast.show(lockedMessage());
  const view = activeEditor.view;
  if (!view) return void toast.show(t("Put the cursor in the text first."));
  const { from, to, empty } = view.state.selection;
  const made = rule(view.state, empty ? undefined : { from, to });
  if (!made) return void toast.show(none);
  view.dispatch(made.tr);
  activeEditor.refresh(view.state);
  toast.show(done(made.count));
}

export const fixHere = () => fixIn(spacingTransaction, t("No space to fix."), (n) => tn(n, "{n} space fixed", "{n} spaces fixed"));

/** The apostrophes of the keyboard become typographic ones, in the selection or the scene. */
export const curlHere = () => fixIn(apostropheTransaction, t("No apostrophe to fix."), (n) => tn(n, "{n} apostrophe fixed", "{n} apostrophes fixed"));

/** The same in the whole novel, after a question. */
export async function curlEverywhere() {
  await replaceEverywhere(
    (text) => apostropheEdits(text).map((e) => ({ start: e.from, end: e.to, text: e.text })),
    {
      title: t("Typographic apostrophes"),
      ok: t("Fix"),
      none: t("No apostrophe to fix."),
      plan: (total, chapters) => t("{done} in {chapters}.", { done: tn(total, "{n} apostrophe to fix", "{n} apostrophes to fix"), chapters: tn(chapters, "{n} chapter", "{n} chapters") }),
      done: (total, chapters) => t("{done} in {chapters}.", { done: tn(total, "{n} apostrophe fixed", "{n} apostrophes fixed"), chapters: tn(chapters, "{n} chapter", "{n} chapters") })
    }
  );
}

/** "Whole novel": every scene and note of the chapters that are loaded, after a question. */
export async function fixEverywhere() {
  await replaceEverywhere(
    (text) => spacingEdits(text).map((e) => ({ start: e.from, end: e.to, text: e.text })),
    {
      title: t("Non-breaking spaces"),
      ok: t("Fix"),
      none: t("No space to fix."),
      plan: (total, chapters) => t("{done} in {chapters}.", { done: tn(total, "{n} space to fix", "{n} spaces to fix"), chapters: tn(chapters, "{n} chapter", "{n} chapters") }),
      done: (total, chapters) => t("{done} in {chapters}.", { done: tn(total, "{n} space fixed", "{n} spaces fixed"), chapters: tn(chapters, "{n} chapter", "{n} chapters") })
    }
  );
}

/** Writes one of the two spaces at the cursor (a button, or the keyboard). */
export function putSpace(kind: "thin" | "plain"): boolean {
  if (exchange.locked) return false;
  const text = kind === "thin" ? THIN : NBSP;
  return activeEditor.insertText(text, text);
}


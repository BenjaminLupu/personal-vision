// The context menu of the text editors (a scene's, a note's): Couper, Copier and Coller act on the selection of the editor under the pointer,
// through the system clipboard (the keyboard shortcuts keep working as before); Commenter starts a comment on the selection (the same as
// Ctrl+Alt+M), and on a passage that is commented, Ouvrir le commentaire shows it. Elsewhere in the page (a title, the margin) only
// Rechercher is offered. While Claude works on the text nothing can be cut or pasted.
import { t } from "$lib/i18n";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { commentsPanel } from "$lib/stores/commentsPanel.svelte";
import { contextMenu, type MenuEntry } from "$lib/stores/contextMenu.svelte";
import { exchange } from "$lib/stores/exchange.svelte";
import { notesPane, type NoteRef } from "$lib/stores/notesPane.svelte";
import { NodeSelection } from "prosemirror-state";
import { schema } from "$lib/editor/schema";
import { search } from "$lib/stores/search.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { commentSelection } from "$lib/comments/compose";
import { wordAt } from "$lib/comments/wordAt";
import { dictionary } from "$lib/stores/dictionary.svelte";
import * as api from "$lib/project/api";

async function copyOut(cut: boolean) {
  const text = activeEditor.selectionText();
  if (!text) return;
  try {
    await api.clipboardWrite(text);
    if (cut) activeEditor.cut();
  } catch (e) {
    toast.show(t("Clipboard not available — {error}", { error: api.describeError(e) }));
  }
}

async function pasteIn() {
  try {
    const text = await api.clipboardRead();
    if (!text) toast.show(t("The clipboard is empty."));
    else activeEditor.paste(text);
  } catch (e) {
    toast.show(t("Clipboard not available — {error}", { error: api.describeError(e) }));
  }
}

/** The calls of notes that the menu offers to delete: the one that is selected, or the ones right before and right after the cursor
 * (a right click on a call puts the cursor next to it; the key of the menu works from where the cursor is). */
function callsAtCursor(target: EventTarget | null): { ref: NoteRef; n: number }[] {
  // a right click on a call does not move the cursor (the call is not editable text): the call under the pointer is the one
  const call = target instanceof Element ? target.closest<HTMLElement>(".fn-ref") : null;
  const owner = call && activeEditor.sceneOfElement(call);
  if (call && owner) {
    const ref = { sceneId: owner, label: call.dataset.label ?? "" };
    const n = notesPane.numberOf(ref);
    return n ? [{ ref, n }] : [];
  }
  const view = activeEditor.view;
  const sceneId = view && activeEditor.sceneIdOf(view);
  if (!view || !sceneId || !(target instanceof Node && view.dom.contains(target))) return []; // (the cursor is where the click is)
  const sel = view.state.selection;
  const nodes = sel instanceof NodeSelection ? [sel.node] : sel.empty ? [sel.$from.nodeBefore, sel.$from.nodeAfter] : [];
  const found: { ref: NoteRef; n: number }[] = [];
  for (const node of nodes) {
    if (node?.type !== schema.nodes.footnote_ref) continue;
    const ref = { sceneId, label: node.attrs.label as string };
    const n = notesPane.numberOf(ref);
    if (n && !found.some((f) => f.ref.label === ref.label)) found.push({ ref, n });
  }
  return found;
}

/** Deletes a note with its call, as the bin of the tab of the notes does: asked first when the note has some text. */
async function removeNote(ref: NoteRef, n: number) {
  const hasText = !!notesPane.noteOf(ref)?.paragraphs.some((p) => p.trim() !== "");
  if (hasText && !(await api.confirmDelete(t("Delete the note {n}?\n\nIts text will be lost.", { n }), t("Delete the note")))) return;
  if (notesPane.open?.sceneId === ref.sceneId && notesPane.open.label === ref.label) notesPane.close();
  notesPane.hideBubble();
  activeEditor.deleteNote(ref.sceneId, ref.label);
}

/** The word to look up: the selection when there is one (its first line), else the word under the pointer. */
function wordToLookUp(e: MouseEvent, selected: boolean): string {
  if (selected) {
    const line = activeEditor.selectionText().trim().split(/\r?\n/)[0] ?? "";
    return line.length <= 60 ? line : "";
  }
  const range = document.caretRangeFromPoint?.(e.clientX, e.clientY);
  const node = range?.startContainer;
  if (!range || !node || node.nodeType !== Node.TEXT_NODE) return "";
  const text = node.textContent ?? "";
  const span = wordAt(text, range.startOffset);
  return span ? text.slice(span.start, span.end) : "";
}

export function textMenu(e: MouseEvent) {
  e.preventDefault();
  const find: MenuEntry = { label: t("Find"), shortcut: "Ctrl+F", action: () => search.open() };
  const inText = e.target instanceof Element && e.target.closest(".ProseMirror");
  if (!inText) {
    contextMenu.showAt(e.clientX, e.clientY, [find]);
    return;
  }
  // the selection of the editor that was clicked (its focus has just made it the active one)
  const mine = !!activeEditor.view && activeEditor.view.dom.contains(e.target as Node);
  const selected = mine && activeEditor.hasSelection;
  const commented = commentsPanel.shownAt(e.target);
  const calls = callsAtCursor(e.target);
  const word = wordToLookUp(e, selected);
  const items: MenuEntry[] = [
    { label: t("Cut"), shortcut: "Ctrl+X", disabled: !selected || exchange.locked, action: () => void copyOut(true) },
    { label: t("Copy"), shortcut: "Ctrl+C", disabled: !selected, action: () => void copyOut(false) },
    { label: t("Paste"), shortcut: "Ctrl+V", disabled: !mine || exchange.locked, action: () => void pasteIn() },
    { sep: true },
    { label: t("Comment"), shortcut: "Ctrl+Alt+M", disabled: !mine, action: () => void commentSelection() },
    ...(commented
      ? [
          {
            label: t("Open the comment"),
            action: () => {
              commentsPanel.reveal(commented);
            }
          } satisfies MenuEntry
        ]
      : []),
    ...(calls.length
      ? [
          { sep: true } as MenuEntry,
          ...calls.map(({ ref, n }): MenuEntry => ({ label: t("Delete the note {n}", { n }), danger: true, disabled: exchange.locked, action: () => void removeNote(ref, n) }))
        ]
      : []),
    ...(word ? [{ sep: true } as MenuEntry, { label: t("Look up in the dictionary"), action: () => dictionary.open(word) } as MenuEntry] : []),
    { sep: true },
    find
  ];
  contextMenu.showAt(e.clientX, e.clientY, items);
}

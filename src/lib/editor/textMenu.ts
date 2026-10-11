// The context menu of the text editors (a scene's, a note's): Couper, Copier and Coller act on the selection of the editor under the pointer,
// through the system clipboard (the keyboard shortcuts keep working as before); Commenter starts a comment on the selection (the same as
// Ctrl+Alt+M), and on a passage that is commented, Ouvrir le commentaire shows it. Elsewhere in the page (a title, the margin) only
// Rechercher is offered. While Claude works on the text nothing can be cut or pasted.
import { t } from "$lib/i18n";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { commentsPanel } from "$lib/stores/commentsPanel.svelte";
import { contextMenu, type MenuEntry } from "$lib/stores/contextMenu.svelte";
import { exchange } from "$lib/stores/exchange.svelte";
import { rightTabs } from "$lib/stores/rightTabs.svelte";
import { search } from "$lib/stores/search.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { commentSelection } from "$lib/comments/compose";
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
  const commented = (e.target as Element).closest<HTMLElement>("[data-comment]")?.dataset.comment;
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
              commentsPanel.select(commented);
              rightTabs.openTab("comments");
            }
          } satisfies MenuEntry
        ]
      : []),
    { sep: true },
    find
  ];
  contextMenu.showAt(e.clientX, e.clientY, items);
}

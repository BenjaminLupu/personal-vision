// The menu of a right click on the marker "where I am" (in the margin of the page, in the head of the navigation, in its rows): it can be taken off.
import { contextMenu } from "$lib/stores/contextMenu.svelte";
import { bookmark } from "$lib/stores/bookmark.svelte";
import { t } from "$lib/i18n";

export function bookmarkMenu(e: MouseEvent) {
  e.preventDefault();
  e.stopPropagation();
  contextMenu.showAt(e.clientX, e.clientY, [{ label: t("Delete"), action: () => bookmark.clear() }]);
}

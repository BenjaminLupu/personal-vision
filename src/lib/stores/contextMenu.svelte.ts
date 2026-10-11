// Generic context menu: any component opens it with a position and a list of
// items; <ContextMenu/> (mounted once at the app root) renders it.
import { mainMenu } from "./mainMenu.svelte";

export type MenuEntry =
  | { sep: true }
  | { label: string; shortcut?: string; danger?: boolean; disabled?: boolean; checked?: boolean; keepOpen?: boolean; action: () => void };

class ContextMenuStore {
  x = $state(0);
  y = $state(0);
  items = $state<MenuEntry[]>([]);
  open = $state(false);

  showAt(x: number, y: number, items: MenuEntry[]) {
    mainMenu.close();
    this.x = x;
    this.y = y;
    this.items = items;
    this.open = true;
  }
  close() {
    this.open = false;
  }
}

export const contextMenu = new ContextMenuStore();

import { panels } from "./panels.svelte";
import type { IconName } from "$lib/components/Icon.svelte";

export type TabName = "project" | "format" | "search" | "changes" | "claude";

export const TAB_TITLES: Record<TabName, string> = {
  project: "Projet",
  format: "Mise en forme",
  search: "Chercher/remplacer",
  changes: "Modifications",
  claude: "Claude"
};

export const TAB_ICONS: Record<TabName, IconName> = { project: "book", format: "format", search: "search", changes: "diff", claude: "spark" };

class RightTabsStore {
  active = $state<TabName>("project");
  visible = $state<Record<TabName, boolean>>({ project: true, format: true, search: true, changes: true, claude: true });

  get activeTitle() {
    return TAB_TITLES[this.active];
  }

  show(name: TabName) {
    this.active = name;
  }

  /** Shared by the header's close cross and the ☰ menu's "Onglets" flyout. */
  close(name: TabName) {
    this.visible[name] = false;
    const rest = (Object.keys(this.visible) as TabName[]).filter((k) => this.visible[k]);
    if (!rest.length) {
      panels.set("right", false);
      return;
    }
    if (this.active === name) this.active = rest[0];
  }
  openTab(name: TabName) {
    this.visible[name] = true;
    if (!panels.rightOpen) panels.set("right", true);
    this.show(name); // bring it to front so reopening it actually shows something
  }
  toggle(name: TabName) {
    if (this.visible[name]) this.close(name);
    else this.openTab(name);
  }
}

export const rightTabs = new RightTabsStore();

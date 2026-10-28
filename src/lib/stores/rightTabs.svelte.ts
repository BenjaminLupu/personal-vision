import { panels } from "./panels.svelte";
import { t } from "$lib/i18n";
import type { IconName } from "$lib/components/Icon.svelte";

export type TabName = "project" | "format" | "search" | "dictionary" | "changes" | "comments" | "notes" | "claude";

/** The tabs, in the order of the column of icons. */
export const TAB_NAMES: TabName[] = ["project", "format", "search", "dictionary", "changes", "comments", "notes", "claude"];

/** The name of a tab, in the language of the interface. */
export function tabTitle(name: TabName): string {
  switch (name) {
    case "project":
      return t("Project");
    case "format":
      return t("Formatting");
    case "search":
      return t("Find/replace");
    case "dictionary":
      return t("Dictionary");
    case "changes":
      return t("Changes");
    case "comments":
      return t("Comments");
    case "notes":
      return t("Notes");
    case "claude":
      return t("Claude");
  }
}

export const TAB_ICONS: Record<TabName, IconName> = { project: "book", format: "format", search: "search", dictionary: "dictionary", changes: "diff", comments: "comment", notes: "note", claude: "spark" };

class RightTabsStore {
  active = $state<TabName>("project");
  visible = $state<Record<TabName, boolean>>({ project: true, format: true, search: true, dictionary: true, changes: true, comments: true, notes: true, claude: true });

  get activeTitle() {
    return tabTitle(this.active);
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

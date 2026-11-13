import { panels } from "./panels.svelte";
import { t } from "$lib/i18n";
import type { IconName } from "$lib/components/Icon.svelte";
import { LAYOUT_KEYS, readTabs, recall, remember, writeTabs } from "./layoutMemory";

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
      return t("Footnotes");
    case "claude":
      return t("Claude");
  }
}

/** What the tooltip of a tab's icon says: a short hint about what the tab is for (the name when there is no hint). */
export function tabTooltip(name: TabName): string {
  switch (name) {
    case "project":
      return t("Project settings");
    case "format":
      return t("Text formatting");
    case "dictionary":
      return t("Definitions and synonyms");
    case "changes":
      return t("Changes to review");
    case "comments":
      return t("Comments");
    case "notes":
      return t("Footnotes");
    case "claude":
      return t("Download the Claude skill");
    default:
      return tabTitle(name);
  }
}

export const TAB_ICONS: Record<TabName, IconName> = { project: "book", format: "format", search: "search", dictionary: "dictionary", changes: "diff", comments: "comment", notes: "note", claude: "claude" };

/** The tabs shown the first time (the tab of Claude starts hidden: ☰ › Tabs brings it). */
const DEFAULT_VISIBLE: Record<TabName, boolean> = { project: true, format: true, search: true, dictionary: true, changes: true, comments: true, notes: true, claude: false };

class RightTabsStore {
  // which tabs are shown and which one is in front are remembered from one launch to the next (see layoutMemory.ts)
  private start = readTabs<TabName>(recall(LAYOUT_KEYS.tabs), DEFAULT_VISIBLE, "project");
  active = $state<TabName>(this.start.active);
  visible = $state<Record<TabName, boolean>>(this.start.visible);

  private save() {
    remember(LAYOUT_KEYS.tabs, writeTabs({ active: this.active, visible: this.visible }));
  }

  get activeTitle() {
    return tabTitle(this.active);
  }

  show(name: TabName) {
    this.active = name;
    this.save();
  }

  /** Shared by the header's close cross and the ☰ menu's "Onglets" flyout. */
  close(name: TabName) {
    this.visible[name] = false;
    const rest = (Object.keys(this.visible) as TabName[]).filter((k) => this.visible[k]);
    if (!rest.length) {
      panels.set("right", false);
      this.save();
      return;
    }
    if (this.active === name) this.active = rest[0];
    this.save();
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

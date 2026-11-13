// What the application remembers of the layout between two launches: which side panels are open, which tabs of the right panel are shown
// and which one is in front. It lives in the WebView's local storage, like the widths of the panels (a per-device state, not part of a
// project). Reading is forgiving: whatever is missing or damaged falls back on the defaults, and a tab added by a later version simply
// takes its default.

export const LAYOUT_KEYS = { left: "pv-open-left", right: "pv-open-right", tabs: "pv-tabs" } as const;

/** The remembered state of the tabs of the right panel. */
export interface TabsMemory<Name extends string> {
  active: Name;
  visible: Record<Name, boolean>;
}

/** Reads a stored open/closed flag ("1" / "0"); anything else is `fallback`. */
export function readOpen(raw: string | null | undefined, fallback: boolean): boolean {
  return raw === "1" ? true : raw === "0" ? false : fallback;
}

export function writeOpen(open: boolean): string {
  return open ? "1" : "0";
}

/**
 * Reads the stored tabs. `defaults` says which tabs are shown by default (and so lists every tab that exists); `first` is the tab in
 * front when nothing usable is stored.
 */
export function readTabs<Name extends string>(raw: string | null | undefined, defaults: Record<Name, boolean>, first: Name): TabsMemory<Name> {
  const names = Object.keys(defaults) as Name[];
  let stored: unknown;
  try {
    stored = raw ? JSON.parse(raw) : null;
  } catch {
    stored = null;
  }
  const memory = stored && typeof stored === "object" ? (stored as { active?: unknown; visible?: unknown }) : {};
  const seen = memory.visible && typeof memory.visible === "object" ? (memory.visible as Record<string, unknown>) : {};

  const visible = { ...defaults };
  for (const n of names) if (typeof seen[n] === "boolean") visible[n] = seen[n] as boolean;
  // every tab hidden is a state the author cannot have meant to keep: the panel would come back empty
  const shown = names.filter((n) => visible[n]);
  if (!shown.length) return { active: first, visible: { ...defaults } };

  const active = names.find((n) => n === memory.active && visible[n]) ?? (visible[first] ? first : shown[0]);
  return { active, visible };
}

export function writeTabs<Name extends string>(memory: TabsMemory<Name>): string {
  return JSON.stringify(memory);
}

/** Local storage may be unavailable (private window, tests): the layout is then simply not remembered. */
export function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

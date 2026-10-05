// The projects opened recently, remembered on this device only (like the zoom and the settings), not in a project.
import { hasRecent, pushRecent, removeRecent } from "$lib/project/recent";

const KEY = "pv-recent";

function read(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((p): p is string => typeof p === "string" && p !== "") : [];
  } catch {
    return []; // unavailable or damaged: the list starts again
  }
}
function write(list: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* the list still serves for this session */
  }
}

class RecentStore {
  paths = $state<string[]>(read());

  /** A project has been opened: it comes first. */
  add(path: string) {
    this.paths = pushRecent(this.paths, path);
    write(this.paths);
  }
  /** The folder is no longer there. */
  remove(path: string) {
    this.paths = removeRecent(this.paths, path);
    write(this.paths);
  }
  has(path: string): boolean {
    return hasRecent(this.paths, path);
  }
}

export const recent = new RecentStore();

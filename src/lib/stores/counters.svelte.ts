// Which counters the navigation shows on the scenes (and the chapters): the results of the search, the modifications proposed, the comments
// and the footnotes. A choice of this device, like the width of the panels; only the results of the search are shown to begin with.
export type CounterName = "search" | "changes" | "comments" | "notes";

const KEY = "pv-counters";
const DEFAULTS: Record<CounterName, boolean> = { search: true, changes: false, comments: false, notes: false };

class Counters {
  shown = $state<Record<CounterName, boolean>>({ ...DEFAULTS });

  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (saved && typeof saved === "object") for (const k of Object.keys(DEFAULTS) as CounterName[]) if (typeof saved[k] === "boolean") this.shown[k] = saved[k];
    } catch {
      /* unavailable (private window, etc.) — keep defaults */
    }
  }

  toggle(name: CounterName) {
    this.shown[name] = !this.shown[name];
    try {
      localStorage.setItem(KEY, JSON.stringify(this.shown));
    } catch {
      /* ignore */
    }
  }
}

export const counters = new Counters();

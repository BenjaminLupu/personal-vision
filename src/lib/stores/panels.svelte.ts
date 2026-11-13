// Left/right side panels: open state and resized widths, shared by the main
// menu's "Navigation"/"Outils" entries, the dual-toggle, the edge tabs and the
// resize handles. Width persistence (localStorage here) is a Phase 1
// placeholder — GUIDE.md leaves open whether it belongs in preferences.yaml
// or a per-device state file.

import { LAYOUT_KEYS, readOpen, recall, remember, writeOpen } from "./layoutMemory";

type Side = "left" | "right";

class PanelsStore {
  leftOpen = $state(true);
  rightOpen = $state(true);
  leftWidth = $state(264);
  rightWidth = $state(330);
  readonly limits = { left: [200, 460, 264] as const, right: [260, 620, 330] as const };

  constructor() {
    this.leftOpen = readOpen(recall(LAYOUT_KEYS.left), true);
    this.rightOpen = readOpen(recall(LAYOUT_KEYS.right), true);
    try {
      const l = localStorage.getItem("pv-w-left");
      if (l) this.leftWidth = +l;
      const r = localStorage.getItem("pv-w-right");
      if (r) this.rightWidth = +r;
    } catch {
      /* unavailable (private window, etc.) — keep defaults */
    }
  }

  setWidth(side: Side, px: number) {
    const [min, max] = this.limits[side];
    const v = Math.max(min, Math.min(max, Math.round(px)));
    if (side === "left") this.leftWidth = v;
    else this.rightWidth = v;
    try {
      localStorage.setItem("pv-w-" + side, String(v));
    } catch {
      /* ignore */
    }
  }
  resetWidth(side: Side) {
    this.setWidth(side, this.limits[side][2]);
  }

  set(side: Side, open: boolean) {
    if (side === "left") this.leftOpen = open;
    else this.rightOpen = open;
    this.save();
  }

  get anyOpen() {
    return this.leftOpen || this.rightOpen;
  }
  toggleBoth() {
    const open = !this.anyOpen;
    this.leftOpen = open;
    this.rightOpen = open;
    this.save();
  }

  /** Which panels are open is remembered from one launch to the next, like their widths. */
  private save() {
    remember(LAYOUT_KEYS.left, writeOpen(this.leftOpen));
    remember(LAYOUT_KEYS.right, writeOpen(this.rightOpen));
  }
}

export const panels = new PanelsStore();

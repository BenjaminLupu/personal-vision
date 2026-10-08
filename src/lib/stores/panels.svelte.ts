// Left/right side panels: open state and resized widths, shared by the main
// menu's "Navigation"/"Outils" entries, the dual-toggle, the edge tabs and the
// resize handles. Width persistence (localStorage here) is a Phase 1
// placeholder — GUIDE.md leaves open whether it belongs in preferences.yaml
// or a per-device state file.

type Side = "left" | "right";

class PanelsStore {
  leftOpen = $state(true);
  rightOpen = $state(true);
  leftWidth = $state(264);
  rightWidth = $state(330);
  /** Height of the pane of the footnotes at the foot of the editor (B11). */
  noteHeight = $state(200);

  readonly noteLimits = [110, 640, 200] as const;
  readonly limits = { left: [200, 460, 264] as const, right: [260, 620, 330] as const };

  constructor() {
    try {
      const l = localStorage.getItem("pv-w-left");
      if (l) this.leftWidth = +l;
      const r = localStorage.getItem("pv-w-right");
      if (r) this.rightWidth = +r;
      const n = localStorage.getItem("pv-h-note");
      if (n) this.noteHeight = +n;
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
  setNoteHeight(px: number) {
    const [min, max] = this.noteLimits;
    this.noteHeight = Math.max(min, Math.min(max, Math.round(px)));
    try {
      localStorage.setItem("pv-h-note", String(this.noteHeight));
    } catch {
      /* ignore */
    }
  }
  resetNoteHeight() {
    this.setNoteHeight(this.noteLimits[2]);
  }
  resetWidth(side: Side) {
    this.setWidth(side, this.limits[side][2]);
  }

  set(side: Side, open: boolean) {
    if (side === "left") this.leftOpen = open;
    else this.rightOpen = open;
  }

  get anyOpen() {
    return this.leftOpen || this.rightOpen;
  }
  toggleBoth() {
    const open = !this.anyOpen;
    this.leftOpen = open;
    this.rightOpen = open;
  }
}

export const panels = new PanelsStore();

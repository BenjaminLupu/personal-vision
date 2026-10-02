// Follows the system by default; the title bar button overrides it manually.
// Where this preference is stored long-term is still an open question in
// GUIDE.md (Questions ouvertes) — kept in memory only for Phase 1.

class ThemeStore {
  dark = $state(typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches);

  toggle() {
    this.dark = !this.dark;
  }
}

export const theme = new ThemeStore();

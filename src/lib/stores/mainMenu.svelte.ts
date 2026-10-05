// Main menu (opened by the eye logo) and its "Onglets" flyout submenu.
// A single store because both close together and the submenu's open state
// depends on the parent being open (see MainMenu.svelte).

class MainMenuStore {
  open = $state(false);
  x = $state(0);
  y = $state(0);
  submenuOpen = $state(false);
  /** The "Projets récents" flyout (one flyout is open at a time). */
  recentOpen = $state(false);

  private closeTimer: ReturnType<typeof setTimeout> | undefined;

  openAt(x: number, y: number) {
    this.open = true;
    this.x = x;
    this.y = y;
  }
  close() {
    this.open = false;
    this.submenuOpen = false;
    this.recentOpen = false;
  }
  toggleAt(x: number, y: number) {
    if (this.open) this.close();
    else this.openAt(x, y);
  }

  /** Rolling the mouse out of the eye menu (button, panel, or the "Onglets"
   * flyout) closes it, with a short grace delay so a diagonal move from the
   * menu into the flyout doesn't close it first — bind both to every element
   * that is part of the menu (the logo button included). */
  cancelClose() {
    clearTimeout(this.closeTimer);
  }
  scheduleClose() {
    this.cancelClose();
    this.closeTimer = setTimeout(() => this.close(), 250);
  }
}

export const mainMenu = new MainMenuStore();

// Mise en forme tab: the on-screen reading zoom (a personal display setting,
// never written to the document or its styles — see GUIDE.md, A2/Apparence).
// Echoed in the status bar. Bold/italic live in the active editor (activeEditor).

class FormatState {
  screenZoom = $state(100);

  zoomDown() {
    this.screenZoom = Math.max(80, this.screenZoom - 10);
  }
  zoomUp() {
    this.screenZoom = Math.min(150, this.screenZoom + 10);
  }
}

export const formatState = new FormatState();

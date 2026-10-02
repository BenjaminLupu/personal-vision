// Mise en forme tab: bold/italic toggle state and the on-screen reading zoom
// (a personal display setting, never written to the document or its styles —
// see GUIDE.md, A2/Apparence). Echoed in the status bar.

class FormatState {
  bold = $state(false);
  italic = $state(false);
  screenZoom = $state(100);

  toggleBold() {
    this.bold = !this.bold;
  }
  toggleItalic() {
    this.italic = !this.italic;
  }
  zoomDown() {
    this.screenZoom = Math.max(80, this.screenZoom - 10);
  }
  zoomUp() {
    this.screenZoom = Math.min(150, this.screenZoom + 10);
  }
}

export const formatState = new FormatState();

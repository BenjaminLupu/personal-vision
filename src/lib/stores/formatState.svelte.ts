// The on-screen reading zoom (a personal display setting, never written to the
// document or its styles — see GUIDE.md, A2/Apparence). Set from the status
// bar. Remembered on this device only, with the other display settings (like
// the width of the panels). Bold/italic live in the active editor (activeEditor).

const KEY = "pv-zoom";
const MIN = 80;
const MAX = 150;
const STEP = 10;

function remembered(): number {
  try {
    const n = Number(localStorage.getItem(KEY));
    if (Number.isFinite(n) && n >= MIN && n <= MAX) return Math.round(n / STEP) * STEP;
  } catch {
    /* unavailable (private window, cleared data…): start from 100 % */
  }
  return 100;
}

class FormatState {
  screenZoom = $state(remembered());

  private set(value: number) {
    this.screenZoom = Math.max(MIN, Math.min(MAX, value));
    try {
      localStorage.setItem(KEY, String(this.screenZoom));
    } catch {
      /* the zoom still applies for this session */
    }
  }
  zoomDown() {
    this.set(this.screenZoom - STEP);
  }
  zoomUp() {
    this.set(this.screenZoom + STEP);
  }
}

export const formatState = new FormatState();

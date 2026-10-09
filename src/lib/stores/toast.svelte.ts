// Feedback popin (GUIDE.md: "Popin de retour"): reserved for final actions
// (paste, move, Cp/Sc) and refusals — never for copy/cut, which only dims the
// element. Centred at the bottom of the window, gone after ~2.5s. While the pointer is on it, it stays;
// once the pointer leaves, it goes. A message can hold a link (the export names the file it wrote: a click opens it).

/** A part of the message that can be clicked: `text` must be in the message. */
export type ToastLink = { text: string; run: () => void };

const LINGER_MS = 2500;
const AFTER_POINTER_MS = 600;

class ToastStore {
  message = $state("");
  visible = $state(false);
  link = $state<ToastLink | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The pointer is on the message. */
  private held = false;

  /** `lasts` is how long the message stays when nobody points at it. */
  show(message: string, options: { link?: ToastLink; lasts?: number } = {}) {
    this.message = message;
    this.link = options.link ?? null;
    this.visible = true;
    this.held = false;
    this.later(options.lasts ?? LINGER_MS);
  }

  private later(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => (this.visible = false), ms);
  }

  /** The pointer is on the message: it stays. */
  hold() {
    if (!this.visible) return;
    this.held = true;
    clearTimeout(this.timer);
  }

  /** The pointer left the message: it goes in a moment. */
  release() {
    if (!this.held) return;
    this.held = false;
    this.later(AFTER_POINTER_MS);
  }
}

export const toast = new ToastStore();

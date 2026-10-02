// Feedback popin (GUIDE.md: "Popin de retour"): reserved for final actions
// (paste, move, Cp/Sc) and refusals — never for copy/cut, which only dims the
// element. Centred at the bottom of the window, gone after ~2.5s.

class ToastStore {
  message = $state("");
  visible = $state(false);
  private timer: ReturnType<typeof setTimeout> | undefined;

  show(message: string) {
    this.message = message;
    this.visible = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => (this.visible = false), 2500);
  }
}

export const toast = new ToastStore();

// The signal of attention: when the page, a pane or a button takes the author to a target (the call of a note, the bubble of a comment, the
// marker "where I am"), a ring of the colour of the target opens around it and fades, once, in half a second. One recipe for all of them:
// this puts the class `attn` on the target for the length of the ring; the ring itself (and the tint kept with "reduce animations" on in
// Windows) is in app.css (`attn-ring`), and the colour of each target is its `--attn`.

/** How long the class stays on the target: the ring lasts 0.5 s. */
export const ATTENTION_MS = 600;

const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>();

/** Makes a ring open around `el` (nothing if there is no such element). Pressed twice, the ring starts again. */
export function attention(el: Element | null | undefined): void {
  if (!el) return;
  const going = timers.get(el);
  if (going !== undefined) clearTimeout(going);
  el.classList.remove("attn");
  void (el as HTMLElement).offsetWidth; // (so that the animation starts again when the target is pressed twice)
  el.classList.add("attn");
  timers.set(
    el,
    setTimeout(() => {
      el.classList.remove("attn");
      timers.delete(el);
    }, ATTENTION_MS)
  );
}

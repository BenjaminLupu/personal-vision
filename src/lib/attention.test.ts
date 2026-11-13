import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ATTENTION_MS, attention } from "./attention";

/** A stand-in for an element: the signal only needs its classes and a width to read. */
function fakeElement() {
  const classes = new Set<string>();
  return {
    offsetWidth: 0,
    classList: {
      add: (c: string) => void classes.add(c),
      remove: (c: string) => void classes.delete(c),
      contains: (c: string) => classes.has(c)
    }
  } as unknown as Element;
}

describe("the signal of attention", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("puts the class on the target and takes it off when the ring is over", () => {
    const el = fakeElement();
    attention(el);
    expect(el.classList.contains("attn")).toBe(true);
    vi.advanceTimersByTime(ATTENTION_MS - 1);
    expect(el.classList.contains("attn")).toBe(true);
    vi.advanceTimersByTime(2);
    expect(el.classList.contains("attn")).toBe(false);
  });

  it("starts again when the target is pressed twice, and lasts from the second press", () => {
    const el = fakeElement();
    attention(el);
    vi.advanceTimersByTime(ATTENTION_MS - 100);
    attention(el);
    vi.advanceTimersByTime(200); // (the first press would have ended by now)
    expect(el.classList.contains("attn")).toBe(true);
    vi.advanceTimersByTime(ATTENTION_MS);
    expect(el.classList.contains("attn")).toBe(false);
  });

  it("does nothing when there is no target", () => {
    expect(() => attention(null)).not.toThrow();
    expect(() => attention(undefined)).not.toThrow();
  });
});

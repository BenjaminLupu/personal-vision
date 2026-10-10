// How the passage of a comment moves when a change replaces some text next to it or over it (a proposal that is accepted): the passage
// before the change stays, the one after it is moved by the difference of length, and one that the change covers follows the new text
// (or goes with it when the change erases it and puts nothing in its place).
export type Range = { start: number; end: number };
/** `start` to `end` of the text that is replaced, and the length of what replaces it. */
export type Replacement = Range & { newLength: number };

/** The passage after the change; null when the change erased the whole of it and put nothing there. */
export function followRange(r: Range, c: Replacement): Range | null {
  const delta = c.newLength - (c.end - c.start);
  if (r.end <= c.start) return { start: r.start, end: r.end };
  if (r.start >= c.end) return { start: r.start + delta, end: r.end + delta };
  // the change is inside the passage, or over it, or over a part of it
  if (c.start <= r.start && c.end >= r.end) return c.newLength === 0 ? null : { start: c.start, end: c.start + c.newLength };
  const start = r.start < c.start ? r.start : c.start;
  const end = r.end > c.end ? r.end + delta : c.start + c.newLength;
  return end > start ? { start, end } : null;
}

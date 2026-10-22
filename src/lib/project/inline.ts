/** A run of text with the emphasis it carries, a hard line break, or the call of a footnote (`[^label]`; it has no text). */
export type Span = { text: string; em?: boolean; strong?: boolean; sup?: boolean; br?: boolean; note?: string };

/** The call of a footnote at the start of a string: `[^label]`, the label made of letters, digits, `-` and `_`. */
const NOTE_CALL = /^\[\^([A-Za-z0-9_-]+)\]/;

/**
 * Minimal inline Markdown for displaying paragraphs read from disk: `*em*`,
 * `**strong**`, `<sup>superscript</sup>`, backslash escapes and hard line breaks. Deliberately small —
 * ProseMirror's own Markdown conversion replaces it in phase 3. A marker that
 * is never closed is shown literally, as Markdown does.
 */
export function parseInline(md: string, options: { notes?: boolean } = {}): Span[] {
  const spans: Span[] = [];
  let em = false;
  let strong = false;
  let sup = false;
  let emAt = -1;
  let strongAt = -1;
  let supAt = -1;
  let buf = "";

  const flush = () => {
    if (buf) spans.push({ text: buf, em: em || undefined, strong: strong || undefined, sup: sup || undefined });
    buf = "";
  };

  for (let i = 0; i < md.length; i++) {
    const c = md[i];
    if (c === "\\" && i + 1 < md.length) {
      buf += md[++i];
    } else if (c === "[" && options.notes !== false && md[i + 1] === "^" && NOTE_CALL.test(md.slice(i))) {
      const label = NOTE_CALL.exec(md.slice(i))![1];
      flush();
      spans.push({ text: "", note: label });
      i += label.length + 2; // "[^" and "]" make the call 3 characters longer than its label; the loop takes one step
    } else if (c === "\n") {
      flush();
      spans.push({ text: "", br: true });
    } else if (c === "<" && md.startsWith("<sup>", i)) {
      // (a `<` of the text is escaped when it is written, so this is a mark)
      flush();
      if (!sup) supAt = spans.length;
      sup = true;
      i += 4;
    } else if (c === "<" && sup && md.startsWith("</sup>", i)) {
      flush();
      sup = false;
      i += 5;
    } else if (c === "*") {
      let n = 1;
      while (md[i + n] === "*") n++;
      i += n - 1;
      flush();
      // three stars toggle both, two toggle strong, one toggles em
      if (n >= 3) {
        if (!em) emAt = spans.length;
        if (!strong) strongAt = spans.length;
        em = !em;
        strong = !strong;
      } else if (n === 2) {
        if (!strong) strongAt = spans.length;
        strong = !strong;
      } else {
        if (!em) emAt = spans.length;
        em = !em;
      }
    } else {
      buf += c;
    }
  }
  flush();

  // unclosed markers were literal text after all
  const revert = (from: number, flag: "em" | "strong" | "sup", marker: string) => {
    for (let k = from; k < spans.length; k++) spans[k][flag] = undefined;
    if (from < spans.length) spans[from].text = marker + spans[from].text;
    else spans.push({ text: marker });
  };
  if (sup) revert(supAt, "sup", "<sup>");
  if (strong) revert(strongAt, "strong", "**");
  if (em) revert(emAt, "em", "*");
  return spans;
}

/** The text of a paragraph without Markdown marks (for counting signs). */
export function plainText(md: string, options: { notes?: boolean } = {}): string {
  return parseInline(md, options)
    .map((s) => (s.br ? "\n" : s.note ? "" : s.text))
    .join("");
}

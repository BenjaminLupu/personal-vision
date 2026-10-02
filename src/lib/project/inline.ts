/** A run of text with the emphasis it carries, or a hard line break. */
export type Span = { text: string; em?: boolean; strong?: boolean; br?: boolean };

/**
 * Minimal inline Markdown for displaying paragraphs read from disk: `*em*`,
 * `**strong**`, backslash escapes and hard line breaks. Deliberately small —
 * ProseMirror's own Markdown conversion replaces it in phase 3. A marker that
 * is never closed is shown literally, as Markdown does.
 */
export function parseInline(md: string): Span[] {
  const spans: Span[] = [];
  let em = false;
  let strong = false;
  let emAt = -1;
  let strongAt = -1;
  let buf = "";

  const flush = () => {
    if (buf) spans.push({ text: buf, em: em || undefined, strong: strong || undefined });
    buf = "";
  };

  for (let i = 0; i < md.length; i++) {
    const c = md[i];
    if (c === "\\" && i + 1 < md.length) {
      buf += md[++i];
    } else if (c === "\n") {
      flush();
      spans.push({ text: "", br: true });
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
  const revert = (from: number, flag: "em" | "strong", marker: string) => {
    for (let k = from; k < spans.length; k++) spans[k][flag] = undefined;
    if (from < spans.length) spans[from].text = marker + spans[from].text;
    else spans.push({ text: marker });
  };
  if (strong) revert(strongAt, "strong", "**");
  if (em) revert(emAt, "em", "*");
  return spans;
}

/** The text of a paragraph without Markdown marks (for counting signs). */
export function plainText(md: string): string {
  return parseInline(md)
    .map((s) => (s.br ? "\n" : s.text))
    .join("");
}

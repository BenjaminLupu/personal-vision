// The empty paragraph (BACKLOG.md, B26). An author may leave a paragraph empty to mark a short ellipse between two
// paragraphs. Markdown cannot hold an empty paragraph, so the file writes it as a line of its own, `&nbsp;`, which other
// tools also read as a blank paragraph; in memory it is the empty string. There is never more than one in a row, and
// none at the start or at the end of a text: there it would mean nothing.

/** The line that stands for an empty paragraph in a chapter file. */
export const EMPTY_LINE = "&nbsp;";

/** The blocks of a text with the empty paragraphs tidied: a run of them becomes one, and none is left at either end. */
export function tidyEmpties(blocks: string[]): string[] {
  const out: string[] = [];
  for (const block of blocks) {
    if (block === "" && (out.length === 0 || out[out.length - 1] === "")) continue;
    out.push(block);
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  return out;
}

/** What a block is written as in a file (a paragraph's own hard breaks are lines ending in two spaces). */
export const blockLine = (block: string): string => (block === "" ? EMPTY_LINE : block.replace(/\n/g, "  \n"));

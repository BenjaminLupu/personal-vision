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

/** The start of a bullet in a chapter file, and in memory: a block that starts with it is an item of a list (B34). */
export const LIST_MARK = "- ";
export const isListItem = (block: string): boolean => block.startsWith(LIST_MARK);
export const listItemText = (block: string): string => block.slice(LIST_MARK.length);

/** What a block is written as in a file (a paragraph's own hard breaks are lines ending in two spaces; the next lines
 * of an item of a list are indented, to be read as part of it). */
export const blockLine = (block: string): string => (block === "" ? EMPTY_LINE : block.replace(/\n/g, isListItem(block) ? "  \n  " : "  \n"));

/** The lines of blocks: a blank line between two blocks, except between two items of a list, which is written tight. */
export function blocksToLines(blocks: string[]): string[] {
  const lines: string[] = [];
  blocks.forEach((block, i) => {
    lines.push(blockLine(block));
    const next = blocks[i + 1];
    if (!(isListItem(block) && next !== undefined && isListItem(next))) lines.push("");
  });
  return lines;
}

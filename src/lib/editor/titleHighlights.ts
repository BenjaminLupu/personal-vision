// The words of a title that a comment is about, shown with the highlighting of the browser (CSS Custom Highlight): a title is a plain
// field, so no mark can be put on its words as in the text of a scene. Every title reports its ranges here; the highlights are the
// sum of them (a highlight is one object for the whole page).
export type TitleRanges = { on: Range[]; done: Range[]; current: Range[]; hot: Range[] };

const NAMES = { on: "cmt-title", done: "cmt-title-done", current: "cmt-title-current", hot: "cmt-title-hot" } as const;
const owners = new Map<HTMLElement, TitleRanges>();

const supported = () => typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

function paint() {
  if (!supported()) return;
  let priority = 0;
  for (const kind of ["on", "done", "current", "hot"] as const) {
    const all = [...owners.values()].flatMap((r) => r[kind]);
    if (all.length) {
      const highlight = new Highlight(...all);
      highlight.priority = priority;
      CSS.highlights.set(NAMES[kind], highlight);
    } else CSS.highlights.delete(NAMES[kind]);
    priority++;
  }
}

/** The ranges of one title (its element), or none to take them away. */
export function setTitleRanges(el: HTMLElement, ranges: TitleRanges | null) {
  if (ranges) owners.set(el, ranges);
  else owners.delete(el);
  paint();
}

/** The DOM range of the characters `start` to `end` of the text of an element (null when it has not that much text). */
export function rangeIn(el: HTMLElement, start: number, end: number): Range | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let seen = 0;
  let from = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = (node as Text).length;
    if (!from && start <= seen + length) {
      range.setStart(node, start - seen);
      from = true;
    }
    if (from && end <= seen + length) {
      range.setEnd(node, end - seen);
      return range;
    }
    seen += length;
  }
  return null;
}

/** The offset in the text of an element of a point of the DOM inside it. */
export function offsetOf(el: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.setEnd(node, offset);
  return range.toString().length;
}

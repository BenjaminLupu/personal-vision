// Starting a comment from where the cursor is (the button of the tab, the context menu of the editors, Ctrl+Alt+M): the passage selected in
// the text of a scene or in a note, or the words of the title where the cursor was last. As in Word, a comment is always attached to a
// selection: with nothing selected, it takes the word at the cursor (see wordAt.ts), and where there is no word, the last word before it
// (see neighbourWord.ts): never a point. The tab then shows the box where the comment is written.
import { t } from "$lib/i18n";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { commentsPanel } from "$lib/stores/commentsPanel.svelte";
import { doc } from "$lib/stores/document.svelte";
import { notesPane } from "$lib/stores/notesPane.svelte";
import { rightTabs } from "$lib/stores/rightTabs.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { offsetIn, textblocks } from "$lib/editor/positions";
import { sceneMap } from "$lib/editor/revisionPlugin";
import { blockText } from "$lib/search/engine";
import { makeAnchor, titleOf, type Span } from "./anchor";
import { selectedSpan } from "./selection";
import { firstWord, lastWord, wordAt } from "./wordAt";
import { neighbourWord, type WordPlace } from "./neighbourWord";

export type Composing = NonNullable<typeof commentsPanel.composing>;

/** `start` to `end` of `text` without the spaces at its ends (a double click takes the space after the word): unchanged when it is only spaces. */
export function trimmed(text: string, start: number, end: number): { start: number; end: number } {
  const part = text.slice(start, end);
  const lead = part.length - part.trimStart().length;
  const tail = part.length - part.trimEnd().length;
  return lead + tail >= part.length ? { start, end } : { start: start + lead, end: end - tail };
}

/** The comment to write, for a word found by going up (or down) from the cursor. */
function composingFor(found: WordPlace): Composing {
  if ("title" in found) {
    const whole = found.start === 0 && found.end >= found.text.length;
    return { target: { sceneId: found.sceneId, block: -1, start: whole ? 0 : found.start, end: whole ? 0 : found.end }, quote: found.word, title: found.title };
  }
  return { target: { sceneId: found.sceneId, block: found.block, start: found.start, end: found.end }, quote: found.word };
}

/** Says that there is nothing to attach a comment to; gives null. */
function noWord(): null {
  toast.show(t("There is no word to comment here."));
  return null;
}

/** The passage selected in the text (of a scene or of a note), or the title where the cursor is; null (and a message) when there is none. */
export function selectionToComment(): Composing | null {
  // the cursor was last in a title: the comment is about the words selected in it, or about the whole title
  const inTitle = activeEditor.title;
  if (inTitle) {
    const named = titleOf(doc.chapters, inTitle.sceneId, inTitle.kind, doc.projectTitle);
    const from = Math.min(inTitle.start, named.length);
    const to = Math.min(inTitle.end, named.length);
    // (nothing selected: the word at the cursor; when the title is only that word, it is the whole title)
    const span = from === to ? wordAt(named, from) : trimmed(named, from, to);
    if (!span) {
      // (a title without a word: the last word that precedes it)
      const found = neighbourWord(doc.chapters, { title: inTitle.kind, sceneId: inTitle.sceneId }, { projectTitle: doc.projectTitle, chapterTitles: doc.chapterTitles });
      return found ? composingFor(found) : noWord();
    }
    const { start, end } = span;
    const words = named.slice(start, end);
    const whole = !words.trim() || words === named;
    return {
      target: { sceneId: inTitle.sceneId, block: -1, start: whole ? 0 : start, end: whole ? 0 : end },
      quote: (whole ? named : words) || t("(no title)"),
      title: inTitle.kind
    };
  }
  const view = activeEditor.view;
  // in a note: the scene and the note are those of the pane
  const open = activeEditor.inNote ? notesPane.open : null;
  const sceneId = open ? open.sceneId : view ? activeEditor.sceneIdOf(view) : null;
  if (!view || !sceneId || (activeEditor.inNote && !open)) {
    toast.show(t("Select a passage in the text, or put the cursor in a title, first."));
    return null;
  }
  const { from, to } = view.state.selection;
  const blocks = textblocks(view.state.doc);
  const scene = doc.findScene(sceneId);
  const paragraphs = open ? scene?.notes?.find((n) => n.label === open.label)?.paragraphs : scene?.paragraphs;
  // the words selected, over one paragraph or several; with none, the place of the cursor
  const selected = selectedSpan(view.state.doc, from, to);
  let chosen: Span;
  if (selected) chosen = selected;
  else {
    const at = blocks.findIndex((b) => from >= b.pos + 1 && from <= b.pos + b.node.nodeSize - 1);
    if (at < 0) return null;
    const cursor = offsetIn(blocks[at].node, from - blocks[at].pos - 1);
    chosen = { block: at, start: cursor, end: cursor };
  }
  let block = chosen.block;
  let cursor = chosen.start;
  let lastBlock = chosen.endBlock ?? chosen.block;
  let endAt = chosen.end;
  // (the editor holds the text of a revision: the passage is looked for in the text of the files, where the comment is kept)
  const layout = sceneMap(view.state);
  if (layout) {
    const a = layout.toBase(block, cursor);
    const z = layout.toBase(lastBlock, endAt);
    if (!a || !z || (block === lastBlock ? a.block !== z.block : z.block < a.block)) {
      toast.show(t("This text is a proposed change: accept or refuse it before commenting it."));
      return null;
    }
    block = a.block;
    cursor = a.offset;
    lastBlock = z.block;
    endAt = z.offset;
  }
  if (selected) {
    const target = { sceneId, block, start: cursor, end: endAt, ...(lastBlock > block ? { endBlock: lastBlock } : {}), ...(open ? { note: open.label } : {}) };
    const anchor = makeAnchor(doc.chapters, target);
    return anchor ? { target, quote: anchor.text } : null;
  }
  const paragraph = paragraphs?.[block];
  const plain = paragraph === undefined ? "" : blockText(paragraph);
  // (nothing selected: the word at the cursor, as Word does; a paragraph without a word keeps a point)
  const span = wordAt(plain, cursor);
  if (!span) {
    // (a paragraph without a word: the last word that precedes it; in a note, the nearest word of the note)
    if (open) {
      const texts = (paragraphs ?? []).map((p) => blockText(p));
      for (let b = block - 1; b >= 0; b--) {
        const w = lastWord(texts[b]);
        if (w) return { target: { sceneId, block: b, ...w, note: open.label }, quote: texts[b].slice(w.start, w.end) };
      }
      for (let b = block + 1; b < texts.length; b++) {
        const w = firstWord(texts[b]);
        if (w) return { target: { sceneId, block: b, ...w, note: open.label }, quote: texts[b].slice(w.start, w.end) };
      }
      return noWord();
    }
    const found = neighbourWord(doc.chapters, { sceneId, block }, { projectTitle: doc.projectTitle, chapterTitles: doc.chapterTitles });
    return found ? composingFor(found) : noWord();
  }
  const { start, end } = span;
  return { target: { sceneId, block, start, end, ...(open ? { note: open.label } : {}) }, quote: plain.slice(start, end) };
}

/** Starts a comment from where the cursor is: the tab of the comments opens on the box to write it in. False when there is nothing to comment. */
export function commentSelection(): boolean {
  const chosen = selectionToComment();
  if (!chosen) return false;
  commentsPanel.composing = chosen;
  rightTabs.openTab("comments");
  return true;
}

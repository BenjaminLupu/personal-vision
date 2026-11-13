// Markdown ⇄ ProseMirror for ONE scene, under the project's own control
// (GUIDE.md, Stack technique). A scene body is a list of Markdown blocks (one
// per paragraph or H3–H6 heading); `project/markdown.ts` splits a chapter file
// into those blocks, and `project/serialize.ts` writes them back.
import { Fragment, Slice, type Mark, type Node as PMNode } from "prosemirror-model";
import { MAX_SMALL, parseInline } from "$lib/project/inline";
import { EMPTY_LINE, LIST_MARK, isListItem, listItemText, tidyEmpties } from "$lib/project/paragraphs";
import { schema } from "./schema";

const HEADING_BLOCK = /^(#{3,6})[ \t]+(.*)$/;
const SCREAM_OPEN = '<span class="scream">';

// ---------- Markdown blocks → document ----------

function inlineNodes(md: string, notes: boolean): PMNode[] {
  const nodes: PMNode[] = [];
  for (const span of parseInline(md, { notes })) {
    if (span.br) {
      nodes.push(schema.nodes.hard_break.create());
      continue;
    }
    if (span.note) {
      nodes.push(schema.nodes.footnote_ref.create({ label: span.note }));
      continue;
    }
    if (!span.text) continue;
    const marks: Mark[] = [];
    if (span.strong) marks.push(schema.marks.strong.create());
    if (span.em) marks.push(schema.marks.em.create());
    if (span.sup) marks.push(schema.marks.sup.create());
    if (span.scream) marks.push(schema.marks.scream.create());
    if (span.small) marks.push(schema.marks.small.create({ level: Math.min(span.small, MAX_SMALL) }));
    nodes.push(schema.text(span.text, marks));
  }
  return nodes;
}

/** `notes: false` is for the text of a footnote, where a call to another note is not allowed (it stays literal text), and
 * `lists: false` for the same text, where there are no lists. Blocks that are items of a list (B34) are put in one list. */
export function blocksToDoc(blocks: string[], options: { notes?: boolean; lists?: boolean } = {}): PMNode {
  const notes = options.notes !== false;
  const lists = options.lists !== false;
  const out: PMNode[] = [];
  let items: PMNode[] = [];
  const endList = () => {
    if (items.length) out.push(schema.nodes.bullet_list.create(null, items));
    items = [];
  };
  for (const block of blocks) {
    if (lists && isListItem(block)) {
      items.push(schema.nodes.list_item.create(null, schema.nodes.paragraph.create(null, inlineNodes(listItemText(block), notes))));
      continue;
    }
    endList();
    const heading = HEADING_BLOCK.exec(block);
    if (heading) out.push(schema.nodes.heading.create({ level: heading[1].length }, inlineNodes(heading[2], notes)));
    else out.push(schema.nodes.paragraph.create(null, inlineNodes(block, notes)));
  }
  endList();
  // a scene always has somewhere to type
  return schema.nodes.doc.create(null, out.length ? out : [schema.nodes.paragraph.create()]);
}

// ---------- Document → Markdown blocks ----------

/** `raw` text is already Markdown (the call of a footnote) and must not be escaped. */
type Seg = { text: string; strong: boolean; em: boolean; sup?: boolean; scream?: boolean; small?: number; raw?: boolean };

const SPECIALS = /([\\`*_[\]<>])/g;
const escapeText = (s: string) => s.replace(SPECIALS, "\\$1");

/** A piece of plain text as the Markdown that reads as it: the characters that mean something are escaped. */
export const escapeMarkdown = escapeText;

/** Wraps text in an emphasis marker (or a tag), keeping edge whitespace outside it (a
 * marker next to a space would not be read as emphasis). */
function wrap(inner: string, marker: string, closing = marker): string {
  const core = inner.trim();
  if (!core) return inner;
  const lead = inner.slice(0, inner.length - inner.trimStart().length);
  const trail = inner.slice(inner.trimEnd().length);
  return lead + marker + core + closing + trail;
}

/** The consecutive pieces that have the same value of a mark. */
function groups<T>(segs: Seg[], key: (s: Seg) => T): { key: T; segs: Seg[] }[] {
  const out: { key: T; segs: Seg[] }[] = [];
  for (const seg of segs) {
    const k = key(seg);
    const last = out[out.length - 1];
    if (last && last.key === k) last.segs.push(seg);
    else out.push({ key: k, segs: [seg] });
  }
  return out;
}

function serializeSegs(segs: Seg[]): string {
  // from the outside to the inside: strong, em, scream, small (one tag for each step), superscript
  return groups(segs, (s) => s.strong)
    .map((a) => {
      const inner = groups(a.segs, (s) => s.em)
        .map((b) => {
          const shouted = groups(b.segs, (s) => !!s.scream)
            .map((c) => {
              const lowered = groups(c.segs, (s) => s.small ?? 0)
                .map((d) => {
                  const text = groups(d.segs, (s) => !!s.sup)
                    .map((e) => {
                      const raw = e.segs.map((x) => (x.raw ? x.text : escapeText(x.text))).join("");
                      return e.key ? wrap(raw, "<sup>", "</sup>") : raw;
                    })
                    .join("");
                  return d.key ? wrap(text, "<small>".repeat(d.key), "</small>".repeat(d.key)) : text;
                })
                .join("");
              return c.key ? wrap(lowered, SCREAM_OPEN, "</span>") : lowered;
            })
            .join("");
          return b.key ? wrap(shouted, "*") : shouted;
        })
        .join("");
      return a.key ? wrap(inner, "**") : inner;
    })
    .join("");
}

export function serializeInline(node: PMNode): string {
  const segs: Seg[] = [];
  node.forEach((child) => {
    if (child.type === schema.nodes.hard_break) segs.push({ text: "\n", strong: false, em: false });
    else if (child.type === schema.nodes.footnote_ref) segs.push({ text: `[^${child.attrs.label}]`, strong: false, em: false, raw: true });
    else
      segs.push({
        text: child.text ?? "",
        strong: child.marks.some((m) => m.type === schema.marks.strong),
        em: child.marks.some((m) => m.type === schema.marks.em),
        sup: child.marks.some((m) => m.type === schema.marks.sup),
        scream: child.marks.some((m) => m.type === schema.marks.scream),
        small: child.marks.find((m) => m.type === schema.marks.small)?.attrs.level
      });
  });
  // a hard break that opens or closes the paragraph carries no meaning
  return serializeSegs(segs).replace(/^\n+|\n+$/g, "");
}

/** A paragraph whose text would otherwise be read as a block (heading, list,
 * quote, rule) gets its first character escaped. */
function protectBlockStart(md: string): string {
  if (md === EMPTY_LINE) return "\\" + md; // the text "&nbsp;" is not an empty paragraph
  if (/^#{1,6}(\s|$)/.test(md) || /^[>+-]\s/.test(md) || /^[-_]{3,}\s*$/.test(md)) return "\\" + md;
  return md.replace(/^(\d+)([.)])(\s)/, "$1\\$2$3");
}

/** Pieces of a paragraph as inline Markdown (bold and italic kept, nothing trimmed): the new text of a proposal. */
export function inlineMarkdown(runs: { text: string; em: boolean; strong: boolean; sup?: boolean; scream?: boolean; small?: number }[]): string {
  return serializeSegs(runs.map((r) => ({ text: r.text, em: r.em, strong: r.strong, sup: r.sup, scream: r.scream, small: r.small })));
}

/** A paragraph from outside (an imported Word document) as Markdown: its bold and italic kept, the characters that mean
 * something in Markdown escaped, the start of the paragraph protected. An empty paragraph is the empty string. */
export function runsToMarkdown(runs: { text: string; em: boolean; strong: boolean; sup?: boolean; scream?: boolean; small?: number; note?: string }[]): string {
  // (a run with a `note` is the call of a footnote, `[^label]`, written as it is)
  const segs: Seg[] = runs.map((r) => (r.note ? { text: `[^${r.note}]`, em: false, strong: false, raw: true } : { text: r.text, em: r.em, strong: r.strong, sup: r.sup, scream: r.scream, small: r.small }));
  const text = serializeSegs(segs).trim();
  return text ? protectBlockStart(text) : "";
}

/** Blocks of a scene as Markdown. An empty paragraph is a block of its own, the empty string (B26): one at a time, none
 * at either end (see `tidyEmpties`). With `empty: false` they are dropped: the text of a note, and the one paragraph
 * of a replacement, where a paragraph left empty is no paragraph at all. */
export function docToBlocks(doc: PMNode, options: { empty?: boolean } = {}): string[] {
  const blocks: string[] = [];
  doc.forEach((node) => {
    if (node.type === schema.nodes.bullet_list) {
      // an item of a list is a block that starts with the bullet; an item with nothing in it is not kept
      node.forEach((item) => {
        const text = serializeInline(item.firstChild!).trim();
        if (text) blocks.push(LIST_MARK + text);
      });
      return;
    }
    const text = serializeInline(node).trim();
    if (!text) {
      if (options.empty !== false && node.type === schema.nodes.paragraph) blocks.push("");
      return;
    }
    blocks.push(node.type === schema.nodes.heading ? "#".repeat(node.attrs.level) + " " + text : protectBlockStart(text));
  });
  return tidyEmpties(blocks);
}

// ---------- Pasting: always plain text (GUIDE.md, A3) ----------

/** Text pasted from anywhere becomes plain paragraphs; styles never come along. Blank lines are not kept: pasted text
 * often has one between all its paragraphs, and an empty paragraph is something the author puts in on purpose (B26). */
export function textToSlice(text: string): Slice {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\t/g, " ").split("\n").filter((line) => line.trim() !== "");
  if (!lines.length) return Slice.empty;
  const paragraphs = lines.map((line) => schema.nodes.paragraph.create(null, [schema.text(line)]));
  if (paragraphs.length === 1) return new Slice(Fragment.from(paragraphs[0].content), 0, 0);
  return new Slice(Fragment.from(paragraphs), 1, 1);
}

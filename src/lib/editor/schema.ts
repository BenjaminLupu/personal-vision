import { Schema } from "prosemirror-model";

/**
 * What lives inside ONE scene (GUIDE.md, B2: one editor per scene). The
 * chapter title (H1) and the scene title (H2) are not part of this schema:
 * they are the structure around the editors, edited as plain-text titles.
 * Inside a scene only paragraphs, free H3–H6 headings, bold and italic exist
 * (A1: "niveaux de titre, gras, italique").
 */
export const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: {
      group: "block",
      content: "inline*",
      parseDOM: [{ tag: "p" }],
      toDOM: () => ["p", 0]
    },
    heading: {
      group: "block",
      content: "inline*",
      attrs: { level: { default: 3 } },
      defining: true,
      parseDOM: [3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level } })),
      toDOM: (node) => [`h${node.attrs.level}`, 0]
    },
    // a list of bullets (B34): one level, an item holds one paragraph
    bullet_list: { group: "block", content: "list_item+", parseDOM: [{ tag: "ul" }], toDOM: () => ["ul", 0] },
    list_item: { content: "paragraph", defining: true, parseDOM: [{ tag: "li" }], toDOM: () => ["li", 0] },
    text: { group: "inline" },
    hard_break: {
      inline: true,
      group: "inline",
      selectable: false,
      parseDOM: [{ tag: "br" }],
      toDOM: () => ["br"]
    },
    // The call of a footnote (B11): an atom with no text of its own. The number that the reader sees comes from the order
    // of the calls in the whole novel; the notes plugin puts it in `data-n` and the style writes it.
    footnote_ref: {
      inline: true,
      group: "inline",
      atom: true,
      selectable: true,
      marks: "",
      attrs: { label: { default: "" } },
      leafText: () => "",
      parseDOM: [{ tag: "span.fn-ref", getAttrs: (dom) => ({ label: (dom as HTMLElement).getAttribute("data-label") ?? "" }) }],
      toDOM: (node) => ["span", { class: "fn-ref", "data-label": node.attrs.label }]
    }
  },
  marks: {
    em: {
      parseDOM: [{ tag: "i" }, { tag: "em" }, { style: "font-style=italic" }],
      toDOM: () => ["em", 0]
    },
    strong: {
      parseDOM: [{ tag: "strong" }, { tag: "b" }, { style: "font-weight=bold" }, { style: "font-weight=700" }],
      toDOM: () => ["strong", 0]
    },
    // Someone shouts (`<span class="scream">…</span>` in the files): the text is written as it is and shown in capitals.
    scream: {
      parseDOM: [{ tag: "span.scream" }],
      toDOM: () => ["span", { class: "scream" }, 0]
    },
    // The voice is lowered (`<small>…</small>`, nested: one more step each): from 1 to 3 steps, each a smaller size.
    small: {
      attrs: { level: { default: 1 } },
      parseDOM: [{ tag: "small", getAttrs: () => ({ level: 1 }) }],
      toDOM: (mark) => ["span", { class: `small s${mark.attrs.level}` }, 0]
    },
    // The superscript (`<sup>…</sup>` in the files): "1er", "XIVe", "Mme".
    sup: {
      parseDOM: [{ tag: "sup" }, { style: "vertical-align=super" }],
      toDOM: () => ["sup", 0]
    },
    // The passage of a comment (BACKLOG.md, B32): a mark that lives in the editor only, never in the files. It makes the editor follow
    // the passage while it is typed in (retouched: the comment stays; erased: it goes; undone: it comes back with the text). Several
    // comments can lie on the same words, and typing at the end of a passage does not extend it.
    // The marker "where I am" (BACKLOG.md, B45): on the character before the point, so that the editor follows it while the text is typed
    // in; a mark of the editor only, never in the files. The dot is drawn beside the line by a plugin.
    bookmark: {
      inclusive: false,
      excludes: "",
      toDOM: () => ["span", { class: "bm" }, 0]
    },
    comment: {
      attrs: { id: {} },
      inclusive: false,
      excludes: "",
      parseDOM: [{ tag: "span.cmt", getAttrs: (dom) => ({ id: (dom as HTMLElement).getAttribute("data-comment") ?? "" }) }],
      toDOM: (mark) => ["span", { class: "cmt", "data-comment": String(mark.attrs.id) }, 0]
    }
  }
});

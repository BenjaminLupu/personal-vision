// The comments of a Word document (BACKLOG.md, B32, step 6), read as the comments of the project: each one on its words, with its
// replies and its state (a resolved thread is a closed one). Pure: it takes what the backend read and the project as it is (the blocks
// of its export and its chapters) and says the comments; the store puts them in the file, without doubling the ones it already has.
//
// How: the paragraphs of the document, as they were before the tracked changes, are put beside the blocks of the export (the same
// reading as the tracked changes: `alignParagraphs`); a range of Word is found in its paragraph by its offsets, and then by its words
// (the nearest place where they are said) since the import tidies the spaces. A range over several paragraphs of a scene stays one;
// one that crosses scenes or titles is the part of the first paragraph. What cannot be placed is kept all the same, in the scene
// nearest to it, with its words: it is listed to be attached.
import type { ExportDoc } from "$lib/export/docx";
import { blockText } from "$lib/search/engine";
import { makeAnchor, makeTitleAnchor, trimSpan } from "$lib/comments/anchor";
import { sceneLabelOf, type Anchor } from "$lib/exchange/locate";
import { nameFromWord, type Comment, type Reply } from "$lib/comments/model";
import { stripImportedNumber, type DocxModel, type DocxRun } from "./docx";
import { alignParagraphs, key, type ProjectChapter } from "./revisions";

/** A comment read from Word, before it has an id of the project. */
export type ImportedComment = Omit<Comment, "id" | "replies"> & { replies: Omit<Reply, "id">[] };

export type CommentsReadReport = {
  /** Threads (a comment with its replies) and the replies among the comments. */
  threads: number;
  replies: number;
  /** Threads that are resolved in the document: closed here. */
  closed: number;
  /** Threads on the words of a title. */
  onTitles: number;
  /** Threads whose passage was not found: kept, to be attached. */
  toAttach: number;
  /** Threads whose words were not found in their paragraph (it was changed): they are on the whole paragraph. */
  wholeParagraph: number;
};

const isInserted = (r: DocxRun) => r.rev?.kind === "ins";

/** A short stable text for what a comment says (an author, a date, a text): 32 bits of FNV-1a in base 36. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** The same characters at the same places, with what the spellings of a text differ by put aside (no-break spaces, apostrophes, line breaks). */
const flat = (s: string) => s.replace(/[\u00a0\u202f\t\n\r]/g, " ").replace(/[\u2019\u2018]/g, "'");

/** Where `at` (counted in all the runs of the paragraph) is in the text without the runs that were inserted. */
export function originalOffset(runs: DocxRun[], at: number): number {
  let pos = 0;
  let out = 0;
  for (const run of runs) {
    const width = run.text.length;
    const inserted = isInserted(run);
    if (pos + width <= at) {
      if (!inserted) out += width;
      pos += width;
      continue;
    }
    if (!inserted) out += at - pos;
    break;
  }
  return out;
}

/** Where the offset `upTo` of a raw text is once the stray spaces are tidied (no double space, none at the start). */
export function tidyIndex(raw: string, upTo: number): number {
  let out = 0;
  let space = true;
  for (let k = 0; k < upTo && k < raw.length; k++) {
    if (raw[k] === " ") {
      if (!space) {
        out++;
        space = true;
      }
    } else {
      out++;
      space = false;
    }
  }
  return out;
}

/** The place of `words` in `text` that is nearest to `near` (null when they are not there). The spaces are not told apart: a run of them is one. */
export function findWords(text: string, words: string, near: number): { start: number; end: number } | null {
  const needle = flat(words.replace(/\s+/g, " ").trim());
  if (!needle) return null;
  // the text with its runs of spaces made one, and where each of its characters is in the text
  const where: number[] = [];
  let hay = "";
  let afterSpace = false;
  for (let i = 0; i < text.length; i++) {
    const space = /\s/.test(text[i]);
    if (space && afterSpace) continue;
    afterSpace = space;
    where.push(i);
    hay += space ? " " : flat(text[i]);
  }
  let best = -1;
  let distance = Infinity;
  for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + 1)) {
    const d = Math.abs(where[at] - near);
    if (d < distance) {
      best = at;
      distance = d;
    }
  }
  return best >= 0 ? { start: where[best], end: where[best + needle.length - 1] + 1 } : null;
}

type Original = { text: string };

/**
 * The comments of the document as comments of the project. `exported`: the project as the export writes it; `chapters`: the project;
 * `imported`: the document was made by this application's import (its headings are looked for without their numbers).
 */
export function commentsFromWord(model: DocxModel, exported: ExportDoc, chapters: ProjectChapter[], projectTitle: string, options: { imported: boolean }): { comments: ImportedComment[]; report: CommentsReadReport } {
  const report: CommentsReadReport = { threads: 0, replies: 0, closed: 0, onTitles: 0, toAttach: 0, wholeParagraph: 0 };
  const all = model.comments ?? [];
  if (!all.length) return { comments: [], report };

  // the paragraphs as they were before the tracked changes: a paragraph whose mark was added runs on into the next
  const originals: Original[] = [];
  const where: { orig: number; shift: number }[] = [];
  let acc = "";
  model.paragraphs.forEach((p, i) => {
    where[i] = { orig: originals.length, shift: acc.length };
    acc += p.runs.filter((r) => !isInserted(r)).map((r) => r.text).join("");
    if (p.mark_rev === "ins") return;
    originals.push({ text: acc });
    acc = "";
  });
  if (acc) originals.push({ text: acc });

  // the ranges: where each one starts and ends (paragraph of the document and offset in it)
  const starts = new Map<string, { i: number; at: number }>();
  const ends = new Map<string, { i: number; at: number }>();
  model.paragraphs.forEach((p, i) => {
    for (const m of p.comments ?? []) (m.end ? ends : starts).set(m.id, { i, at: m.at });
  });

  // the original paragraphs put beside the blocks of the export (the empty ones are not looked at)
  const alignKey = options.imported ? (s: string) => key(stripImportedNumber(s)) : key;
  const blockKeys = exported.blocks.map((b) => alignKey(b.runs.map((r) => r.text).join("")));
  const wantedBlocks = blockKeys.map((k, n) => ({ k, n })).filter((x) => x.k);
  const wantedOriginals = originals.map((o, n) => ({ k: alignKey(o.text), n })).filter((x) => x.k);
  const aligned = alignParagraphs(wantedOriginals.map((x) => x.k), wantedBlocks.map((x) => x.k));
  const blockOf = new Map<number, number>(); // original paragraph -> block of the export
  wantedOriginals.forEach((o, n) => {
    if (aligned[n] >= 0) blockOf.set(o.n, wantedBlocks[aligned[n]].n);
  });

  const firstScene = chapters.flatMap((c, ci) => c.scenes.map((_, si) => ({ ci, si })))[0];
  /** The scene nearest to the paragraph of the document, before it (or the first of the novel): where what is not placed is kept. */
  const nearScene = (docIndex: number): { ci: number; si: number } | undefined => {
    for (let n = where[docIndex]?.orig ?? 0; n >= 0; n--) {
      const block = exported.blocks[blockOf.get(n) ?? -1];
      if (block?.at) return { ci: block.at.chapter, si: block.at.scene };
      if (block?.heading?.kind === "scene") return { ci: block.heading.chapter, si: block.heading.scene! };
    }
    return firstScene;
  };

  const sceneOf = (at: { ci: number; si: number } | undefined) => (at ? chapters[at.ci]?.scenes[at.si] : undefined);
  const rootOf = new Map<string, string>();
  const byId = new Map(all.map((c) => [c.id, c]));
  for (const c of all) {
    let root = c;
    for (let depth = 0; depth < 10 && root.parent && byId.has(root.parent); depth++) root = byId.get(root.parent)!;
    rootOf.set(c.id, root.id);
  }

  const usedKeys = new Set<string>();
  const unique = (base: string) => {
    let k = base;
    for (let n = 2; usedKeys.has(k); n++) k = `${base}-${n}`;
    usedKeys.add(k);
    return k;
  };

  const out: ImportedComment[] = [];
  for (const c of all) {
    if (rootOf.get(c.id) !== c.id) continue;
    const start = starts.get(c.id);
    const end = ends.get(c.id) ?? start;
    let anchor: Anchor | null = null;
    let words = "";
    let title = false;
    let spot: { ci: number; si: number } | undefined;
    if (start && end) {
      const first = where[start.i];
      const raw = originals[first.orig].text;
      const from = first.shift + originalOffset(model.paragraphs[start.i].runs, start.at);
      const second = where[end.i];
      // (where it ends: in its last paragraph; for the words of the first one, the whole of that one when it goes on)
      const endAt = second.shift + originalOffset(model.paragraphs[end.i].runs, end.at);
      const to = second.orig === first.orig ? endAt : raw.length;
      words = raw.slice(from, Math.max(from, to));
      const block = exported.blocks[blockOf.get(first.orig) ?? -1];
      if (block?.heading) {
        // a comment on a title: its words, or the whole title
        const h = block.heading;
        const chapter = chapters[h.chapter];
        const scene = h.kind === "scene" ? chapter?.scenes[h.scene!] : undefined;
        const sceneId = h.kind === "project" ? firstScene && chapters[firstScene.ci].scenes[firstScene.si].id : h.kind === "chapter" ? chapter?.scenes[0]?.id : scene?.id;
        const text = h.kind === "project" ? projectTitle : h.kind === "chapter" ? chapter?.name : scene?.title;
        if (sceneId && text !== undefined) {
          const bare = options.imported ? stripImportedNumber(raw) : raw.startsWith(h.prefix) ? raw.slice(h.prefix.length) : raw;
          const lead = Math.max(0, raw.indexOf(bare));
          const found = findWords(text, words, from - lead);
          const whole = !found || key(words) === key(text) || (found.start === 0 && found.end >= text.length);
          anchor = makeTitleAnchor(chapters, sceneId, h.kind, whole ? undefined : { title: text, start: found.start, end: found.end });
          title = !!anchor;
        }
      } else if (block?.at) {
        const scene = chapters[block.at.chapter]?.scenes[block.at.scene];
        const markdown = scene?.paragraphs[block.at.paragraph];
        if (scene && markdown !== undefined) {
          const plain = blockText(markdown);
          const near = tidyIndex(raw, from);
          const trimmed = words.replace(/\s+/g, " ").trim();
          let range: { start: number; end: number } | null = trimmed ? findWords(plain, words, near) : { start: Math.min(near, plain.length), end: Math.min(near, plain.length) };
          if (!range) {
            range = { start: 0, end: plain.length }; // (the words are not in the paragraph any more: all of it)
            report.wholeParagraph++;
          }
          anchor = makeAnchor(chapters, { sceneId: scene.id, block: block.at.paragraph, start: range.start, end: range.end });
          // it goes on over later paragraphs of the same scene: the passage is the whole of it
          const last = second.orig === first.orig ? undefined : exported.blocks[blockOf.get(second.orig) ?? -1]?.at;
          if (last && last.chapter === block.at.chapter && last.scene === block.at.scene && last.paragraph > block.at.paragraph) {
            const texts = scene.paragraphs.map((p) => blockText(p));
            const tail = originals[second.orig].text.slice(0, endAt);
            const found = tail.trim() ? findWords(texts[last.paragraph], tail, 0) : null;
            // (the words of Word end the first paragraph; when it was changed, the passage starts where it begins)
            const span = trimSpan(texts, { block: block.at.paragraph, start: trimmed ? range.start : plain.length, endBlock: last.paragraph, end: found ? found.end : tail.trim() ? texts[last.paragraph].length : 0 });
            if (span) anchor = makeAnchor(chapters, { sceneId: scene.id, ...span });
          }
        }
      }
      spot = nearScene(start.i);
    } else {
      spot = firstScene;
    }
    if (!anchor) {
      // kept all the same, with its words, in the scene nearest to it (it is found again there if the words are said once)
      const scene = sceneOf(spot);
      const named = scene ? sceneLabelOf(chapters, scene.id) : null;
      if (!named) continue; // (a project without a scene: nothing to attach to)
      anchor = { file: named.file, scene: named.label, aroundBefore: "", text: words.replace(/\s+/g, " ").trim(), aroundAfter: "" };
      report.toAttach++;
    } else if (title) {
      report.onTitles++;
    }

    const author = (a: string) => nameFromWord(a) || "Word"; // (the name that the export put after the author is taken out)
    const thread: ImportedComment = {
      by: author(c.author),
      at: c.date,
      body: c.text,
      anchor,
      wordKey: unique("w" + hash([c.author, c.date, c.text, words.replace(/\s+/g, " ").trim()].join("\u0001"))),
      replies: [],
      ...(c.done ? { done: true } : {})
    };
    for (const r of all) {
      if (r.id === c.id || rootOf.get(r.id) !== c.id) continue;
      thread.replies.push({ by: author(r.author), at: r.date, body: r.text, wordKey: unique("w" + hash([r.author, r.date, r.text].join("\u0001"))) });
    }
    report.threads++;
    if (c.done) report.closed++;
    report.replies += thread.replies.length;
    out.push(thread);
  }
  return { comments: out, report };
}

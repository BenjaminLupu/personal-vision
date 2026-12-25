// Finding where a proposal belongs, and making the change. A proposal names a file, a scene, and the
// words around the passage; it is placed only when those words are found exactly once in that scene.
// Anything else (the passage was edited since, the scene is gone, the words appear twice) makes it
// obsolete: it is shown as such and never applied.
import { t } from "$lib/i18n";
import { Fragment, type Mark } from "prosemirror-model";
import { EditorState } from "prosemirror-state";
import { blocksToDoc, docToBlocks } from "$lib/editor/convert";
import { positionIn, textblocks } from "$lib/editor/positions";
import { schema } from "$lib/editor/schema";
import { parseInline, plainText } from "$lib/project/inline";
import { blockBody, blockText } from "$lib/search/engine";
import { tidyEmpties } from "$lib/project/paragraphs";
import type { Note } from "$lib/project/notes";
import { isAsterism } from "$lib/project/scenes";
import type { Change } from "./format";

export type SceneLike = { id: string; title: string; kind?: string; paragraphs: string[]; notes?: Note[] };
export type ChapterLike = { id: string; name?: string; filename?: string; unloaded: boolean; scenes: SceneLike[] };

/** `note`: the label of the footnote the passage is in (B11); without it, the passage is in the text of the scene. */
export type Place = { sceneId: string; block: number; start: number; end: number; endBlock?: number; note?: string; count?: number; title?: "chapter" | "scene" | "project"; call?: string };
// (`endBlock`: the passage of a comment that runs over several paragraphs: `start` is in `block`, `end` in `endBlock`.)
// (`count`: a change of whole paragraphs: the paragraphs from `block` on, that many of them, are replaced; 0 for a gap between two.)
export type Located = { ok: true; place: Place } | { ok: false; reason: string };

/** A chapter file without its rank: `02-la-traversee.md` and `03-la-traversee.md` are the same chapter. */
export const slugOf = (filename: string) => filename.toLowerCase().replace(/^\d+-/, "");

/** `## -4- La tempête`, `-4- La tempête` or `La tempête` → the number (if any) and the title. */
export function parseSceneLabel(label: string): { number: number | null; title: string } {
  const m = /^\s*(?:#{1,6}\s+)?(?:-(\d+)-\s+)?(.*?)\s*$/.exec(label)!;
  return { number: m[1] ? Number(m[1]) : null, title: m[2] };
}

/** How a proposal names a raw text, which has no title: the nth raw text of the chapter file (B37). */
export const rawLabel = (n: number) => `[raw ${n}]`;
const RAW_LABEL = /^\[raw(?:\s+(\d+))?\]$/i;
/** How a proposal names an epigraph (B57), which has no title: the nth epigraph of the chapter file (`[epigraph]` is the first). */
export const epigraphLabel = (n: number) => `[epigraph ${n}]`;
const EPIGRAPH_LABEL = /^\[epigraph(?:\s+(\d+))?\]$/i;
/** How a proposal names the text of a text without scenes (B61): the one block of text of the chapter file. */
export const TEXT_LABEL = "[text]";
const TEXT_LABEL_RE = /^\[text\]$/i;

/** The chapter of a file: that file, or the one of the same name without its rank. */
export function findChapter(chapters: ChapterLike[], file: string): { chapter: ChapterLike } | { reason: string } {
  const slug = slugOf(file);
  const chapter = chapters.find((c) => c.filename === file) ?? chapters.find((c) => c.filename && slugOf(c.filename) === slug);
  if (!chapter) return { reason: t("the chapter “{file}” no longer exists", { file }) };
  if (chapter.unloaded) return { reason: t("the chapter “{file}” is not loaded (online-only file)", { file }) };
  return { chapter };
}

/** The place of a change of a title (B37): the title of the scene, or of the chapter (`[chapter]`), as it was proposed. */
function locateTitle(chapters: ChapterLike[], change: Change, projectTitle: string | undefined): Located {
  if (change.title === "project") {
    // (the title of the project is not in a scene: the first scene stands for it, for the order and the badges)
    const first = chapters.find((c) => !c.unloaded && c.scenes.length)?.scenes[0];
    if (!first) return { ok: false, reason: t("the chapter has no scene") };
    if ((projectTitle ?? "") !== change.before) return { ok: false, reason: t("the title has changed since the proposal") };
    return { ok: true, place: { sceneId: first.id, block: -1, start: 0, end: 0, title: "project" } };
  }
  if (change.title === "chapter") {
    const found = findChapter(chapters, change.file);
    if (!("chapter" in found)) return { ok: false, reason: found.reason };
    const first = found.chapter.scenes[0];
    if (!first) return { ok: false, reason: t("the chapter has no scene") };
    if ((found.chapter.name ?? "") !== change.before) return { ok: false, reason: t("the title has changed since the proposal") };
    return { ok: true, place: { sceneId: first.id, block: -1, start: 0, end: 0, title: "chapter" } };
  }
  const found = findScene(chapters, change);
  if (!("scene" in found)) return { ok: false, reason: found.reason };
  if (found.scene.title !== change.before) return { ok: false, reason: t("the title has changed since the proposal") };
  return { ok: true, place: { sceneId: found.scene.id, block: -1, start: 0, end: 0, title: "scene" } };
}

/** The scene a proposal talks about: in the chapter of that file, with that title (the number tells apart scenes of the same title). */
export function findScene(chapters: ChapterLike[], change: Pick<Change, "file" | "scene"> & { by?: string }): { scene: SceneLike } | { reason: string } {
  const slug = slugOf(change.file);
  const chapter = chapters.find((c) => c.filename === change.file) ?? chapters.find((c) => c.filename && slugOf(c.filename) === slug);
  if (!chapter) return { reason: t("the chapter “{file}” no longer exists", { file: change.file }) };
  if (chapter.unloaded) return { reason: t("the chapter “{file}” is not loaded (online-only file)", { file: change.file }) };
  const raw = RAW_LABEL.exec(change.scene.trim());
  if (raw) {
    const texts = chapter.scenes.filter((x) => x.kind === "raw");
    const one = texts[raw[1] ? Number(raw[1]) - 1 : 0];
    return one ? { scene: one } : { reason: t("the raw text {n} no longer exists", { n: raw[1] ?? "1" }) };
  }
  const epigraph = EPIGRAPH_LABEL.exec(change.scene.trim());
  if (epigraph) {
    const one = chapter.scenes.filter((x) => x.kind === "epigraph")[epigraph[1] ? Number(epigraph[1]) - 1 : 0];
    return one ? { scene: one } : { reason: t("the epigraph {n} no longer exists", { n: epigraph[1] ?? "1" }) };
  }
  if (TEXT_LABEL_RE.test(change.scene.trim())) {
    const one = chapter.scenes.find((x) => x.kind === "body");
    return one ? { scene: one } : { reason: t("the text of “{file}” no longer exists", { file: change.file }) };
  }
  const { number, title } = parseSceneLabel(change.scene);
  const same = chapter.scenes.filter((s) => !isAsterism(s) && s.title === title);
  if (same.length === 1) return { scene: same[0] };
  if (!same.length) {
    // the title was changed (by a proposal that was accepted): the number of the scene, in that chapter, still tells which one it is;
    // the passage has to be found in it, once, all the same (see `locate`). Only for the changes of a Word document, whose
    // text is the one of the project: for Claude's, a scene that is gone is gone.
    if (number !== null && "by" in change && change.by) {
      let count = 0;
      for (const c of chapters)
        for (const s of c.scenes) {
          if (isAsterism(s)) continue;
          count++;
          if (c === chapter && count === number) return { scene: s };
        }
    }
    return { reason: t("the scene “{title}” no longer exists", { title }) };
  }
  // several scenes of that title: the running number of scenes in the novel tells them apart
  if (number !== null) {
    let count = 0;
    for (const c of chapters)
      for (const s of c.scenes) {
        if (isAsterism(s)) continue;
        count++;
        if (c === chapter && count === number && s.title === title) return { scene: s };
      }
  }
  return { reason: t("several scenes are called “{title}”", { title }) };
}

/** What stands for the call of a footnote in the text where a passage is looked for: a call is no text, and no passage may cross one. */
const CALL = String.fromCharCode(0xe000); // (a character of the private use area: it is in no text)

/** The text of a block as the reader sees it, with `CALL` where a footnote call stands. */
const textWithCalls = (markdown: string) =>
  parseInline(blockBody(markdown))
    .map((s) => (s.note ? CALL : s.br ? "\n" : s.text))
    .join("");

/** Where `needle` is found in the blocks: the block, the offset in the text without calls (the one a range means), and whether a call stands inside the passage to replace (the words around it may cross one). */
function hitsIn(blocks: string[], needle: string, lead: number, length: number): { block: number; at: number; crossesCall: boolean }[] {
  const out: { block: number; at: number; crossesCall: boolean }[] = [];
  blocks.forEach((paragraph, block) => {
    const marked = textWithCalls(paragraph);
    const plain = marked.replaceAll(CALL, "");
    // the offsets of the calls in the text without them: a call at offset k stands between the characters k - 1 and k
    const calls: number[] = [];
    let seen = 0;
    for (let i = 0; i < marked.length; i++) {
      if (marked[i] === CALL) calls.push(i - seen++);
    }
    for (let at = plain.indexOf(needle); at !== -1; at = plain.indexOf(needle, at + 1)) {
      out.push({ block, at, crossesCall: calls.some((k) => k > at + lead && k < at + lead + length) });
    }
  });
  return out;
}

/** The offsets (in the text without calls) at which the calls of a block stand, in reading order, with their labels. */
export function callsOf(markdown: string): { offset: number; label: string }[] {
  const out: { offset: number; label: string }[] = [];
  let offset = 0;
  for (const span of parseInline(blockBody(markdown))) {
    if (span.note) out.push({ offset, label: span.note });
    else offset += span.br ? 1 : span.text.length;
  }
  return out;
}

/** The place of the call to take out: the one that stands exactly between the words around it, found once in the scene (B41). */
function locateCallToRemove(scene: SceneLike, change: Change): Located {
  const needle = plainText(change.aroundBefore) + CALL + plainText(change.aroundAfter);
  if (needle === CALL) return { ok: false, reason: t("there is no text to find the place") };
  const lead = plainText(change.aroundBefore).length;
  const hits: Place[] = [];
  scene.paragraphs.forEach((paragraph, block) => {
    const marked = textWithCalls(paragraph);
    for (let at = marked.indexOf(needle); at !== -1; at = marked.indexOf(needle, at + 1)) {
      // which call it is: the one that stands after as many calls as there are in the text before it
      const k = [...marked.slice(0, at + lead)].filter((c) => c === CALL).length;
      const call = callsOf(paragraph)[k];
      if (call) hits.push({ sceneId: scene.id, block, start: call.offset, end: call.offset, call: call.label });
    }
  });
  if (hits.length === 1) return { ok: true, place: hits[0] };
  return { ok: false, reason: hits.length ? t("this passage appears several times in the scene") : t("the passage has changed since the proposal") };
}

/** The Markdown of a block with the call of a note put in at an offset of its text (B41). */
export function insertCall(markdown: string, offset: number, label: string): string {
  const doc = blocksToDoc([markdown]);
  const { node: block, pos: at } = textblocks(doc)[0];
  const from = at + 1 + positionIn(block, offset, false);
  const tr = EditorState.create({ doc }).tr.insert(from, schema.nodes.footnote_ref.create({ label }));
  return docToBlocks(tr.doc, { empty: false })[0] ?? markdown;
}

/**
 * How a scene is named in a proposal or a comment: its running number among the scenes of the novel, and its title (a raw text, which
 * has no title: its rank among the raw texts of its chapter file). Null when the scene is not in the chapters.
 */
export function sceneLabelOf(chapters: ChapterLike[], sceneId: string): { file: string; label: string } | null {
  let n = 0;
  for (const c of chapters) {
    let raws = 0;
    let epigraphs = 0;
    for (const s of c.scenes) {
      if (isAsterism(s)) continue;
      n++;
      if (s.kind === "raw") raws++;
      if (s.kind === "epigraph") epigraphs++;
      if (s.id === sceneId) {
        // (a raw text, an epigraph and the text of a text without scenes have no title: they are told by their rank, or by `[text]`)
        const label = s.kind === "raw" ? rawLabel(raws) : s.kind === "epigraph" ? epigraphLabel(epigraphs) : s.kind === "body" ? TEXT_LABEL : `-${n}- ${s.title}`;
        return { file: c.filename ?? "", label };
      }
    }
  }
  return null;
}

/**
 * Where a comment is anchored: the passage it is about, by the words around it (plain text, as the reader sees it). It is found
 * like the place of a proposal, once in the scene (or in the footnote it names), only a passage may cross the call of a note.
 */
export type Anchor = {
  file: string;
  scene: string;
  aroundBefore: string;
  text: string;
  aroundAfter: string;
  /** The label of the footnote the passage is in; without it, the passage is in the text of the scene. */
  note?: string;
  /** A comment on a title: of the scene, of the chapter of `file`, or of the project. Without a `text` it is about the whole title;
   * with one, about those words of the title (found by the words around them, as in the text). */
  title?: "scene" | "chapter" | "project";
  /** The paragraph it was in when the comment was made: it tells the same passage in two paragraphs apart. */
  paragraph?: number;
  /** A passage over several paragraphs: how many (two or more). Its `text` then holds them with `PARAGRAPH_BREAK` between;
   * `aroundBefore` is in the first one and `aroundAfter` in the last. */
  span?: number;
};

/** What stands between the paragraphs of a passage that runs over several. */
export const PARAGRAPH_BREAK = "\n\n";

/** The place of a comment on a title: the whole title (start and end are 0), or the words of the title that it is about. */
function inTitle(anchor: Anchor, title: string, base: Place): Located {
  if (!anchor.text) return { ok: true, place: base };
  const at = title.indexOf(anchor.aroundBefore + anchor.text + anchor.aroundAfter);
  if (at < 0) return { ok: false, reason: t("the words are no longer in the title") };
  const start = at + anchor.aroundBefore.length;
  return { ok: true, place: { ...base, start, end: start + anchor.text.length } };
}

/** A passage over `span` paragraphs: the words, with those around them, are looked for in each run of that many paragraphs. */
function locateSpan(sceneId: string, blocks: string[], anchor: Anchor, span: number): Located {
  const texts = blocks.map((b) => textWithCalls(b).replaceAll(CALL, ""));
  const needle = anchor.aroundBefore + anchor.text + anchor.aroundAfter;
  let hits: Place[] = [];
  for (let block = 0; block + span <= texts.length; block++) {
    const run = texts.slice(block, block + span);
    const joined = run.join(PARAGRAPH_BREAK);
    const lastAt = joined.length - run[span - 1].length; // (where the last paragraph starts)
    for (let at = joined.indexOf(needle); at !== -1; at = joined.indexOf(needle, at + 1)) {
      const start = at + anchor.aroundBefore.length;
      const to = start + anchor.text.length;
      // the passage starts in the first paragraph of the run and ends in the last one
      if (start <= run[0].length && to >= lastAt) hits.push({ sceneId, block, start, endBlock: block + span - 1, end: to - lastAt });
    }
  }
  if (hits.length > 1 && anchor.paragraph !== undefined) {
    const near = hits.filter((h) => h.block === anchor.paragraph);
    if (near.length === 1) hits = near;
  }
  if (hits.length !== 1) return { ok: false, reason: hits.length ? t("this passage appears several times in the scene") : t("the passage has changed since the comment") };
  return { ok: true, place: { ...hits[0], ...(anchor.note !== undefined ? { note: anchor.note } : {}) } };
}

/**
 * The place of the passage of a comment, or why it is not found any more (the comment is then an orphan: it is never lost).
 * `projectTitle`: the title of the project, which is not in the chapters (for a comment on a passage of it).
 */
export function locateAnchor(chapters: ChapterLike[], anchor: Anchor, projectTitle = ""): Located {
  if (anchor.title === "project") {
    const first = chapters.find((c) => !c.unloaded && c.scenes.length)?.scenes[0];
    return first ? inTitle(anchor, projectTitle, { sceneId: first.id, block: -1, start: 0, end: 0, title: "project" }) : { ok: false, reason: t("the chapter has no scene") };
  }
  if (anchor.title === "chapter") {
    const found = findChapter(chapters, anchor.file);
    if (!("chapter" in found)) return { ok: false, reason: found.reason };
    const first = found.chapter.scenes[0];
    return first ? inTitle(anchor, found.chapter.name ?? "", { sceneId: first.id, block: -1, start: 0, end: 0, title: "chapter" }) : { ok: false, reason: t("the chapter has no scene") };
  }
  // (a scene whose title was changed is still told by its number: the passage has to be found in it, once, all the same)
  const found = findScene(chapters, { file: anchor.file, scene: anchor.scene, by: "comment" });
  if (!("scene" in found)) return { ok: false, reason: found.reason };
  const { scene } = found;
  if (anchor.title === "scene") return inTitle(anchor, scene.title, { sceneId: scene.id, block: -1, start: 0, end: 0, title: "scene" });
  const blocks = anchor.note !== undefined ? scene.notes?.find((n) => n.label === anchor.note)?.paragraphs : scene.paragraphs;
  if (!blocks) return { ok: false, reason: t("the footnote no longer exists") };
  const needle = anchor.aroundBefore + anchor.text + anchor.aroundAfter;
  if (!needle) return { ok: false, reason: t("there is no text to find the place") };
  if (anchor.span !== undefined && anchor.span > 1) return locateSpan(scene.id, blocks, anchor, anchor.span);
  const lead = anchor.aroundBefore.length;
  let hits = hitsIn(blocks, needle, lead, anchor.text.length);
  if (hits.length > 1 && anchor.paragraph !== undefined) {
    const near = hits.filter((h) => h.block === anchor.paragraph);
    if (near.length === 1) hits = near;
  }
  // (a version that did not know of `span` writes the file without it: the breaks of the words still tell how many paragraphs there are)
  if (!hits.length && needle.includes(PARAGRAPH_BREAK)) return locateSpan(scene.id, blocks, anchor, needle.split(PARAGRAPH_BREAK).length);
  if (hits.length !== 1) return { ok: false, reason: hits.length ? t("this passage appears several times in the scene") : t("the passage has changed since the comment") };
  const h = hits[0];
  return { ok: true, place: { sceneId: scene.id, block: h.block, start: h.at + lead, end: h.at + lead + anchor.text.length, ...(anchor.note !== undefined ? { note: anchor.note } : {}) } };
}

/** The paragraphs of a change of whole paragraphs: separated by a blank line, an empty one written `&nbsp;`. */
export function blocksOf(text: string): string[] {
  if (!text) return [];
  return text.split(/\n[ \t]*\n/).map((b) => (b.trim() === "&nbsp;" ? "" : b));
}

/** What the reader sees of the paragraphs of a change of whole paragraphs, one after the other: for the panel. */
export const paragraphsText = (text: string): string => blocksOf(text).map((b) => blockText(b)).join("\n\n");

/** The place of a change of whole paragraphs in its scene: the paragraphs to replace, with the end of the one above and the start of the one below, found once. */
function locateParagraphs(scene: SceneLike, change: Change): Located {
  const before = blocksOf(change.before);
  const above = plainText(change.aroundBefore);
  const below = plainText(change.aroundAfter);
  if (!before.length && !above && !below) return { ok: false, reason: t("there is no text to find the place") };
  const blocks = scene.paragraphs;
  const texts = blocks.map((b) => blockText(b));
  const wanted = before.map((b) => blockText(b));
  const m = before.length;
  const hits: number[] = [];
  for (let s = 0; s + m <= blocks.length; s++) {
    if (wanted.some((w, i) => texts[s + i] !== w)) continue;
    // (no words given for the paragraph above or below: no condition; the other one, or the paragraphs, tell the place)
    if (above && !(s > 0 && texts[s - 1].endsWith(above))) continue;
    if (below && !(s + m < blocks.length && texts[s + m].startsWith(below))) continue;
    hits.push(s);
  }
  if (hits.length === 1) return { ok: true, place: { sceneId: scene.id, block: hits[0], start: 0, end: 0, count: m } };
  return { ok: false, reason: hits.length ? t("this passage appears several times in the scene") : t("the passage has changed since the proposal") };
}

/**
 * The place of the passage in its scene: the words around it, with it, found exactly once. The text of the scene and
 * the text of its footnotes are looked through together (B11). A passage that crosses the call of a note is refused:
 * the call would be lost.
 */
export function locate(chapters: ChapterLike[], change: Change, context: { projectTitle?: string } = {}): Located {
  if (change.title) return locateTitle(chapters, change, context.projectTitle);
  const found = findScene(chapters, change);
  if (!("scene" in found)) return { ok: false, reason: found.reason };
  const { scene } = found;
  if (change.paragraphs) return locateParagraphs(scene, change);
  if (change.call === "remove") return locateCallToRemove(scene, change);
  const needle = plainText(change.aroundBefore) + plainText(change.before) + plainText(change.aroundAfter);
  if (!needle) return { ok: false, reason: t("there is no text to find the place") };
  const lead = plainText(change.aroundBefore).length;
  const length = plainText(change.before).length;
  const note = (label: string | undefined) => (label === undefined ? {} : { note: label });
  const hits: (Place & { crossesCall: boolean })[] = [];
  for (const h of hitsIn(scene.paragraphs, needle, lead, length)) hits.push({ sceneId: scene.id, block: h.block, start: h.at + lead, end: h.at + lead + length, crossesCall: h.crossesCall });
  for (const n of scene.notes ?? [])
    for (const h of hitsIn(n.paragraphs, needle, lead, length)) hits.push({ sceneId: scene.id, block: h.block, start: h.at + lead, end: h.at + lead + length, crossesCall: h.crossesCall, ...note(n.label) });
  if (hits.length !== 1) return { ok: false, reason: hits.length ? t("this passage appears several times in the scene") : t("the passage has changed since the proposal") };
  const { crossesCall, ...place } = hits[0];
  if (crossesCall) return { ok: false, reason: t("this passage crosses the call of a footnote") };
  return { ok: true, place };
}

/** The nodes for the new text: the emphasis it is written with, or, when it has none, the emphasis around it. */
function nodesFor(afterMarkdown: string, inherited: readonly Mark[]) {
  const spans = parseInline(afterMarkdown);
  const marked = spans.some((s) => s.em || s.strong || s.sup || s.scream || s.small);
  return spans.flatMap((s) => {
    if (s.br) return [schema.nodes.hard_break.create()];
    if (!s.text) return [];
    const marks = marked ? [...(s.em ? [schema.marks.em.create()] : []), ...(s.strong ? [schema.marks.strong.create()] : []), ...(s.sup ? [schema.marks.sup.create()] : []), ...(s.scream ? [schema.marks.scream.create()] : []), ...(s.small ? [schema.marks.small.create({ level: s.small })] : [])] : [...inherited];
    return [schema.text(s.text, marks)];
  });
}

/** One block with a range of its text replaced (`after` is Markdown: *italique*, **gras**). An empty
 * result — the whole block was the deleted passage — is no block at all. */
export function replaceRange(markdown: string, start: number, end: number, afterMarkdown: string): string[] {
  const doc = blocksToDoc([markdown]);
  const { node: block, pos: at } = textblocks(doc)[0]; // (the paragraph, or the one of the item of a list)
  const from = at + 1 + positionIn(block, start, false);
  const to = at + 1 + positionIn(block, end, true);
  const inherited = from === to ? doc.resolve(from).marks() : (doc.resolve(from).nodeAfter?.marks ?? []);
  const nodes = nodesFor(afterMarkdown, inherited);
  let tr = EditorState.create({ doc }).tr;
  tr = nodes.length ? tr.replaceWith(from, to, Fragment.from(nodes)) : tr.delete(from, to);
  return docToBlocks(tr.doc, { empty: false });
}

/** The blocks of a scene once a proposal is accepted. */
export function applyChange(paragraphs: string[], place: Place, change: Pick<Change, "after">): string[] {
  const out = [...paragraphs];
  if (place.count !== undefined) {
    out.splice(place.block, place.count, ...blocksOf(change.after));
    return tidyEmpties(out);
  }
  out.splice(place.block, 1, ...replaceRange(paragraphs[place.block], place.start, place.end, change.after));
  return out;
}

// Structure operations as a plan (GUIDE.md, B4/B5): given the chapters as they
// are and an operation, works out what the project folder must become — which
// chapter files to write under which names, which to remove, which text goes to
// little-darlings — without touching the document or the disk. The caller
// applies the plan to the disk, and only if that worked, to the document.
import { t } from "$lib/i18n";
import { newId, type Chapter, type Scene } from "$lib/stores/document.svelte";
import { DEFAULT_TITLE } from "./markdown";
import type { Numbering } from "./styles";
import { serializeChapter } from "./serialize";
import { countScenes, excerpt, isAsterism, isEpigraph, isRaw } from "./scenes";
import { callLabels, noteLines, relabel, splitNotes } from "./notes";
import { blocksToLines } from "./paragraphs";

export type Op =
  | { kind: "insert-chapter"; target: string | null; where: "before" | "after" } // null target: at the end
  // Unnumbered chapters (B58): chapters that have a title and no number (a prologue, an interlude, an epilogue).
  | { kind: "insert-unnumbered"; target: string | null; where: "before" | "after" } // null target: at the end
  | { kind: "set-unnumbered"; id: string; on: boolean } // a chapter becomes an unnumbered chapter, or an unnumbered chapter a chapter
  // Parts (B62): a separator between chapters, with a number and a title that may be empty, and no text. It precedes the chapters it groups.
  | { kind: "insert-part"; target: string | null; where: "before" | "after" } // null target: at the end
  // Texts without scenes (B61): an unnumbered chapter whose text is written directly under its title (a foreword, a preface, acknowledgements).
  | { kind: "insert-sceneless"; target: string | null; where: "before" | "after" } // null target: at the end
  | { kind: "insert-scene"; target: string; where: "before" | "after" | "end" } // "end": target is a chapter
  | { kind: "delete"; id: string }
  | { kind: "move-chapter"; id: string; target: string; where: "before" | "after" }
  // Astérisme (Mise en forme): an asterism at the cursor. In the middle of a scene's text the scene is
  // cut in two there; at its start the asterism goes before it, at its end after it (with an empty scene
  // to carry on in only when nothing follows). `id` is the scene; `before` and `after` are its text on
  // each side of the cursor.
  | { kind: "insert-asterism"; id: string; before: string[]; after: string[] }
  // An asterism put before or after a scene, without touching any text (menu of the navigation).
  | { kind: "add-asterism"; target: string; where: "before" | "after" }
  | { kind: "copy-chapter"; id: string; target: string; where: "after" }
  | { kind: "copy-scene"; id: string; target: string; where: "after" | "into" }
  | { kind: "move-scene"; id: string; target: string; where: "before" | "after" | "into" } // "into": target is a chapter, the scene goes last
  // Raw texts (B27): text that is not in a chapter or a scene yet, without title or number.
  | { kind: "insert-raw"; target: string; where: "before" | "after" | "end" } // in a chapter: next to a scene, or at the end of a chapter (`target` is the chapter)
  | { kind: "insert-raw-chapter"; target: string | null; where: "before" | "after" } // between chapters (null target: at the end)
  // Epigraphs (B57): a short quotation without title or number, at the head of a chapter, or alone in a file before the first chapter (the head of the book).
  | { kind: "insert-epigraph"; target: string } // at the head of the chapter `target` (before its first scene)
  | { kind: "insert-epigraph-chapter"; target: string | null; where: "before" | "after" } // between chapters (null target: at the end)
  // A raw text cut at the cursor: what is before stays raw, what is after becomes a scene, or a chapter that takes the
  // rest of the chapter with it. `before` and `after` are the text on each side of the cursor (all of it in `after`
  // to turn a whole raw text into a scene or a chapter).
  | { kind: "split-raw"; id: string; before: string[]; after: string[]; into: "scene" | "chapter" };

export type PlannedChapter = {
  chapter: Chapter;
  scenes: Scene[];
  raw?: boolean; // a raw text outside any chapter (B27); it differs from `chapter.raw` when a raw text becomes a chapter
  unnumbered?: boolean; // an unnumbered chapter (B58); it differs from `chapter.unnumbered` when a chapter becomes one, or the other way round
  sceneless?: boolean; // a text without scenes (B61)
  part?: boolean; // a part (B62)
  name?: string; // the new title, when the operation sets one
  filename?: string; // undefined without a project (demo data)
  isNew?: boolean; // created by this operation: it has no file yet
  from?: string; // for a copy: the file whose name (without its number) the copy keeps
  /** Present when the chapter file is written: its text, and the version it was made from. */
  written?: { text: string; version: number };
};

export type Plan = {
  chapters: PlannedChapter[];
  write: { filename: string; text: string }[];
  remove: string[];
  archive: { name: string; text: string }[];
  removedIds: string[];
  /** Where the cursor goes afterwards: the new item, or what is next to the deleted one. */
  focusId: string | null;
  /** What a copy created (a chapter or a scene), for the message. */
  createdId?: string;
};

export type PlanContext = { numbering: Numbering; real: boolean; now: Date; /** the word of a part, written in its file ("Partie"): it follows the language of the text */ partWord?: string; /** the name a new chapter file gets (it follows the language of the text) */ slug?: string; /** the words of the names of the files kept in little-darlings (they follow the language of the text) */ words?: { chapter: string; scene: string; raw?: string; epigraph?: string } };

/** A copy of a chapter or a scene is told from the original by its title. */
export const COPY_SUFFIX = " (copie)";

const FILE = /^(\d+)([-_ ]*)(.*?)(\.md)$/i;
export const NEW_CHAPTER_SLUG = "untitled";

/** The file name of the chapter at `rank`: only the numeric prefix follows the
 * rank, the rest of the name is kept as it was (GUIDE.md, section 4). */
export function filenameFor(rank: number, width: number, old?: string, slug = NEW_CHAPTER_SLUG): string {
  const number = String(rank).padStart(width, "0");
  if (!old) return `${number}-${slug}.md`;
  const m = FILE.exec(old);
  return m ? `${number}${m[2]}${m[3]}${m[4]}` : `${number}-${old}`;
}

const pad2 = (n: number) => String(n).padStart(2, "0");
/** "03-10-2026 14-32": the date and time a text left the project (GUIDE.md, B5). */
export function stamp(d: Date): string {
  return `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()} ${pad2(d.getHours())}-${pad2(d.getMinutes())}`;
}

/** A title made safe to appear in a file name. */
export function fileSafe(title: string): string {
  const s = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, 80)
    .trim();
  return s || DEFAULT_TITLE;
}

export const sceneHasText = (s: Scene) =>
  s.paragraphs.some((p) => p.trim() !== "") || (s.notes ?? []).some((n) => n.paragraphs.some((p) => p.trim() !== ""));

/** Every footnote label used in the drafts: a copy takes labels that none of them has. */
const labelsIn = (drafts: PlannedChapter[]): string[] =>
  drafts.flatMap((d) => d.scenes.flatMap((s) => [...callLabels(s.paragraphs), ...(s.notes ?? []).map((n) => n.label)]));

const oneLine = (title: string) => title.replace(/\s*\n\s*/g, " ").trim() || DEFAULT_TITLE;

function unavailable(c: Chapter): string {
  return c.unloaded
    ? t("“{file}” is only available online: make it available on this device, then try again.", { file: c.filename ?? c.name })
    : t("“{file}” cannot be read (not UTF-8): it cannot be renumbered or deleted.", { file: c.filename ?? c.name });
}

/** The number a chapter has (raw texts between chapters are not chapters: they have none, and neither do the unnumbered chapters and the parts). */
function chapterNumberOf(chapters: Chapter[], chapter: Chapter): number {
  if (chapter.raw || chapter.unnumbered || chapter.part) return 0;
  return chapters.slice(0, chapters.indexOf(chapter) + 1).filter((c) => !c.raw && !c.unnumbered && !c.part).length;
}

/** The number a part has: its place among the parts (0 for what is not a part). */
function partNumberOf(chapters: Chapter[], chapter: Chapter): number {
  if (!chapter.part) return 0;
  return chapters.slice(0, chapters.indexOf(chapter) + 1).filter((c) => c.part).length;
}

function firstScene(chapters: Chapter[], chapterId: string): number {
  let n = 1;
  for (const c of chapters) {
    if (c.id === chapterId) break;
    n += countScenes(c.scenes);
  }
  return n;
}

/** What the operation would change nothing about (a drop where the item already is). */
export type Nothing = { noop: true };

/** An asterism that belongs before the first scene of a chapter goes at the end of the chapter before it
 * (between its last scene and this chapter), not between this chapter's title and its first scene. In the
 * first chapter, there is nothing before: it goes at the start. Returns why it cannot be done, if it cannot. */
function placeBeforeFirst(drafts: PlannedChapter[], draft: PlannedChapter, asterism: Scene): string | null {
  const before = drafts[drafts.indexOf(draft) - 1];
  if (!before) {
    draft.scenes = [asterism, ...draft.scenes];
    return null;
  }
  if (before.chapter.unloaded || before.chapter.note) return unavailable(before.chapter);
  if (before.scenes.length && isAsterism(before.scenes[before.scenes.length - 1])) return t("There is already an asterism here.");
  before.scenes = [...before.scenes, asterism];
  return null;
}

export function planStructure(chapters: Chapter[], op: Op, ctx: PlanContext): Plan | { error: string } | Nothing {
  const drafts: PlannedChapter[] = chapters.map((chapter) => ({ chapter, scenes: chapter.scenes, raw: chapter.raw === true, unnumbered: chapter.unnumbered === true, sceneless: chapter.sceneless === true, part: chapter.part === true, filename: chapter.filename }));
  const archive: Plan["archive"] = [];
  const removedIds: string[] = [];
  const remove: string[] = [];
  let focusId: string | null = null;
  let createdId: string | undefined;
  const when = stamp(ctx.now);

  if (op.kind === "insert-chapter") {
    // a new chapter comes with a default scene (it may later lose it and be empty)
    const scene: Scene = { id: newId("s"), title: DEFAULT_TITLE, paragraphs: [] };
    const chapter: Chapter = { id: newId("c"), name: DEFAULT_TITLE, unloaded: false, mounted: false, scenes: [scene], version: 0 };
    let at = drafts.length;
    if (op.target !== null) {
      const i = drafts.findIndex((d) => d.chapter.id === op.target);
      if (i < 0) return { error: t("Chapter not found.") };
      at = op.where === "after" ? i + 1 : i;
    }
    drafts.splice(at, 0, { chapter, scenes: chapter.scenes, isNew: true });
    focusId = scene.id;
  } else if (op.kind === "insert-unnumbered") {
    // an unnumbered chapter comes with a default scene too, and a title that is the default one: the author gives it its own
    const scene: Scene = { id: newId("s"), title: DEFAULT_TITLE, paragraphs: [] };
    const chapter: Chapter = { id: newId("c"), name: DEFAULT_TITLE, unnumbered: true, unloaded: false, mounted: false, scenes: [scene], version: 0 };
    let at = drafts.length;
    if (op.target !== null) {
      const i = drafts.findIndex((d) => d.chapter.id === op.target);
      if (i < 0) return { error: t("Chapter not found.") };
      at = op.where === "after" ? i + 1 : i;
    }
    drafts.splice(at, 0, { chapter, scenes: chapter.scenes, unnumbered: true, isNew: true });
    focusId = scene.id;
  } else if (op.kind === "insert-part") {
    // a part has no scene and no text: its number comes from its place, and its title may stay empty
    const chapter: Chapter = { id: newId("c"), name: "", part: true, unloaded: false, mounted: false, scenes: [], version: 0 };
    let at = drafts.length;
    if (op.target !== null) {
      const i = drafts.findIndex((d) => d.chapter.id === op.target);
      if (i < 0) return { error: t("Chapter not found.") };
      at = op.where === "after" ? i + 1 : i;
    }
    drafts.splice(at, 0, { chapter, scenes: chapter.scenes, part: true, isNew: true });
    focusId = chapter.id;
  } else if (op.kind === "insert-sceneless") {
    // a text without scenes comes with its one block of text (empty), and a title that is the default one: the author gives it its own
    const body: Scene = { id: newId("s"), kind: "body", title: "", paragraphs: [] };
    const chapter: Chapter = { id: newId("c"), name: DEFAULT_TITLE, unnumbered: true, sceneless: true, unloaded: false, mounted: false, scenes: [body], version: 0 };
    let at = drafts.length;
    if (op.target !== null) {
      const i = drafts.findIndex((d) => d.chapter.id === op.target);
      if (i < 0) return { error: t("Chapter not found.") };
      at = op.where === "after" ? i + 1 : i;
    }
    drafts.splice(at, 0, { chapter, scenes: chapter.scenes, unnumbered: true, sceneless: true, isNew: true });
    focusId = body.id;
  } else if (op.kind === "set-unnumbered") {
    const draft = drafts.find((d) => d.chapter.id === op.id);
    if (!draft) return { error: t("Chapter not found.") };
    if (draft.chapter.unloaded || draft.chapter.note) return { error: unavailable(draft.chapter) };
    if (draft.raw) return { error: t("A raw text or an epigraph is not a chapter.") };
    if (draft.sceneless) return { error: t("A text without scenes cannot become a chapter: make a chapter and move the text into its scene.") };
    if (draft.part) return { error: t("A part is not a chapter.") };
    if ((draft.unnumbered === true) === op.on) return { noop: true };
    draft.unnumbered = op.on;
  } else if (op.kind === "insert-scene") {
    const byChapter = op.where === "end";
    const draft = drafts.find((d) => (byChapter ? d.chapter.id === op.target : d.scenes.some((s) => s.id === op.target)));
    if (!draft) return { error: t("Place not found.") };
    if (draft.chapter.unloaded || draft.chapter.note) return { error: unavailable(draft.chapter) };
    if (draft.raw) return { error: t("Start with a chapter: a scene cannot be outside a chapter.") };
    if (draft.sceneless) return { error: t("A text without scenes has no scenes.") };
    if (draft.part) return { error: t("A part has no text.") };
    const scene: Scene = { id: newId("s"), title: DEFAULT_TITLE, paragraphs: [] };
    const scenes = draft.scenes.slice();
    const at = byChapter ? scenes.length : scenes.findIndex((s) => s.id === op.target) + (op.where === "after" ? 1 : 0);
    scenes.splice(at, 0, scene);
    draft.scenes = scenes;
    focusId = scene.id;
  } else if (op.kind === "add-asterism") {
    const draft = drafts.find((d) => d.scenes.some((s) => s.id === op.target));
    if (!draft) return { error: t("Place not found.") };
    if (draft.chapter.unloaded || draft.chapter.note) return { error: unavailable(draft.chapter) };
    if (draft.raw || draft.sceneless) return { error: t("An asterism needs a chapter.") };
    const asterism: Scene = { id: newId("s"), kind: "asterism", title: "*", paragraphs: [] };
    const scenes = draft.scenes.slice();
    const at = scenes.findIndex((s) => s.id === op.target) + (op.where === "after" ? 1 : 0);
    // two asterisms side by side would mean nothing
    if ((scenes[at - 1] && isAsterism(scenes[at - 1])) || (scenes[at] && isAsterism(scenes[at]))) return { error: t("There is already an asterism here.") };
    if (at === 0 && drafts.indexOf(draft) > 0) {
      // before the first scene of a chapter: at the end of the chapter before, not between this chapter's title and its first scene
      const why = placeBeforeFirst(drafts, draft, asterism);
      if (why) return { error: why };
    } else {
      scenes.splice(at, 0, asterism);
      draft.scenes = scenes;
    }
    focusId = asterism.id;
  } else if (op.kind === "insert-asterism") {
    const draft = drafts.find((d) => d.scenes.some((s) => s.id === op.id));
    if (!draft) return { error: t("Scene not found.") };
    if (draft.chapter.unloaded || draft.chapter.note) return { error: unavailable(draft.chapter) };
    if (draft.raw || draft.sceneless) return { error: t("An asterism needs a chapter.") };
    const k = draft.scenes.findIndex((s) => s.id === op.id);
    const scene = draft.scenes[k];
    if (isAsterism(scene)) return { error: t("Put the cursor in the text of a scene.") };
    if (isEpigraph(scene)) return { error: t("An asterism cannot be put in an epigraph.") };
    const previous = draft.scenes[k - 1];
    const following = draft.scenes[k + 1];
    const star = (): Scene => ({ id: newId("s"), kind: "asterism", title: "*", paragraphs: [] });
    const atStart = op.before.length === 0 && op.after.length > 0;
    const atEnd = op.after.length === 0; // (an empty scene counts as its end)
    if (atStart) {
      // at the very start of a scene: the asterism goes just before it, no empty scene is left behind
      if (previous && isAsterism(previous)) return { error: t("There is already an asterism here.") };
      if (k === 0) {
        const why = placeBeforeFirst(drafts, draft, star());
        if (why) return { error: why };
      }
      if (k > 0) draft.scenes = [...draft.scenes.slice(0, k), star(), ...draft.scenes.slice(k)];
      focusId = scene.id;
    } else if (atEnd) {
      if (following && isAsterism(following)) return { error: t("There is already an asterism here.") };
      if (following) {
        // at the end of a scene that another scene follows: just the asterism, no new scene
        draft.scenes = [...draft.scenes.slice(0, k + 1), star(), ...draft.scenes.slice(k + 1)];
        focusId = following.id;
      } else {
        // at the end of the last scene: nothing follows, so an empty scene is made to carry on writing in
        const next: Scene = isRaw(scene) ? { id: newId("s"), kind: "raw", title: "", paragraphs: [] } : { id: newId("s"), title: DEFAULT_TITLE, paragraphs: [] };
        draft.scenes = [...draft.scenes, star(), next];
        focusId = next.id;
      }
    } else {
      // in the middle of the text: the scene is cut in two with the asterism between. The first
      // part keeps the scene (title, identity); its editor starts again from the new text
      const { head: headNotes, tail: nextNotes } = splitNotes(scene.notes, op.before, op.after);
      const head: Scene = { ...scene, paragraphs: op.before, notes: headNotes, rev: (scene.rev ?? 0) + 1 };
      const next: Scene = isRaw(scene)
        ? { id: newId("s"), kind: "raw", title: "", paragraphs: op.after, notes: nextNotes }
        : { id: newId("s"), title: DEFAULT_TITLE, paragraphs: op.after, notes: nextNotes };
      draft.scenes = [...draft.scenes.slice(0, k), head, star(), next, ...draft.scenes.slice(k + 1)];
      focusId = next.id;
    }
  } else if (op.kind === "insert-raw") {
    const byChapter = op.where === "end";
    const draft = drafts.find((d) => (byChapter ? d.chapter.id === op.target : d.scenes.some((s) => s.id === op.target)));
    if (!draft) return { error: t("Place not found.") };
    if (draft.chapter.unloaded || draft.chapter.note) return { error: unavailable(draft.chapter) };
    if (draft.raw) return { error: t("A raw text cannot be put inside another.") };
    if (draft.sceneless) return { error: t("A text without scenes has no scenes.") };
    if (draft.part) return { error: t("A part has no text.") };
    const raw: Scene = { id: newId("s"), kind: "raw", title: "", paragraphs: [] };
    const scenes = draft.scenes.slice();
    const at = byChapter ? scenes.length : scenes.findIndex((s) => s.id === op.target) + (op.where === "after" ? 1 : 0);
    scenes.splice(at, 0, raw);
    draft.scenes = scenes;
    focusId = raw.id;
  } else if (op.kind === "insert-epigraph") {
    const draft = drafts.find((d) => d.chapter.id === op.target);
    if (!draft) return { error: t("Chapter not found.") };
    if (draft.chapter.unloaded || draft.chapter.note) return { error: unavailable(draft.chapter) };
    if (draft.raw || draft.sceneless || draft.part) return { error: t("An epigraph needs a chapter.") };
    if (draft.scenes[0] && isEpigraph(draft.scenes[0])) return { error: t("There is already an epigraph here.") };
    const epigraph: Scene = { id: newId("s"), kind: "epigraph", title: "", paragraphs: [] };
    draft.scenes = [epigraph, ...draft.scenes];
    focusId = epigraph.id;
  } else if (op.kind === "insert-epigraph-chapter") {
    // the epigraph of the book (or one between two chapters) has a file of its own, and no chapter title
    const epigraph: Scene = { id: newId("s"), kind: "epigraph", title: "", paragraphs: [] };
    const chapter: Chapter = { id: newId("c"), name: DEFAULT_TITLE, raw: true, unloaded: false, mounted: false, scenes: [epigraph], version: 0 };
    let at = drafts.length;
    if (op.target !== null) {
      const i = drafts.findIndex((d) => d.chapter.id === op.target);
      if (i < 0) return { error: t("Chapter not found.") };
      at = op.where === "after" ? i + 1 : i;
    }
    const next = drafts[at - 1];
    const following = drafts[at];
    if ([next, following].some((d) => d?.raw && d.scenes[0] && isEpigraph(d.scenes[0]))) return { error: t("There is already an epigraph here.") };
    drafts.splice(at, 0, { chapter, scenes: chapter.scenes, raw: true, isNew: true });
    focusId = epigraph.id;
  } else if (op.kind === "insert-raw-chapter") {
    // a raw text between two chapters has a file of its own, and no chapter title
    const raw: Scene = { id: newId("s"), kind: "raw", title: "", paragraphs: [] };
    const chapter: Chapter = { id: newId("c"), name: DEFAULT_TITLE, raw: true, unloaded: false, mounted: false, scenes: [raw], version: 0 };
    let at = drafts.length;
    if (op.target !== null) {
      const i = drafts.findIndex((d) => d.chapter.id === op.target);
      if (i < 0) return { error: t("Chapter not found.") };
      at = op.where === "after" ? i + 1 : i;
    }
    drafts.splice(at, 0, { chapter, scenes: chapter.scenes, raw: true, isNew: true });
    focusId = raw.id;
  } else if (op.kind === "split-raw") {
    const draft = drafts.find((d) => d.scenes.some((s) => s.id === op.id));
    if (!draft) return { error: t("Scene not found.") };
    if (draft.chapter.unloaded || draft.chapter.note) return { error: unavailable(draft.chapter) };
    const k = draft.scenes.findIndex((s) => s.id === op.id);
    const raw = draft.scenes[k];
    if (!isRaw(raw)) return { error: t("Put the cursor in a raw text.") };
    const { head: headNotes, tail: tailNotes } = splitNotes(raw.notes, op.before, op.after);
    const keepHead = op.before.length > 0; // nothing before the cut: the raw text itself is what changes
    const head: Scene = { ...raw, paragraphs: op.before, notes: headNotes, rev: (raw.rev ?? 0) + 1 };
    const tailRaw = (): Scene => ({ id: newId("s"), kind: "raw", title: "", paragraphs: op.after, notes: tailNotes });
    if (op.into === "scene") {
      if (draft.raw) return { error: t("Start with a chapter: a scene cannot be outside a chapter.") };
      const scene: Scene = { id: newId("s"), title: DEFAULT_TITLE, paragraphs: op.after, notes: tailNotes };
      draft.scenes = [...draft.scenes.slice(0, k), ...(keepHead ? [head] : []), scene, ...draft.scenes.slice(k + 1)];
      focusId = scene.id;
    } else if (draft.raw) {
      if (keepHead) {
        const tail = tailRaw();
        const chapter: Chapter = { id: newId("c"), name: DEFAULT_TITLE, unloaded: false, mounted: false, scenes: [tail], version: 0 };
        draft.scenes = [head];
        drafts.splice(drafts.indexOf(draft) + 1, 0, { chapter, scenes: chapter.scenes, isNew: true });
        focusId = tail.id;
      } else {
        // the whole raw text becomes a chapter, in the same file: it keeps its raw text, now inside the chapter
        draft.raw = false;
        draft.name = DEFAULT_TITLE;
        draft.scenes = [{ ...head, paragraphs: op.after, notes: tailNotes }];
        focusId = raw.id;
      }
    } else {
      // a new chapter starts at the cut: it takes the text after it, and the rest of the chapter with it
      const rest = draft.scenes.slice(k + 1);
      const tail = op.after.length ? [tailRaw()] : [];
      const chapter: Chapter = { id: newId("c"), name: DEFAULT_TITLE, unloaded: false, mounted: false, scenes: [...tail, ...rest], version: 0 };
      draft.scenes = [...draft.scenes.slice(0, k), ...(keepHead ? [head] : [])];
      drafts.splice(drafts.indexOf(draft) + 1, 0, { chapter, scenes: chapter.scenes, isNew: true });
      focusId = chapter.scenes[0]?.id ?? chapter.id;
    }
  } else if (op.kind === "copy-chapter") {
    const src = drafts.find((d) => d.chapter.id === op.id);
    const at = drafts.findIndex((d) => d.chapter.id === op.target);
    if (!src || at < 0) return { error: t("Chapter not found.") };
    if (src.chapter.unloaded || src.chapter.note) return { error: unavailable(src.chapter) };
    const taken = labelsIn(drafts);
    const scenes = src.scenes.map((s): Scene => {
      const text = relabel(s.paragraphs, s.notes, taken);
      taken.push(...callLabels(text.paragraphs), ...text.notes.map((n) => n.label));
      return { id: newId("s"), kind: s.kind, title: s.title, paragraphs: text.paragraphs, notes: text.notes };
    });
    const raw = src.raw === true;
    const free = src.unnumbered === true;
    const bare = src.sceneless === true;
    const isPart = src.part === true;
    const chapter: Chapter = { id: newId("c"), name: raw || isPart ? src.chapter.name : `${src.chapter.name}${COPY_SUFFIX}`, raw: raw || undefined, unnumbered: free || undefined, sceneless: bare || undefined, part: isPart || undefined, unloaded: false, mounted: false, scenes, version: 0 };
    drafts.splice(at + 1, 0, { chapter, scenes, raw, unnumbered: free, sceneless: bare, part: isPart, isNew: true, from: src.chapter.filename });
    createdId = chapter.id;
  } else if (op.kind === "copy-scene") {
    const src = drafts.find((d) => d.scenes.some((s) => s.id === op.id));
    const dest = drafts.find((d) => (op.where === "into" ? d.chapter.id === op.target : d.scenes.some((s) => s.id === op.target)));
    if (!src || !dest) return { error: t("Place not found.") };
    for (const { chapter } of [src, dest]) if (chapter.unloaded || chapter.note) return { error: unavailable(chapter) };
    if (dest.raw) return { error: t("Start with a chapter: a scene cannot be outside a chapter.") };
    if (dest.sceneless || src.sceneless) return { error: t("A text without scenes has no scenes.") };
    if (dest.part) return { error: t("A part has no text.") };
    const original = src.scenes.find((s) => s.id === op.id)!;
    const text = relabel(original.paragraphs, original.notes, labelsIn(drafts)); // the copy has labels of its own
    const copy: Scene = {
      id: newId("s"),
      kind: original.kind,
      title: original.kind ? original.title : `${original.title}${COPY_SUFFIX}`, // (an asterism and a raw text have no title to tell a copy by)
      paragraphs: text.paragraphs,
      notes: text.notes
    };
    const list = dest.scenes.slice();
    list.splice(op.where === "into" ? list.length : list.findIndex((s) => s.id === op.target) + 1, 0, copy);
    dest.scenes = list;
    createdId = copy.id;
  } else if (op.kind === "move-chapter") {
    const from = drafts.findIndex((d) => d.chapter.id === op.id);
    if (from < 0 || !drafts.some((d) => d.chapter.id === op.target)) return { error: t("Chapter not found.") };
    if (op.id === op.target) return { noop: true };
    const { chapter } = drafts[from];
    if (chapter.unloaded || chapter.note) return { error: unavailable(chapter) };
    const [moved] = drafts.splice(from, 1);
    drafts.splice(drafts.findIndex((d) => d.chapter.id === op.target) + (op.where === "after" ? 1 : 0), 0, moved);
    if (drafts.every((d, i) => d.chapter === chapters[i])) return { noop: true };
  } else if (op.kind === "move-scene") {
    const src = drafts.find((d) => d.scenes.some((s) => s.id === op.id));
    const dest = drafts.find((d) => (op.where === "into" ? d.chapter.id === op.target : d.scenes.some((s) => s.id === op.target)));
    if (!src || !dest) return { error: t("Place not found.") };
    if (op.where !== "into" && op.id === op.target) return { noop: true };
    if (dest.raw) return { error: t("Start with a chapter: a scene cannot be outside a chapter.") };
    if (dest.sceneless || src.sceneless) return { error: t("A text without scenes has no scenes.") };
    if (dest.part) return { error: t("A part has no text.") };
    for (const { chapter } of [src, dest]) if (chapter.unloaded || chapter.note) return { error: unavailable(chapter) };
    const scene = src.scenes.find((s) => s.id === op.id)!;
    src.scenes = src.scenes.filter((s) => s !== scene); // when both are the same chapter, `dest` sees this too
    const list = dest.scenes.slice();
    list.splice(op.where === "into" ? list.length : list.findIndex((s) => s.id === op.target) + (op.where === "after" ? 1 : 0), 0, scene);
    dest.scenes = list;
    const unchanged = src === dest && list.length === src.chapter.scenes.length && list.every((s, i) => s === src.chapter.scenes[i]);
    if (unchanged) return { noop: true };
  } else {
    // (a raw text outside any chapter, or a text without scenes, is deleted whole, by its scene or by its chapter)
    const chapterIdx = drafts.findIndex((d) => d.chapter.id === op.id || ((d.raw || d.sceneless) && d.scenes.some((s) => s.id === op.id)));
    if (chapterIdx >= 0) {
      const { chapter } = drafts[chapterIdx];
      if (chapter.unloaded || chapter.note) return { error: unavailable(chapter) };
      if (chapter.filename) {
        remove.push(chapter.filename);
        if (ctx.real && chapter.scenes.some(sceneHasText)) {
          const text = chapter.savedText ?? serializeChapter(chapter, ctx.numbering, chapterNumberOf(chapters, chapter), firstScene(chapters, chapter.id));
          const word = chapter.raw ? (isEpigraph(chapter.scenes[0] ?? {}) ? (ctx.words?.epigraph ?? "épigraphe") : (ctx.words?.raw ?? "texte brut")) : (ctx.words?.chapter ?? "chapitre");
          archive.push({ name: `${when} - ${word} - ${chapter.filename}`, text });
        }
      }
      removedIds.push(chapter.id, ...chapter.scenes.map((s) => s.id));
      drafts.splice(chapterIdx, 1);
      // the cursor goes to the chapter that took its place, or the one before; one that cannot be opened (online only) will not do
      const near = [...drafts.slice(chapterIdx), ...drafts.slice(0, chapterIdx).reverse()].find((d) => !d.chapter.unloaded);
      focusId = near?.chapter.id ?? null;
    } else {
      const draft = drafts.find((d) => d.scenes.some((s) => s.id === op.id));
      if (!draft) return { error: t("Item not found.") };
      const at = draft.scenes.findIndex((s) => s.id === op.id);
      const scene = draft.scenes[at];
      if (ctx.real && sceneHasText(scene)) {
        const body = blocksToLines(scene.paragraphs).join("\n").replace(/\n+$/, "");
        const notes = noteLines(scene.notes).join("\n");
        const raw = isRaw(scene) || isEpigraph(scene); // a raw text or an epigraph has no title: it is told by its first words, and written without a heading
        const word = isEpigraph(scene) ? (ctx.words?.epigraph ?? "épigraphe") : (ctx.words?.raw ?? "texte brut");
        archive.push({
          name: raw ? `${when} - ${word} - ${fileSafe(excerpt(scene.paragraphs, 40))}.md` : `${when} - ${ctx.words?.scene ?? "scène"} - ${fileSafe(scene.title)}.md`,
          text: (raw ? "" : `## ${oneLine(scene.title)}\n\n`) + `${body}\n` + (notes ? `\n${notes}`.replace(/\n+$/, "\n") : "")
        });
      }
      removedIds.push(scene.id);
      const scenes = draft.scenes.slice();
      scenes.splice(at, 1);
      draft.scenes = scenes;
      focusId = (scenes[at] ?? scenes[at - 1])?.id ?? draft.chapter.id;
    }
  }

  const write: Plan["write"] = [];
  if (ctx.real) {
    // every file takes the number of its rank; the width only ever grows
    const width = Math.max(2, String(drafts.length).length, ...chapters.map((c) => FILE.exec(c.filename ?? "")?.[1].length ?? 0));
    let first = 1;
    let chapterNumber = 0;
    let partNumber = 0;
    for (const [i, d] of drafts.entries()) {
      const old = d.chapter;
      const rank = i + 1; // the number of the file: every file counts, a raw text between chapters has one too
      const raw = d.raw === true;
      const free = d.unnumbered === true && !raw; // an unnumbered chapter (B58) has no number
      const bare = d.sceneless === true && !raw; // a text without scenes (B61)
      const isPart = d.part === true && !raw && !free && !bare; // a part (B62): its own numbers
      if (isPart) partNumber++;
      if (!raw && !free && !isPart) chapterNumber++; // the number of the chapter: raw texts between chapters are not chapters, and neither are the unnumbered chapters and the parts
      d.filename = filenameFor(rank, width, d.from ?? old.filename, ctx.slug);
      const isNew = d.isNew === true;
      const renamed = !isNew && d.filename !== old.filename;
      // the numbers written inside the file follow the chapter's and its scenes' places
      const shifted = !isNew && (chapterNumberOf(chapters, old) !== (raw || free || isPart ? 0 : chapterNumber) || partNumberOf(chapters, old) !== (isPart ? partNumber : 0) || firstScene(chapters, old.id) !== first);
      // (a raw text turned into a chapter changes the file without changing its scenes)
      const edited = d.scenes !== old.scenes || raw !== (old.raw === true) || free !== (old.unnumbered === true) || bare !== (old.sceneless === true) || isPart !== (old.part === true) || (d.name !== undefined && d.name !== old.name);
      if (renamed && (old.unloaded || old.note)) return { error: unavailable(old) };
      if (!old.unloaded && !old.note && (isNew || renamed || shifted || edited)) {
        const text = serializeChapter({ name: d.name ?? old.name, scenes: d.scenes, raw, unnumbered: free, sceneless: bare, part: isPart }, ctx.numbering, chapterNumber, first, { number: partNumber, word: ctx.partWord ?? "Partie" });
        if (isNew || renamed || text !== old.savedText) {
          d.written = { text, version: old.version ?? 0 };
          write.push({ filename: d.filename, text });
        }
        if (renamed && old.filename) remove.push(old.filename);
      }
      first += countScenes(d.scenes);
    }
  }

  return { chapters: drafts, write, remove, archive, removedIds, focusId, createdId };
}

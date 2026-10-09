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
import { countScenes, isAsterism } from "./scenes";
import { callLabels, noteLines, relabel, splitNotes } from "./notes";
import { blockLine } from "./paragraphs";

export type Op =
  | { kind: "insert-chapter"; target: string | null; where: "before" | "after" } // null target: at the end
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
  | { kind: "move-scene"; id: string; target: string; where: "before" | "after" | "into" }; // "into": target is a chapter, the scene goes last

export type PlannedChapter = {
  chapter: Chapter;
  scenes: Scene[];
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

export type PlanContext = { numbering: Numbering; real: boolean; now: Date; /** the name a new chapter file gets (it follows the language of the text) */ slug?: string; /** the words of the names of the files kept in little-darlings (they follow the language of the text) */ words?: { chapter: string; scene: string } };

/** A copy of a chapter or a scene is told from the original by its title. */
export const COPY_SUFFIX = " (copie)";

const FILE = /^(\d+)([-_ ]*)(.*?)(\.md)$/i;
export const NEW_CHAPTER_SLUG = "sans-titre";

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
  const drafts: PlannedChapter[] = chapters.map((chapter) => ({ chapter, scenes: chapter.scenes, filename: chapter.filename }));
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
  } else if (op.kind === "insert-scene") {
    const byChapter = op.where === "end";
    const draft = drafts.find((d) => (byChapter ? d.chapter.id === op.target : d.scenes.some((s) => s.id === op.target)));
    if (!draft) return { error: t("Place not found.") };
    if (draft.chapter.unloaded || draft.chapter.note) return { error: unavailable(draft.chapter) };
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
    const k = draft.scenes.findIndex((s) => s.id === op.id);
    const scene = draft.scenes[k];
    if (isAsterism(scene)) return { error: t("Put the cursor in the text of a scene.") };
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
        const next: Scene = { id: newId("s"), title: DEFAULT_TITLE, paragraphs: [] };
        draft.scenes = [...draft.scenes, star(), next];
        focusId = next.id;
      }
    } else {
      // in the middle of the text: the scene is cut in two with the asterism between. The first
      // part keeps the scene (title, identity); its editor starts again from the new text
      const { head: headNotes, tail: nextNotes } = splitNotes(scene.notes, op.before, op.after);
      const head: Scene = { ...scene, paragraphs: op.before, notes: headNotes, rev: (scene.rev ?? 0) + 1 };
      const next: Scene = { id: newId("s"), title: DEFAULT_TITLE, paragraphs: op.after, notes: nextNotes };
      draft.scenes = [...draft.scenes.slice(0, k), head, star(), next, ...draft.scenes.slice(k + 1)];
      focusId = next.id;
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
    const chapter: Chapter = { id: newId("c"), name: `${src.chapter.name}${COPY_SUFFIX}`, unloaded: false, mounted: false, scenes, version: 0 };
    drafts.splice(at + 1, 0, { chapter, scenes, isNew: true, from: src.chapter.filename });
    createdId = chapter.id;
  } else if (op.kind === "copy-scene") {
    const src = drafts.find((d) => d.scenes.some((s) => s.id === op.id));
    const dest = drafts.find((d) => (op.where === "into" ? d.chapter.id === op.target : d.scenes.some((s) => s.id === op.target)));
    if (!src || !dest) return { error: t("Place not found.") };
    for (const { chapter } of [src, dest]) if (chapter.unloaded || chapter.note) return { error: unavailable(chapter) };
    const original = src.scenes.find((s) => s.id === op.id)!;
    const text = relabel(original.paragraphs, original.notes, labelsIn(drafts)); // the copy has labels of its own
    const copy: Scene = {
      id: newId("s"),
      kind: original.kind,
      title: isAsterism(original) ? original.title : `${original.title}${COPY_SUFFIX}`,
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
    for (const { chapter } of [src, dest]) if (chapter.unloaded || chapter.note) return { error: unavailable(chapter) };
    const scene = src.scenes.find((s) => s.id === op.id)!;
    src.scenes = src.scenes.filter((s) => s !== scene); // when both are the same chapter, `dest` sees this too
    const list = dest.scenes.slice();
    list.splice(op.where === "into" ? list.length : list.findIndex((s) => s.id === op.target) + (op.where === "after" ? 1 : 0), 0, scene);
    dest.scenes = list;
    const unchanged = src === dest && list.length === src.chapter.scenes.length && list.every((s, i) => s === src.chapter.scenes[i]);
    if (unchanged) return { noop: true };
  } else {
    const chapterIdx = drafts.findIndex((d) => d.chapter.id === op.id);
    if (chapterIdx >= 0) {
      const { chapter } = drafts[chapterIdx];
      if (chapter.unloaded || chapter.note) return { error: unavailable(chapter) };
      if (chapter.filename) {
        remove.push(chapter.filename);
        if (ctx.real && chapter.scenes.some(sceneHasText)) {
          const text = chapter.savedText ?? serializeChapter(chapter, ctx.numbering, chapterIdx + 1, firstScene(chapters, chapter.id));
          archive.push({ name: `${when} - ${ctx.words?.chapter ?? "chapitre"} - ${chapter.filename}`, text });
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
        const body = scene.paragraphs.map(blockLine).join("\n\n");
        const notes = noteLines(scene.notes).join("\n");
        archive.push({
          name: `${when} - ${ctx.words?.scene ?? "scène"} - ${fileSafe(scene.title)}.md`,
          text: `## ${oneLine(scene.title)}\n\n${body}\n` + (notes ? `\n${notes}`.replace(/\n+$/, "\n") : "")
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
    for (const [i, d] of drafts.entries()) {
      const old = d.chapter;
      const rank = i + 1;
      d.filename = filenameFor(rank, width, d.from ?? old.filename, ctx.slug);
      const isNew = d.isNew === true;
      const renamed = !isNew && d.filename !== old.filename;
      // the numbers written inside the file follow the chapter's and its scenes' places
      const shifted = !isNew && (chapters.indexOf(old) + 1 !== rank || firstScene(chapters, old.id) !== first);
      const edited = d.scenes !== old.scenes;
      if (renamed && (old.unloaded || old.note)) return { error: unavailable(old) };
      if (!old.unloaded && !old.note && (isNew || renamed || shifted || edited)) {
        const text = serializeChapter({ name: old.name, scenes: d.scenes }, ctx.numbering, rank, first);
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

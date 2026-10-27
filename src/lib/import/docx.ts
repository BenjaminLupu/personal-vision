// Importing a Word document (BACKLOG.md, B28): from the paragraphs that the backend reads in a `.docx` — each with the
// names of its styles and its text — to the files of a new project. Pure: it takes the model and says what the files
// hold; the session writes them. A new project is always made; nothing existing is touched.
//
// What a paragraph is comes from its style: the title of the book, a chapter, a scene, an asterism, or text. The
// default (no file of correspondence) is Word's own: "Title", "Heading 1" is a chapter, "Heading 2" a scene, the
// other headings are text. A style based on one of these counts as it (a "Prologue" made from "Heading 2" is a scene).
// What is not in a chapter or a scene is a raw text (B27), to be put in order afterwards.
import { runsToMarkdown } from "$lib/editor/convert";
import { ellipsize } from "$lib/editor/accents";
import { DEFAULT_EPIGRAPH_STYLES, DEFAULT_PART_STYLES, DEFAULT_SCENELESS_STYLES, DEFAULT_UNNUMBERED_STYLES, DEFAULT_STYLE_MAP, canonicalStyle, type StyleMap } from "./styleMap";
import type { ImportReport } from "./report";
import { DEFAULT_TITLE } from "$lib/project/markdown";
import { serializeProjectMeta, type TextLanguage } from "$lib/project/meta";
import { LIST_MARK, isListItem, tidyEmpties } from "$lib/project/paragraphs";
import type { Note } from "$lib/project/notes";
import { filenameFor } from "$lib/project/plan";
import { countScenes } from "$lib/project/scenes";
import { serializeChapter } from "$lib/project/serialize";
import { newChapterSlug, numberingFor, partWord, stylesFor } from "$lib/project/styles";

/** A piece of text, or (`note`) the call of a note whose paragraphs are in `DocxModel.notes` under that key. */
export type DocxRun = { text: string; em: boolean; strong: boolean; sup?: boolean; scream?: boolean; small?: number; note?: string; rev?: DocxRev };
/** A tracked change of review mode: the run was inserted (`ins`) or deleted (`del`) by `author`, on `date`. Only when the revisions are read. */
export type DocxRev = { kind: "ins" | "del"; author: string; date: string };
/** `bullet`: the paragraph is an item of a list of bullets. `mark_rev`: the mark that ends the paragraph was inserted or deleted (paragraphs split, merged or added). */
export type DocxPara = { styles: string[]; runs: DocxRun[]; bullet?: boolean; mark_rev?: "ins" | "del"; mark_by?: string; mark_at?: string; comments?: DocxCommentMark[] };
/** The start or the end of the range of a comment, in a paragraph: `at` counts the text of all its runs (the inserted ones too). */
export type DocxCommentMark = { id: string; end: boolean; at: number };
/** A comment of the margin: `parent` is the comment it answers; `done`, its thread is resolved. */
export type DocxComment = { id: string; author: string; date: string; text: string; parent?: string; done: boolean };
export type DocxModel = {
  language: string | null;
  paragraphs: DocxPara[];
  /** The footnotes and the endnotes, by key. */
  notes: Record<string, DocxPara[]>;
  styles: { name: string; count: number }[];
  /** The comments of the margin (B32); not there in a model built by hand. */
  comments?: DocxComment[];
  ignored: {
    images: number;
    tables: number;
    list_paragraphs: number;
    toc_paragraphs: number;
    comments: number;
    footnotes: number;
    endnotes: number;
    insertions: number;
    deletions: number;
    /** Changes of formatting tracked in review mode (not read). */
    format_changes?: number;
    headers_and_footers: number;
    /** Runs in capitals or in a smaller size outside a line of dialogue: they are plain text. */
    screams_outside_dialogue?: number;
    lowered_outside_dialogue?: number;
  };
};

export { DEFAULT_STYLE_MAP, type StyleMap };

type Role = "title" | "chapter" | "chapterTitle" | "scene" | "asterism" | "epigraph" | "unnumbered" | "sceneless" | "part";
const norm = canonicalStyle;

/** The role of a paragraph: the first of its styles — its own, then those it is based on — that a role names. */
function roleOf(styles: string[], map: StyleMap): Role | null {
  for (const style of styles) {
    for (const role of ["title", "chapter", "chapterTitle", "scene", "asterism", "epigraph", "unnumbered", "sceneless", "part"] as Role[]) {
      const known = role === "part" ? DEFAULT_PART_STYLES : role === "epigraph" ? DEFAULT_EPIGRAPH_STYLES : role === "unnumbered" ? DEFAULT_UNNUMBERED_STYLES : role === "sceneless" ? DEFAULT_SCENELESS_STYLES : [];
      if ((map[role] ?? known).some((n) => norm(n) === norm(style))) return role;
    }
  }
  return null;
}

// ---------- the text of a paragraph ----------

/** The runs of a paragraph without the stray spaces: no double space, none at either end. */
export function tidyRuns(runs: DocxRun[]): DocxRun[] {
  const out: DocxRun[] = [];
  let previousEndsWithSpace = true; // (nothing before the first run: its leading spaces go)
  for (const run of runs) {
    if (run.note) {
      out.push(run); // the call of a note stays where it is
      previousEndsWithSpace = false;
      continue;
    }
    let text = ellipsize(run.text.replace(/ {2,}/g, " ")); // (three dots are the ellipsis character, as when they are typed)
    if (previousEndsWithSpace) text = text.replace(/^ +/, "");
    if (!text) continue;
    previousEndsWithSpace = text.endsWith(" ");
    out.push({ ...run, text });
  }
  const last = out[out.length - 1];
  if (last && !last.note) {
    last.text = last.text.replace(/ +$/, "");
    if (!last.text) out.pop();
  }
  return noBreakSpaces(out);
}

const NBSP = " ";

/** The ordinary space after an opening guillemet, before a closing one, and after the em dash that opens a paragraph (a line of dialogue)
 * becomes a no-break space, as the rules of typing do; a guillemet or a dash with no space is left as it is. The runs are those of one
 * paragraph; a guillemet and its space may be in two runs. */
function noBreakSpaces(runs: DocxRun[]): DocxRun[] {
  let before: DocxRun | null = null; // the run just before, when it is plain text
  runs.forEach((run, i) => {
    if (run.note) {
      before = null;
      return;
    }
    let text = run.text.replace(/« /g, "«" + NBSP).replace(/ »/g, NBSP + "»");
    if (i === 0) text = text.replace(/^— /, "—" + NBSP);
    if (before) {
      if (before.text.endsWith("«") && text.startsWith(" ")) text = NBSP + text.slice(1);
      if (before.text.endsWith(" ") && text.startsWith("»")) before.text = before.text.slice(0, -1) + NBSP;
      if (i === 1 && before.text === "—" && text.startsWith(" ")) text = NBSP + text.slice(1);
    }
    run.text = text;
    before = run;
  });
  return runs;
}

const plainOf = (runs: DocxRun[]) => tidyRuns(runs).map((r) => r.text).join("");

/** The label of a note in the files: `n` and its number in Word (`ne` and its number for an endnote). */
export const noteLabel = (id: string) => (id.startsWith("e") ? "ne" : "n") + id.replace(/^e/, "").replace(/[^A-Za-z0-9_-]/g, "");

/** The paragraphs of a note of Word as Markdown: no empty one, no call to another note. */
const noteParagraphs = (paragraphs: DocxPara[]): string[] =>
  paragraphs.map((p) => runsToMarkdown(tidyRuns(p.runs.filter((r) => !r.note)))).filter((md) => md !== "");

const ROMAN = /^M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/;

/** A title without the number written in it ("Chapitre 3 – Le port", "III. Le port", "-3- Le port"): the application numbers by itself. */
export function stripImportedNumber(title: string): string {
  let t = title.trim();
  const worded = /^(?:chapitre|chapter|chap\.?|partie|part|sc[èe]ne|sc\.?|acte|act)\s+(\d{1,3}|[ivxlcdm]{1,8})\b\s*[-–—:.)]*\s*/i.exec(t);
  if (worded) return t.slice(worded[0].length).trim();
  const own = /^-\d{1,3}-\s*/.exec(t); // the numbering of a scene of the application
  if (own) return t.slice(own[0].length).trim();
  const bare = /^(\d{1,3}|[IVXLCDM]{2,8})\s*(?:[.)]|[-–—:])\s+/.exec(t);
  if (bare && (/^\d/.test(bare[1]) || ROMAN.test(bare[1]))) t = t.slice(bare[0].length);
  return t.trim();
}

const slugify = (title: string) =>
  title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");

// ---------- from paragraphs to files ----------

type Item = { role: Role | "text"; title: string; markdown: string; notes?: Note[] };
type OutScene = { title: string; paragraphs: string[]; kind?: "asterism" | "raw" | "epigraph" | "body"; notes?: Note[] };
type OutFile = { raw: boolean; unnumbered?: boolean; sceneless?: boolean; part?: boolean; name: string; scenes: OutScene[] };

export type ImportOptions = {
  /** The language of the interface: the language of the text when the document does not say French or English. */
  interfaceLanguage: TextLanguage;
  styleMap?: StyleMap;
};

export type ImportResult = {
  /** What was counted, for the report (the names of the files are put in by the session). */
  report: Omit<ImportReport, "source" | "styleMapFile" | "problems">;
  /** Styles of the file of correspondence that the document does not have (a typing mistake, most likely). */
  notFound: string[];
  files: { filename: string; text: string }[];
  /** No chapters (a project of scenes only). */
  noChapters: boolean;
  /** The text of `resources/project.yaml` and of `resources/styles.yaml` (null: none). */
  meta: string;
  styles: string | null;
  language: TextLanguage;
  projectTitle: string;
  counts: { chapters: number; scenes: number; rawTexts: number; notes: number };
};

/** The language of the text: the one the document declares when it is French or English, else the interface's. */
export function languageOf(declared: string | null, interfaceLanguage: TextLanguage): TextLanguage {
  const code = (declared ?? "").toLowerCase();
  if (code.startsWith("fr")) return "fr";
  if (code.startsWith("en")) return "en";
  return interfaceLanguage;
}

const isBlank = (md: string) => md === "";

/** The project that a Word document makes, as files; null when there is no text in it. */
export function buildImport(model: DocxModel, options: ImportOptions): ImportResult | null {
  const map = options.styleMap ?? DEFAULT_STYLE_MAP;
  const language = languageOf(model.language, options.interfaceLanguage);

  // 1. what each paragraph is
  let projectTitle = "";
  let titlesJoined = 0; // (titles of chapters read from the line after an empty chapter paragraph)
  const items: Item[] = [];
  let asterismsWithText = 0;
  let notesLost = 0;
  let numbersRemoved = 0;
  const styleRoles = new Map<string, { count: number; role: ImportReport["styles"][number]["role"] }>();
  for (const para of model.paragraphs) {
    let role: Role | null = roleOf(para.styles, map);
    const plain = plainOf(para.runs);
    // the title of a chapter on a line of its own, after the chapter paragraph that is empty (the chapter is numbered by Word): it
    // is the title of that chapter. A style that the file of correspondence names for it does so; an empty chapter paragraph
    // followed at once by another chapter paragraph that has a text does so too (the second would make a chapter without a title).
    const last = items[items.length - 1];
    if (last && last.role === "chapter" && last.markdown === "" && plain && (role === "chapterTitle" || role === "chapter")) {
      last.title = stripImportedNumber(plain) || DEFAULT_TITLE;
      last.markdown = plain;
      titlesJoined++;
      continue;
    }
    if (role === "chapterTitle") role = null; // (not after an empty chapter: it is text)
    // a paragraph that is only asterisks (`*`, `* * *`) is an asterism, whatever its style: no style is needed in Word, and it is what the
    // export writes (an item of a list is not one)
    if (!role && !para.bullet && /^\*(?:\s*\*)*$/.test(plain)) {
      items.push({ role: "asterism", title: "*", markdown: "" });
      continue;
    }
    const styleName = para.styles[0] ?? "Normal";
    const seen = styleRoles.get(styleName) ?? { count: 0, role: (role ?? "text") as ImportReport["styles"][number]["role"] };
    seen.count++;
    styleRoles.set(styleName, seen);
    if (role && role !== "epigraph") notesLost += para.runs.filter((r) => r.note).length; // a call in a title has nowhere to go
    if (role === "title" && !projectTitle && plain) {
      projectTitle = plain;
      continue;
    }
    if (role === "part") {
      // a part: "Partie 2 – Titre" gives its title (empty when there is none: the title of a part is optional)
      items.push({ role: "part", title: stripImportedNumber(plain), markdown: plain });
      continue;
    }
    if (role === "chapter" || role === "unnumbered" || role === "sceneless" || role === "scene") {
      const stripped = stripImportedNumber(plain);
      if (stripped !== plain.trim()) numbersRemoved++;
      items.push({ role, title: stripped || DEFAULT_TITLE, markdown: plain });
      continue;
    }
    if (role === "asterism" && /^[*\s]*$/.test(plain)) {
      items.push({ role: "asterism", title: "*", markdown: "" });
      continue;
    }
    if (role === "asterism") asterismsWithText++; // (an asterism has no text: this paragraph is text)
    // the calls of notes: a call whose note is not in the document is left out
    const known = para.runs.filter((r) => !r.note || model.notes[r.note]);
    if (!role || role === "epigraph") notesLost += para.runs.length - known.length;
    const calls = known.filter((r) => r.note).map((r) => r.note!);
    const runs = known.map((r) => (r.note ? { ...r, note: noteLabel(r.note) } : r));
    const markdown = runsToMarkdown(tidyRuns(runs));
    // an item of a list of bullets is a block that starts with the bullet (B34)
    items.push({ role: role === "epigraph" ? "epigraph" : "text", title: "", markdown: para.bullet && markdown ? LIST_MARK + markdown : markdown, notes: calls.map((id) => ({ label: noteLabel(id), paragraphs: noteParagraphs(model.notes[id]) })) });
  }

  // 2. how they are laid out: chapters, scenes only (a project without chapters), or no structure at all
  const hasChapters = items.some((i) => i.role === "chapter" || i.role === "unnumbered" || i.role === "sceneless" || i.role === "part");
  const hasScenes = items.some((i) => i.role === "scene");
  const files: OutFile[] = [];
  const plainParagraph = (item: Item): string => (item.role === "asterism" || item.role === "chapter" || item.role === "unnumbered" || item.role === "sceneless" || item.role === "part" || item.role === "scene" ? runsToMarkdown([{ text: item.role === "asterism" ? "*" : item.markdown, em: false, strong: false }]) : item.markdown);

  if (!hasChapters && !hasScenes) {
    files.push({ raw: true, name: DEFAULT_TITLE, scenes: [{ kind: "raw", title: "", paragraphs: items.map(plainParagraph), notes: items.flatMap((i) => i.notes ?? []) }] });
  } else {
    // text outside a chapter (before the first one): a raw text of its own, headings of scenes included, as text
    let chapter: OutFile | null = null;
    let scene: OutScene | null = null;
    let afterAsterism = false; // what follows an asterism is a scene of its own, as when the application reads its own files
    const lead: string[] = [];
    const leadNotes: Note[] = [];
    // an epigraph before the first chapter is the epigraph of the book: a file of its own, in the place where it is read
    const leadFiles: OutFile[] = [];
    const closeLead = () => {
      if (tidyEmpties(lead).length) leadFiles.push({ raw: true, name: DEFAULT_TITLE, scenes: [{ kind: "raw", title: "", paragraphs: lead.splice(0), notes: leadNotes.splice(0) }] });
      lead.length = 0;
      leadNotes.length = 0;
    };
    // in a project without chapters the scenes are in one chapter that holds everything
    const single: OutFile | null = hasChapters ? null : { raw: false, name: DEFAULT_TITLE, scenes: [] };
    if (single) {
      chapter = single;
      files.push(single);
    }
    const rawIn = (c: OutFile): OutScene => {
      const last = c.scenes[c.scenes.length - 1];
      if (last && last.kind === "raw") return last;
      const raw: OutScene = { kind: "raw", title: "", paragraphs: [] };
      c.scenes.push(raw);
      return raw;
    };
    for (const item of items) {
      if (item.role === "chapter" || item.role === "unnumbered" || item.role === "sceneless") {
        chapter = { raw: false, ...(item.role === "unnumbered" || item.role === "sceneless" ? { unnumbered: true } : {}), ...(item.role === "sceneless" ? { sceneless: true } : {}), name: item.title, scenes: [] };
        // (a text without scenes has one block of text, from the start: what follows its title goes in it)
        scene = item.role === "sceneless" ? { kind: "body", title: "", paragraphs: [] } : null;
        if (scene) chapter.scenes.push(scene);
        afterAsterism = false;
        files.push(chapter);
      } else if (item.role === "part") {
        chapter = { raw: false, part: true, name: item.title, scenes: [] };
        scene = null;
        afterAsterism = false;
        files.push(chapter);
      } else if (!chapter) {
        if (item.role === "epigraph") {
          const last = leadFiles[leadFiles.length - 1];
          if (lead.length === 0 && last && last.scenes[0]?.kind === "epigraph") {
            last.scenes[0].paragraphs.push(item.markdown); // (the next paragraph of the same epigraph)
            if (item.notes?.length) (last.scenes[0].notes ??= []).push(...item.notes);
          } else {
            closeLead();
            leadFiles.push({ raw: true, name: DEFAULT_TITLE, scenes: [{ kind: "epigraph", title: "", paragraphs: [item.markdown], notes: item.notes ?? [] }] });
          }
        } else {
          lead.push(plainParagraph(item)); // before the first chapter
          leadNotes.push(...(item.notes ?? []));
        }
      } else if (chapter.part || chapter.raw) {
        // a part has no text: what follows it, before the next title, is a raw text of its own, after it (a scene title or an asterism is text there)
        if (chapter.part) {
          const rawFile: OutFile = { raw: true, name: DEFAULT_TITLE, scenes: [{ kind: "raw", title: "", paragraphs: [] }] };
          files.push(rawFile);
          chapter = rawFile;
          scene = null;
        }
        const target = chapter.scenes[0];
        target.paragraphs.push(plainParagraph(item));
        if (item.notes?.length) (target.notes ??= []).push(...item.notes);
      } else if (item.role === "epigraph" && !chapter.sceneless) {
        const last = chapter.scenes[chapter.scenes.length - 1];
        // an epigraph is one item, whatever its number of paragraphs; it is where it is read (at the head of the chapter, most of the time)
        const target: OutScene = last && last.kind === "epigraph" ? last : { kind: "epigraph", title: "", paragraphs: [] };
        if (target !== last) {
          chapter.scenes.push(target);
          scene = null;
        }
        target.paragraphs.push(item.markdown);
        if (item.notes?.length) (target.notes ??= []).push(...item.notes);
      } else if ((item.role === "scene" || item.role === "asterism") && chapter.sceneless) {
        // a scene or an asterism in what was taken for a text without scenes: it has scenes after all, and what came before is the first one
        const [body] = chapter.scenes;
        chapter.sceneless = false;
        if (body && body.paragraphs.length === 0) chapter.scenes.shift();
        else if (body) {
          delete body.kind;
          body.title = DEFAULT_TITLE;
        }
        scene = null;
        if (item.role === "scene") {
          scene = { title: item.title, paragraphs: [] };
          chapter.scenes.push(scene);
        } else {
          chapter.scenes.push({ kind: "asterism", title: "*", paragraphs: [] });
          afterAsterism = true;
        }
      } else if (item.role === "scene") {
        scene = { title: item.title, paragraphs: [] };
        chapter.scenes.push(scene);
        afterAsterism = false;
      } else if (item.role === "asterism") {
        chapter.scenes.push({ kind: "asterism", title: "*", paragraphs: [] });
        scene = null;
        afterAsterism = true;
      } else {
        if (!scene && afterAsterism) {
          scene = { title: DEFAULT_TITLE, paragraphs: [] };
          chapter.scenes.push(scene);
        }
        const target = scene ?? rawIn(chapter);
        target.paragraphs.push(item.markdown);
        if (item.notes?.length) (target.notes ??= []).push(...item.notes); // the notes of the calls in that text
      }
    }
    // (an asterism at the start of a chapter, or twice in a row, would mean nothing)
    for (const f of files) {
      f.scenes = f.scenes.filter((s, i) => !(s.kind === "asterism" && (i === 0 || f.scenes[i - 1].kind === "asterism")));
    }
    closeLead();
    files.unshift(...leadFiles);
  }

  // tidy: one empty paragraph at most, none at either end; a raw text with nothing in it is no raw text
  for (const f of files) {
    for (const s of f.scenes) if (s.kind !== "asterism") s.paragraphs = tidyEmpties(s.paragraphs);
    f.scenes = f.scenes.filter((s) => !((s.kind === "raw" || s.kind === "epigraph") && s.paragraphs.length === 0));
  }
  const kept = files.filter((f) => !(f.raw && f.scenes.length === 0));
  if (!kept.some((f) => f.scenes.some((s) => s.paragraphs.some((p) => !isBlank(p)))) && !hasChapters && !hasScenes) return null;
  if (kept.length === 0) return null;

  // 3. the files, numbered by their place; the numbers inside them follow the places of chapters and scenes
  const numbering = numberingFor(language);
  const width = Math.max(2, String(kept.length).length);
  const rawSlug = "raw-text"; // (in English whatever the language of the text, like the other names)
  let chapterNumber = 0;
  let partNumber = 0;
  let firstScene = 1;
  const out = kept.map((f, i) => {
    const slug = f.raw ? (f.scenes[0]?.kind === "epigraph" ? "epigraph" : rawSlug) : f.part ? "part" : (f.name !== DEFAULT_TITLE && slugify(f.name)) || newChapterSlug(language);
    if (f.part) partNumber++;
    else if (!f.raw && !f.unnumbered) chapterNumber++;
    const text = serializeChapter({ name: f.name, scenes: f.scenes, raw: f.raw, unnumbered: f.unnumbered, sceneless: f.sceneless, part: f.part }, numbering, chapterNumber, firstScene, { number: partNumber, word: partWord(language) });
    firstScene += countScenes(f.scenes);
    return { filename: filenameFor(i + 1, width, undefined, slug), text };
  });

  const noChapters = !hasChapters && hasScenes;
  const rawScenes = kept.flatMap((f) => f.scenes.filter((s) => s.kind === "raw"));
  const parts = kept.filter((f) => f.part).length;
  const unnumberedChapters = kept.filter((f) => !f.raw && f.unnumbered && !f.sceneless).length;
  const scenelessTexts = kept.filter((f) => !f.raw && f.sceneless).length;
  const epigraphs = kept.reduce((n, f) => n + f.scenes.filter((s) => s.kind === "epigraph").length, 0);
  const present = new Set(model.paragraphs.flatMap((p) => p.styles.map(norm)));
  const notFound = options.styleMap ? Object.values(options.styleMap).flat().filter((n, i, all) => !present.has(norm(n)) && all.findIndex((m) => norm(m) === norm(n)) === i) : [];
  return {
    report: {
      language,
      languageFromDocument: language !== options.interfaceLanguage || /^(fr|en)/i.test(model.language ?? ""),
      projectTitle,
      counts: {
        chapters: kept.filter((f) => !f.raw && !f.unnumbered && !f.part).length,
        ...(parts ? { parts } : {}),
        ...(unnumberedChapters ? { unnumberedChapters } : {}),
        ...(scenelessTexts ? { scenelessTexts } : {}),
        scenes: kept.reduce((n, f) => n + countScenes(f.scenes), 0),
        rawTexts: rawScenes.length,
        ...(epigraphs ? { epigraphs } : {}),
        asterisms: kept.reduce((n, f) => n + f.scenes.filter((s) => s.kind === "asterism").length, 0),
        notes: kept.reduce((n, f) => n + f.scenes.reduce((m, s) => m + (s.notes?.length ?? 0), 0), 0),
        rawParagraphs: rawScenes.reduce((n, s) => n + s.paragraphs.filter((p) => p !== "").length, 0),
        listItems: kept.reduce((n, f) => n + f.scenes.reduce((m, s) => m + s.paragraphs.filter(isListItem).length, 0), 0)
      },
      ignored: model.ignored,
      styles: [...styleRoles].map(([name, v]) => ({ name, count: v.count, role: v.role })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      asterismsWithText,
      notesLost,
      numbersRemoved,
      titlesJoined,
      notFound
    },
    notFound,
    files: out,
    noChapters,
    meta: serializeProjectMeta({ title: projectTitle, chapterTitles: false, noChapters, language }),
    styles: stylesFor(language),
    language,
    projectTitle,
    counts: {
      chapters: kept.filter((f) => !f.raw && !f.unnumbered && !f.part).length,
      scenes: kept.reduce((n, f) => n + countScenes(f.scenes), 0),
      rawTexts: kept.reduce((n, f) => n + f.scenes.filter((s) => s.kind === "raw").length, 0),
      notes: kept.reduce((n, f) => n + f.scenes.reduce((m, s) => m + (s.notes?.length ?? 0), 0), 0)
    }
  };
}

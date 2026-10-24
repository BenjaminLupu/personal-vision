// What goes into the exported `.docx` (GUIDE.md, F1), worked out as a list of blocks that the Rust side writes
// with Word's default styles: Title for the title of the project, Heading 1 for a chapter, Heading 2 for a scene,
// Normal for the text, an asterism as a centred "*". Pure: it takes the novel and says what the file holds.
import { parseInline } from "$lib/project/inline";
import { bareLabel, chapterWord, partHeading, partWord, prefixFor, type Numbering } from "$lib/project/styles";
import { isAsterism, isEpigraph, isUntitled } from "$lib/project/scenes";
import { isListItem, listItemText } from "$lib/project/paragraphs";
import type { Note } from "$lib/project/notes";
import { DEFAULT_TITLE } from "$lib/project/markdown";
import type { ResolvedTemplate } from "./template";

export type ExportScene = { kind?: string; title: string; paragraphs: string[]; notes?: Note[] };
/** `raw`: a raw text between chapters (B27): no chapter heading. `unnumbered`: an unnumbered chapter (B58): a heading without a number. */
/** `part`: a part (B62): a heading with its number and its title, and no text. */
export type ExportChapter = { name: string; scenes: ExportScene[]; raw?: boolean; unnumbered?: boolean; part?: boolean };
export type ExportInput = {
  projectTitle: string;
  chapters: ExportChapter[];
  numbering: Numbering;
  /** Titles of chapters are shown (the default); when hidden, a chapter is only "Chapitre n". */
  chapterTitles: boolean;
  /** The titles of the parts are shown (the default): "Partie 2 – Titre"; else "Partie 2". */
  partTitles?: boolean;
  /** No chapters (a short story): no chapter headings, the scenes follow one another. */
  noChapters: boolean;
  /** The styles of the Word template of the project (template.ts): the document is written with them and Word numbers by its styles. */
  template?: ResolvedTemplate;
};

/** `note`: the run is the call of a footnote (B11), which is `ExportDoc.notes[note - 1]`; it has no text. */
/** Who put in or took out, and when (a tracked change of a proposal that is waiting). */
export type Rev = { kind: "ins" | "del"; author: string; date: string };

export type Run = {
  text: string;
  em?: boolean;
  strong?: boolean;
  sup?: boolean;
  /** Someone shouts (capitals): "All caps" in Word. */
  scream?: boolean;
  /** How many steps the voice is lowered (1 to 3): a smaller size in Word. */
  small?: number;
  br?: boolean;
  note?: number;
  /** A tracked change: the text is put in (`ins`) or taken out (`del`) by a proposal that is waiting. */
  rev?: Rev;
  /** The start or the end of the range of a comment (`ExportDoc.comments`); the run has no text. */
  comment?: { id: number; end?: boolean };
};
/** A comment of the margin: the reason of a proposal, or a comment of the project. `parent`: the comment that a reply answers; `done`: its thread is closed ("resolved" in Word). */
export type ExportComment = { id: number; author: string; date: string; text: string; parent?: number; done?: boolean };
/** `at`: where a block of text comes from in the novel (chapter, scene and paragraph, by their index): what lets the tracked changes of a returned Word document be put back (BACKLOG.md). */
export type BlockAt = { chapter: number; scene: number; paragraph: number };
/** A heading of a chapter or of a scene: what it is, and the numbering prefix that comes before its title (it is not part of it). */
export type HeadingAt = { kind: "project" | "chapter" | "scene"; chapter: number; scene?: number; prefix: string };
export type Block = {
  style: string;
  center?: boolean;
  pageBreakBefore?: boolean;
  bullet?: boolean;
  /** The paragraph takes no number of its style (the style of the chapters numbers by itself, and this heading is an unnumbered chapter's). */
  noNumber?: boolean;
  runs: Run[];
  at?: BlockAt;
  heading?: HeadingAt;
  /** A tracked change of the mark that ends the paragraph: the paragraph is put in or taken out whole (a proposal that is waiting). */
  mark?: Rev;
};
/** A footnote: `id` is its number in the novel (the notes run through the whole of it), its text some paragraphs of runs. */
export type ExportNote = {
  id: number;
  paragraphs: Run[][];
  /** The scene that calls it (by index) and its label there. */
  at?: { chapter: number; scene: number; label: string };
  /** The place, in the note of the project, of each paragraph written (the empty ones are not): what lets a proposal find its paragraph. */
  source?: number[];
  /** A tracked change: the note is put in by a proposal that is waiting. */
  rev?: Rev;
};
export type ExportDoc = {
  title: string;
  author: string;
  language: string;
  blocks: Block[];
  notes: ExportNote[];
  comments?: ExportComment[];
  /** The styles of the notes, when the template of the project is used. */
  template?: { footnoteText: string; footnoteReference: string };
};

const FREE_HEADING = /^(#{3,6})[ \t]+(.*)$/;

/**
 * A paragraph of Markdown as runs: its emphasis kept, a hard break as a break. The call of a footnote becomes a run
 * that carries what `numberOf` makes of its label (the number of the note in the novel); without `numberOf`, calls are left out.
 */
export function runsOf(markdown: string, numberOf?: (label: string) => number): Run[] {
  const runs: Run[] = [];
  for (const span of parseInline(markdown)) {
    if (span.note) {
      if (numberOf) runs.push({ text: "", note: numberOf(span.note) });
    } else if (span.br) runs.push({ text: "", br: true });
    else if (span.text) runs.push({ text: span.text, ...(span.em ? { em: true } : {}), ...(span.strong ? { strong: true } : {}), ...(span.sup ? { sup: true } : {}), ...(span.scream ? { scream: true } : {}), ...(span.small ? { small: span.small } : {}) });
  }
  return runs;
}

const plain = (text: string): Run[] => [{ text }];

/**
 * A paragraph of Markdown as a block of the document (an empty paragraph, an item of a list, a free heading, text), or null when
 * it has nothing to write. The call of a note is a run that carries what `numberOf` makes of its label; without it, calls are left out.
 */
export function paragraphBlock(paragraph: string, numberOf?: (label: string) => number): Block | null {
  if (paragraph === "") return { style: "Normal", runs: [] }; // an empty paragraph (B26)
  if (isListItem(paragraph)) {
    // an item of a list of bullets (B34)
    const item = runsOf(listItemText(paragraph), numberOf);
    return item.length ? { style: "Normal", bullet: true, runs: item } : null;
  }
  const free = FREE_HEADING.exec(paragraph);
  const runs = runsOf(free ? free[2] : paragraph, numberOf);
  return runs.length ? { style: free ? `Heading${free[1].length}` : "Normal", runs } : null;
}

export function buildExport(input: ExportInput, author = "", language = "fr-FR"): ExportDoc {
  const blocks: Block[] = [];
  const notes: ExportNote[] = [];
  /** The notes of the scene being written, by label. */
  let sceneNotes = new Map<string, Note>();
  let place = { chapter: 0, scene: 0 };
  /** The call of a note gets the next number of the novel, and its text goes to `notes`; a call without a note gets an empty one. */
  const numberOf = (label: string): number => {
    const id = notes.length + 1;
    const note = sceneNotes.get(label);
    const kept = (note?.paragraphs ?? []).map((p, i) => ({ p, i })).filter(({ p }) => p.trim() !== "");
    notes.push({ id, paragraphs: kept.map(({ p }) => runsOf(p)), source: kept.map(({ i }) => i), at: { ...place, label } });
    return id;
  };
  const title = input.projectTitle.trim();
  // no page break anywhere (the author's choice, 0.2.x): the title and the chapters follow one another; a Word template may still ask for one
  // in the style of its chapters
  const push = (block: Block) => {
    blocks.push(block);
  };

  const tpl = input.template;
  /** A block of the text as the template writes it: its style is the template's, the bullets have their list. */
  const styled = (block: Block): Block => {
    if (!tpl) return block;
    if (block.bullet) return tpl.bullet && tpl.bulletNumbered ? { ...block, style: tpl.bullet, bullet: false } : { ...block, style: tpl.bullet ?? "ListParagraph" };
    const heading = /^Heading([3-6])$/.exec(block.style);
    if (heading) return { ...block, style: tpl.headings[Number(heading[1])] ?? tpl.text };
    return block.style === "Normal" ? { ...block, style: tpl.text } : block;
  };

  if (title) {
    push({ style: tpl ? (tpl.title ?? tpl.text) : "Title", runs: plain(title), heading: { kind: "project", chapter: 0, prefix: "" } });
  }

  let sceneNumber = 0;
  let chapterNumber = 0;
  let partNumber = 0;
  input.chapters.forEach((chapter, index) => {
    if (chapter.part) {
      // a part (B62): its heading, "Partie 2 – Titre" (the title is optional), in the style of the parts: the template's, or the chapter style with
      // its number taken off when that style numbers by itself. No text and no scene; no title of its own to follow for the reviewers of Word.
      partNumber++;
      if (input.noChapters) return;
      const heading = partHeading(partWord(language), partNumber, input.partTitles === false ? "" : chapter.name);
      push({
        style: tpl ? (tpl.part ?? tpl.chapter ?? tpl.text) : "Part",
        ...(tpl && !tpl.part && tpl.chapterNumbered ? { noNumber: true } : {}),
        runs: plain(heading)
      });
      return;
    }
    if (!input.noChapters && !chapter.raw) {
      const free = chapter.unnumbered === true;
      if (!free) chapterNumber++; // (a raw text between chapters is not a chapter: it has no number, and neither has an unnumbered chapter)
      const prefix = free ? "" : prefixFor(input.numbering.chapter, chapterNumber);
      if (free) {
        // an unnumbered chapter (B58): its title, always, and never a number; with a template whose chapter style numbers by itself, the style of
        // the unnumbered chapters when it has one, else the chapter style with its number taken off this paragraph
        push({
          style: tpl ? (tpl.unnumbered ?? tpl.chapter ?? tpl.text) : "UnnumberedChapter",
          ...(tpl && !tpl.unnumbered && tpl.chapterNumbered ? { noNumber: true } : {}),
          runs: plain(chapter.name),
          heading: { kind: "chapter", chapter: index, prefix: "" }
        });
      } else if (tpl?.chapter && tpl.chapterNumbered) {
        // the style numbers the chapter by itself: its paragraph holds no number; the title, when there is one, follows in a paragraph
        // of its own (or, without a style for it, is the text of the chapter paragraph)
        const titled = input.chapterTitles && chapter.name.trim() !== "" && chapter.name !== DEFAULT_TITLE;
        const own = titled && tpl.chapterTitle;
        const inside = titled && !own;
        push({
          style: tpl.chapter,
          runs: inside ? plain(chapter.name) : [],
          ...(inside ? { heading: { kind: "chapter" as const, chapter: index, prefix: "" } } : {})
        });
        if (own) push({ style: tpl.chapterTitle!, runs: plain(chapter.name), heading: { kind: "chapter", chapter: index, prefix: "" } });
      } else {
        // (without a template, or with a chapter style that does not number: the number is written, and the heading is Word's)
        const heading = input.chapterTitles ? prefix + chapter.name : bareLabel(prefix, chapterNumber, chapterWord(language));
        push({ style: tpl ? (tpl.chapter ?? tpl.text) : "Heading1", runs: plain(heading), ...(input.chapterTitles ? { heading: { kind: "chapter" as const, chapter: index, prefix } } : {}) });
      }
    }
    chapter.scenes.forEach((scene, sceneIndex) => {
      if (isAsterism(scene)) {
        push(tpl?.asterism ? { style: tpl.asterism, runs: plain("*") } : { style: tpl ? tpl.text : "Normal", center: true, runs: plain("*") });
        return;
      }
      // a raw text and an epigraph have no title and no number: their paragraphs follow what comes before them
      if (!isUntitled(scene)) {
        sceneNumber++;
        if (tpl?.scene && tpl.sceneNumbered) {
          // Word numbers the scene by its style: the paragraph holds its title only (a scene without a title: nothing)
          const text = scene.title === DEFAULT_TITLE ? "" : scene.title;
          push({ style: tpl.scene, runs: text ? plain(text) : [], heading: { kind: "scene", chapter: index, scene: sceneIndex, prefix: "" } });
        } else {
          const prefix = prefixFor(input.numbering.scene, sceneNumber);
          push({ style: tpl ? (tpl.scene ?? tpl.text) : "Heading2", runs: plain(prefix + scene.title), heading: { kind: "scene", chapter: index, scene: sceneIndex, prefix } });
        }
      }
      sceneNotes = new Map((scene.notes ?? []).map((n) => [n.label, n]));
      place = { chapter: index, scene: sceneIndex };
      scene.paragraphs.forEach((paragraph, paragraphIndex) => {
        const at = { chapter: index, scene: sceneIndex, paragraph: paragraphIndex };
        const block = paragraphBlock(paragraph, numberOf);
        // an epigraph (B57) is written in the style of its own: the template's when it has one, else our "Epigraph" (a narrow block at the right)
        if (block) push({ ...(isEpigraph(scene) && block.style === "Normal" && !block.bullet ? { ...block, style: tpl?.epigraph ?? "Epigraph" } : styled(block)), at });
      });
    });
  });
  return { title, author: author.trim(), language, blocks, notes, ...(tpl ? { template: { footnoteText: tpl.footnoteText, footnoteReference: tpl.footnoteReference } } : {}) };
}

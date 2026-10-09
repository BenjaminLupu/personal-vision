// What goes into the exported `.docx` (GUIDE.md, F1), worked out as a list of blocks that the Rust side writes
// with Word's default styles: Title for the title of the project, Heading 1 for a chapter, Heading 2 for a scene,
// Normal for the text, an asterism as a centred "*". Pure: it takes the novel and says what the file holds.
import { parseInline } from "$lib/project/inline";
import { bareLabel, chapterWord, prefixFor, type Numbering } from "$lib/project/styles";
import { isAsterism, isRaw } from "$lib/project/scenes";
import { isListItem, listItemText } from "$lib/project/paragraphs";

export type ExportScene = { kind?: string; title: string; paragraphs: string[] };
/** `raw`: a raw text between chapters (B27): no chapter heading, no page break. */
export type ExportChapter = { name: string; scenes: ExportScene[]; raw?: boolean };
export type ExportInput = {
  projectTitle: string;
  chapters: ExportChapter[];
  numbering: Numbering;
  /** Titles of chapters are shown (the default); when hidden, a chapter is only "Chapitre n". */
  chapterTitles: boolean;
  /** No chapters (a short story): no chapter headings and no page breaks, the scenes follow one another. */
  noChapters: boolean;
};

export type Run = { text: string; em?: boolean; strong?: boolean; br?: boolean };
export type Block = { style: string; center?: boolean; pageBreakBefore?: boolean; bullet?: boolean; runs: Run[] };
export type ExportDoc = { title: string; author: string; language: string; blocks: Block[] };

const FREE_HEADING = /^(#{3,6})[ \t]+(.*)$/;

/** A paragraph of Markdown as runs: its emphasis kept, a hard break as a break. */
export function runsOf(markdown: string): Run[] {
  const runs: Run[] = [];
  for (const span of parseInline(markdown)) {
    if (span.br) runs.push({ text: "", br: true });
    else if (span.text) runs.push({ text: span.text, ...(span.em ? { em: true } : {}), ...(span.strong ? { strong: true } : {}) });
  }
  return runs;
}

const plain = (text: string): Run[] => [{ text }];

export function buildExport(input: ExportInput, author = "", language = "fr-FR"): ExportDoc {
  const blocks: Block[] = [];
  const title = input.projectTitle.trim();
  // after a title page, the first thing starts a new page
  let breakNext = false;
  const push = (block: Block) => {
    if (breakNext) {
      block.pageBreakBefore = true;
      breakNext = false;
    }
    blocks.push(block);
  };

  if (title) {
    push({ style: "Title", runs: plain(title) });
    breakNext = true;
  }

  let sceneNumber = 0;
  let chapterNumber = 0;
  input.chapters.forEach((chapter, index) => {
    if (!input.noChapters && !chapter.raw) {
      chapterNumber++; // (a raw text between chapters is not a chapter: it has no number)
      const prefix = prefixFor(input.numbering.chapter, chapterNumber);
      const heading = input.chapterTitles ? prefix + chapter.name : bareLabel(prefix, chapterNumber, chapterWord(language));
      // a page for each chapter; the first one needs no break unless a title page comes before it
      push({ style: "Heading1", runs: plain(heading), ...(index > 0 ? { pageBreakBefore: true } : {}) });
    }
    for (const scene of chapter.scenes) {
      if (isAsterism(scene)) {
        push({ style: "Normal", center: true, runs: plain("*") });
        continue;
      }
      // a raw text has no title and no number: its paragraphs follow what comes before it
      if (!isRaw(scene)) {
        sceneNumber++;
        push({ style: "Heading2", runs: plain(prefixFor(input.numbering.scene, sceneNumber) + scene.title) });
      }
      for (const paragraph of scene.paragraphs) {
        if (paragraph === "") {
          push({ style: "Normal", runs: [] }); // an empty paragraph (B26)
          continue;
        }
        if (isListItem(paragraph)) {
          // an item of a list of bullets (B34)
          const item = runsOf(listItemText(paragraph));
          if (item.length) push({ style: "Normal", bullet: true, runs: item });
          continue;
        }
        const free = FREE_HEADING.exec(paragraph);
        const runs = runsOf(free ? free[2] : paragraph);
        if (!runs.length) continue;
        push({ style: free ? `Heading${free[1].length}` : "Normal", runs });
      }
    }
  });
  return { title, author: author.trim(), language, blocks };
}

import { DEFAULT_TITLE } from "./markdown";
import { partHeading, prefixFor, type Numbering } from "./styles";
import { ASTERISM_LINE, EPIGRAPH_LINE, PART_LINE, RAW_LINE, SCENELESS_LINE, UNNUMBERED_LINE, isAsterism, isBody, isEpigraph, isRaw } from "./scenes";

import { noteLines, type Note } from "./notes";
import { blocksToLines } from "./paragraphs";

type SceneData = { title: string; paragraphs: string[]; kind?: string; notes?: Note[] };
type ChapterData = { name: string; scenes: SceneData[]; raw?: boolean; unnumbered?: boolean; sceneless?: boolean; part?: boolean };

/** A title is one line, and never empty: no text means the default title (decision 84). */
const cleanTitle = (t: string) => t.replace(/\s*\n\s*/g, " ").trim() || DEFAULT_TITLE;

/**
 * Writes a chapter back to its file (GUIDE.md, section 4): the numbers are
 * written into the titles from the position of the chapter and of its scenes
 * in the whole project — chapters count from 1, scenes have their own counter
 * over the entire novel — so a file never carries a stale number.
 */
export function serializeChapter(chapter: ChapterData, numbering: Numbering, chapterNumber: number, firstSceneNumber: number, part?: { number: number; word: string }): string {
  // a part (B62) is its heading, with its number and its title when it has one, and the line that says it is a part
  if (chapter.part) return `# ${partHeading(part?.word ?? "Partie", part?.number ?? 1, chapter.name.replace(/\s*\n\s*/g, " "))}\n\n${PART_LINE}\n`;
  // a raw text outside any chapter (B27) has no chapter title: the file is its marker and its text
  // (an unnumbered chapter (B58) has its title as it is, and the line that says it has no number)
  const free = chapter.unnumbered === true && !chapter.raw;
  const lines = chapter.raw ? [] : [`# ${free ? "" : prefixFor(numbering.chapter, chapterNumber)}${cleanTitle(chapter.name)}`, "", ...(free ? [chapter.sceneless ? SCENELESS_LINE : UNNUMBERED_LINE, ""] : [])];
  let n = firstSceneNumber;
  chapter.scenes.forEach((scene) => {
    if (isAsterism(scene)) {
      lines.push(ASTERISM_LINE, "");
      return;
    }
    if (isRaw(scene)) lines.push(RAW_LINE, "");
    else if (isEpigraph(scene)) lines.push(EPIGRAPH_LINE, "");
    else if (isBody(scene)) {
      // (the text of a text without scenes follows the line under the title: nothing of its own)
    }
    else lines.push(`## ${prefixFor(numbering.scene, n++)}${cleanTitle(scene.title)}`, "");
    lines.push(...blocksToLines(scene.paragraphs));
    lines.push(...noteLines(scene.notes)); // the notes of the scene, at its end
  });
  return lines.join("\n").replace(/\n+$/, "") + "\n";
}

import { stripPrefix, type Numbering } from "./styles";
import { ASTERISM_LINE } from "./scenes";

export const DEFAULT_TITLE = "…"; // GUIDE.md, decision 84

export type ParsedScene = { title: string; paragraphs: string[]; kind?: "asterism" };
export type ParsedChapter = { name: string; scenes: ParsedScene[] };

const HEADING = /^(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;

/**
 * Reads a chapter file: H1 is the chapter title, each H2 opens a scene, the
 * rest is paragraphs kept as raw Markdown (rendered by `inline.ts` for now;
 * ProseMirror takes over in phase 3). A numbering prefix is removed from a
 * title only when it matches the project's configured format exactly.
 */
export function parseChapter(text: string, numbering: Numbering): ParsedChapter {
  let name: string | null = null;
  const scenes: ParsedScene[] = [];
  let scene: ParsedScene | null = null;
  let block: string[] = [];

  const flushBlock = () => {
    if (!block.length) return;
    // consecutive lines are one paragraph; a line ending in two spaces is a hard break
    const joined = block.reduce(
      (acc, line, i) => (i === 0 ? line : / {2}$/.test(block[i - 1]) ? acc.replace(/ +$/, "") + "\n" + line : acc + " " + line),
      ""
    );
    if (!scene) {
      scene = { title: DEFAULT_TITLE, paragraphs: [] };
      scenes.push(scene);
    }
    scene.paragraphs.push(joined.trim());
    block = [];
  };

  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (line.trim() === ASTERISM_LINE) {
      // an asterism ends the scene before it; what follows starts a scene of its own
      flushBlock();
      scenes.push({ kind: "asterism", title: "*", paragraphs: [] });
      scene = null;
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading && heading[1].length <= 2) {
      flushBlock();
      const raw = heading[2] ?? "";
      if (heading[1].length === 1) {
        if (name === null) {
          name = stripPrefix(raw, numbering.chapter) || DEFAULT_TITLE;
          continue;
        }
        // a second H1 is not a valid chapter title: keep it as text
        block.push(line);
        continue;
      }
      scene = { title: stripPrefix(raw, numbering.scene) || DEFAULT_TITLE, paragraphs: [] };
      scenes.push(scene);
    } else if (line.trim() === "") {
      flushBlock();
    } else {
      block.push(line);
    }
  }
  flushBlock();
  return { name: name ?? DEFAULT_TITLE, scenes };
}

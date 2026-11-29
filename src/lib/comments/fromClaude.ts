// The doubts and the repetitions Claude points out (the `comments` of a batch): each one becomes an ordinary comment of the project. This
// finds the passage it is about and makes its anchor the way the application makes one; a passage that is not found any more keeps the
// words it was given, so the comment is there "to be attached" rather than lost. Everything here is pure.
import { locateAnchor, type Anchor, type ChapterLike, type Located } from "$lib/exchange/locate";
import { plainText } from "$lib/project/inline";
import { makeAnchor, makeTitleAnchor, titleOf } from "$lib/comments/anchor";
import type { ClaudeComment } from "$lib/exchange/format";

/** The anchor of a comment of Claude in the text as it is now. */
export function anchorOfClaudeComment(chapters: ChapterLike[], c: ClaudeComment, projectTitle = ""): Anchor {
  const given: Anchor = {
    file: c.title === "project" ? "" : c.file,
    scene: c.title === "project" || c.title === "chapter" ? "" : c.scene,
    // (the words around a title are the title's own; those of the text are read without the marks of the formatting)
    aroundBefore: c.title ? c.aroundBefore : plainText(c.aroundBefore),
    text: c.title ? c.text : plainText(c.text),
    aroundAfter: c.title ? c.aroundAfter : plainText(c.aroundAfter),
    ...(c.title ? { title: c.title } : {})
  };

  if (c.title) {
    const found = locateAnchor(chapters, given, projectTitle);
    if (!found.ok) return given;
    const { sceneId, start, end } = found.place;
    return makeTitleAnchor(chapters, sceneId, c.title, { title: titleOf(chapters, sceneId, c.title, projectTitle), start, end }) ?? given;
  }

  // the passage is in the text of the scene, or in one of its footnotes: it is told which one only when it is found in a single place
  const inText = locateAnchor(chapters, given, projectTitle);
  const hits: Located[] = inText.ok ? [inText] : [];
  const labels = new Set(chapters.flatMap((ch) => ch.scenes.flatMap((s) => (s.notes ?? []).map((n) => n.label))));
  for (const note of labels) {
    const found = locateAnchor(chapters, { ...given, note }, projectTitle);
    if (found.ok) hits.push(found);
  }
  if (hits.length !== 1 || !hits[0].ok) return given;
  const { sceneId, block, start, end, note } = hits[0].place;
  return makeAnchor(chapters, { sceneId, block, start, end, ...(note !== undefined ? { note } : {}) }) ?? given;
}

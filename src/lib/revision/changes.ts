// The proposals that what the author typed makes (BACKLOG.md, B39): from the paragraphs of a scene as the files hold them and as the
// editor holds them, the same kind of changes that Claude proposes and that a Word document brings (`Change`, see
// `exchange/format.ts`): a change inside a paragraph, with the words around it to find its place, or whole paragraphs put in or taken
// out. Each one is checked with `locate`, as the proposals of a Word document are: it is found exactly once, where it should be.
import { escapeMarkdown, inlineMarkdown } from "$lib/editor/convert";
import { locate, type ChapterLike } from "$lib/exchange/locate";
import type { Change } from "$lib/exchange/format";
import { parseInline } from "$lib/project/inline";
import { blockBody, blockText } from "$lib/search/engine";
import { diffBlocks, type ParaPair } from "./diff";

/** A change that has no identity yet (the batch gives it one). */
export type DraftChange = Omit<Change, "id">;

/** Where the scene is: the chapters as the store holds them (the base), its id, and how the files name it; `note`: the paragraphs are
 * those of one of its footnotes (only changes inside a paragraph are proposed there). */
export type SceneContext = { chapters: ChapterLike[]; sceneId: string; file: string; scene: string; note?: string };

/** How many characters of context are tried around a change, from the least to the most. */
const CONTEXTS = [8, 16, 32, 64, 128, Infinity];
const MAX_TEXT = 2000;
const MAX_PARAGRAPHS = 200_000;

/** The text of a block with its emphasis, as runs (a hard break is a run that is "\n"; the call of a note has no text). */
function runsOf(markdown: string): { text: string; em: boolean; strong: boolean; sup: boolean; scream: boolean; small: number }[] {
  return parseInline(blockBody(markdown))
    .filter((s) => !s.note)
    .map((s) => ({ text: s.br ? "\n" : s.text, em: !!s.em, strong: !!s.strong, sup: !!s.sup, scream: !!s.scream, small: s.small ?? 0 }));
}

/** The Markdown of the characters `start` to `end` of the text of a block, with their emphasis. */
function slice(markdown: string, start: number, end: number): string {
  const out: { text: string; em: boolean; strong: boolean; sup: boolean; scream: boolean; small: number }[] = [];
  let at = 0;
  for (const run of runsOf(markdown)) {
    const from = Math.max(start, at);
    const to = Math.min(end, at + run.text.length);
    if (to > from) out.push({ ...run, text: run.text.slice(from - at, to - at) });
    at += run.text.length;
  }
  return inlineMarkdown(out);
}

/** The first and the last place of the base, in a changed paragraph, that a change touches (what the words around must not hold). */
function editBounds(segs: { kind: string; text: string }[]): { first: number; last: number } | null {
  let at = 0;
  let first = -1;
  let last = 0;
  for (const s of segs) {
    if (s.kind === "ins") continue;
    if (s.kind === "del") {
      if (first < 0) first = at;
      last = at + s.text.length;
    }
    at += s.text.length;
  }
  // (a change that only puts in: it is at the place where the next kept stretch starts)
  if (first < 0) {
    let b = 0;
    for (const s of segs) {
      if (s.kind === "ins") {
        first = b;
        last = b;
        break;
      }
      b += s.text.length;
    }
  }
  return first < 0 ? null : { first, last };
}

const token = (b: string) => (b === "" ? "&nbsp;" : b);

/** The changes that the proposal makes to the base, and how many could not be given a place of their own. */
export function changesFor(base: string[], proposed: string[], ctx: SceneContext, pairs: ParaPair[] = diffBlocks(base, proposed)): { changes: DraftChange[]; unplaced: number } {
  const changes: DraftChange[] = [];
  let unplaced = 0;
  const make = (partial: Partial<Change>): DraftChange => ({ file: ctx.file, scene: ctx.scene, aroundBefore: "", before: "", after: "", aroundAfter: "", why: "", ...partial });

  /** Whole paragraphs: `m` paragraphs of the base from `s` are replaced by `newBlocks` (none: they are taken out; m = 0: put in). */
  function wholeParagraphs(s: number, m: number, newBlocks: string[], lo: number, hi: number): boolean {
    const oldBlocks = base.slice(s, s + m);
    const beforeText = oldBlocks.map(token).join("\n\n");
    const afterText = newBlocks.map(token).join("\n\n");
    if (beforeText === afterText) return true;
    if (beforeText.length > MAX_PARAGRAPHS || afterText.length > MAX_PARAGRAPHS) return false;
    const above = s > 0 ? blockText(base[s - 1]) : "";
    const below = s + m < base.length ? blockText(base[s + m]) : "";
    // first with the words that stay clear of the changes of the paragraphs beside it (so that accepting those does not make this
    // one obsolete); when that is not enough to tell the place, with the words as they are
    for (const [from, to] of [[lo, hi], [0, Infinity]]) {
      for (const L of CONTEXTS) {
        const change = make({
          aroundBefore: escapeMarkdown(above.slice(Math.max(from, above.length - L))),
          before: beforeText,
          after: afterText,
          aroundAfter: escapeMarkdown(below.slice(0, Math.min(to, L))),
          paragraphs: true
        });
        const found = locate(ctx.chapters, { id: "x", ...change });
        if (found.ok && found.place.sceneId === ctx.sceneId && found.place.note === ctx.note && found.place.count === m && found.place.block === s) {
          changes.push(change);
          return true;
        }
      }
    }
    return false;
  }

  // the changes inside a paragraph that stays
  const inside = (pair: Extract<ParaPair, { kind: "mod" }>) => {
    const markdown = base[pair.base];
    const text = blockText(markdown);
    const proposal = proposed[pair.prop];
    // where each stretch is, in the text of the base and in the text of the proposal
    type Edit = { start: number; end: number; newStart: number; newEnd: number };
    const edits: Edit[] = [];
    let b = 0;
    let q = 0;
    let open: Edit | null = null;
    for (const s of pair.segs) {
      if (s.kind === "keep") {
        if (open) edits.push(open);
        open = null;
        b += s.text.length;
        q += s.text.length;
        continue;
      }
      open ??= { start: b, end: b, newStart: q, newEnd: q };
      if (s.kind === "del") {
        b += s.text.length;
        open.end = b;
      } else {
        q += s.text.length;
        open.newEnd = q;
      }
    }
    if (open) edits.push(open);
    let lastEnd = 0;
    const whole = () => {
      // the paragraph as a whole, when its changes cannot be told one by one
      if (!wholeParagraphs(pair.base, 1, [proposal], 0, Infinity)) unplaced++;
    };
    for (let k = 0; k < edits.length; k++) {
      let { start, end, newStart, newEnd } = edits[k];
      for (;;) {
        const nextStart = k + 1 < edits.length ? edits[k + 1].start : text.length;
        const oldText = text.slice(start, end);
        const newPlain = blockText(proposal).slice(newStart, newEnd);
        if (oldText === newPlain) break; // (taken out and put back as it was)
        const newText = slice(proposal, newStart, newEnd);
        if (oldText.length > MAX_TEXT || newText.length > MAX_TEXT || /\n\s*\n/.test(newText)) {
          whole();
          return;
        }
        let placed = false;
        for (const L of CONTEXTS) {
          const from = Math.max(lastEnd, start - L);
          const to = Math.min(nextStart, end + L);
          const change = make({ aroundBefore: escapeMarkdown(text.slice(from, start)), before: escapeMarkdown(oldText), after: newText, aroundAfter: escapeMarkdown(text.slice(end, to)) });
          const found = locate(ctx.chapters, { id: "x", ...change });
          if (found.ok && found.place.sceneId === ctx.sceneId && found.place.note === ctx.note && !found.place.title && found.place.block === pair.base && found.place.start === start && found.place.end === end) {
            changes.push(change);
            lastEnd = end;
            placed = true;
            break;
          }
        }
        if (placed) break;
        // the place is not told apart from another: the next change is taken in, with the text between them
        if (k + 1 < edits.length) {
          end = edits[k + 1].end;
          newEnd = edits[k + 1].newEnd;
          k++;
          continue;
        }
        whole();
        return;
      }
    }
  };

  // The paragraphs put in or taken out make a change of whole paragraphs. A paragraph that was changed beside them is in that change
  // (as it was and as it is): two changes that touch each other would make the second one obsolete as soon as the first is accepted.
  const absorbed = new Set<number>();
  pairs.forEach((p, k) => {
    if (p.kind !== "mod" || p.segs.every((s) => s.kind === "keep")) return;
    const near = [pairs[k - 1], pairs[k + 1]];
    if (near.some((n) => n && (n.kind === "del" || n.kind === "ins"))) absorbed.add(k);
  });
  const inStretch = (k: number) => pairs[k].kind === "del" || pairs[k].kind === "ins" || absorbed.has(k);
  let i = 0;
  let prevBase = -1; // the last paragraph of the base that stays
  let prevPair: ParaPair | null = null;
  while (i < pairs.length) {
    const pair = pairs[i];
    if (!inStretch(i)) {
      if (pair.kind === "mod" && pair.segs.some((s) => s.kind !== "keep")) inside(pair);
      if (pair.kind !== "ins" && pair.kind !== "del") prevBase = pair.base;
      prevPair = pair;
      i++;
      continue;
    }
    let end = i;
    while (end < pairs.length && inStretch(end)) end++;
    const run = pairs.slice(i, end);
    const nextPair = end < pairs.length ? pairs[end] : null;
    i = end;
    const baseIndexes = run.filter((p): p is Exclude<ParaPair, { kind: "ins" }> => p.kind !== "ins").map((p) => p.base);
    const after = run.filter((p) => p.kind !== "del").map((p) => proposed[(p as Extract<ParaPair, { prop: number }>).prop]);
    const s = baseIndexes.length ? baseIndexes[0] : prevBase + 1;
    // the words that tell the gap must not be where a change of the paragraph beside it is
    let lo = 0;
    if (prevPair && prevPair.kind === "mod") lo = editBounds(prevPair.segs)?.last ?? 0;
    let hi = Infinity;
    if (nextPair && nextPair.kind === "mod") hi = editBounds(nextPair.segs)?.first ?? Infinity;
    if (!wholeParagraphs(s, baseIndexes.length, after, lo, hi)) unplaced++;
    // (the paragraphs of the stretch are not "the paragraph before" of what follows: the words around are the ones after it)
    const last = [...run].reverse().find((p) => p.kind !== "ins") as Exclude<ParaPair, { kind: "ins" }> | undefined;
    if (last) prevBase = last.base;
    prevPair = run[run.length - 1];
  }
  return { changes, unplaced };
}

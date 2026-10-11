// Revising in PersonalVision (BACKLOG.md, B39): what the author changed in the text of a scene, as the proposals that Claude and the
// readers of a Word document make. Pure: it takes the paragraphs of the scene as the files hold them (the base) and as the editor
// holds them (what was typed), and says which paragraphs are the same, which were changed (and how, word by word), which were put in
// and which were taken out. The proposals themselves are made from this by `changes.ts`; the editor draws it (`revisionPlugin`).
import { alignParagraphs, key } from "$lib/import/revisions";
import { blockText } from "$lib/search/engine";

/** A stretch of the text of a paragraph: kept, taken out (`del`, it is in the base) or put in (`ins`, it is in the proposal). */
export type DiffSeg = { kind: "keep" | "del" | "ins"; text: string };

export type ParaPair =
  | { kind: "same"; base: number; prop: number }
  | { kind: "mod"; base: number; prop: number; segs: DiffSeg[] }
  | { kind: "del"; base: number }
  | { kind: "ins"; prop: number };

/** Words, the spaces between them, and each mark of punctuation: what a diff compares (an apostrophe is part of a word). */
const TOKEN = /\s+|[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu;
export const tokens = (text: string): string[] => text.match(TOKEN) ?? [];

/** The longest common run of two lists, as, for each item of `a`, the index of its partner in `b` (or -1). */
function lcs(a: string[], b: string[]): number[] {
  const out = new Array<number>(a.length).fill(-1);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) {
    out[head] = head;
    head++;
  }
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) {
    out[a.length - 1 - tail] = b.length - 1 - tail;
    tail++;
  }
  const n = a.length - head - tail;
  const m = b.length - head - tail;
  if (n === 0 || m === 0) return out;
  if (n * m > 4_000_000) return out; // (too much to compare: what is between the two ends is one change)
  const width = m + 1;
  const table = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * width + j] = a[head + i] === b[head + j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[head + i] === b[head + j]) out[head + i++] = head + j++;
    else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
    else j++;
  }
  return out;
}

/** How much of two texts they have in common, from 0 to 1 (the words that stay, over all the words). */
function similarity(a: string, b: string): number {
  const x = tokens(a).filter((t) => t.trim());
  const y = tokens(b).filter((t) => t.trim());
  if (!x.length && !y.length) return 1;
  if (!x.length || !y.length) return 0;
  const common = lcs(x, y).filter((k) => k >= 0).length;
  return (2 * common) / (x.length + y.length);
}

/**
 * The words that changed between two texts, as stretches: kept, taken out, put in (each change is one deleted stretch, then one
 * inserted stretch). Two changes with only spaces between them are one: a sentence rewritten is one change, not one for each word.
 */
export function wordDiff(before: string, after: string): DiffSeg[] {
  const a = tokens(before);
  const b = tokens(after);
  const partner = lcs(a, b);
  type Block = { keep: string } | { del: string; ins: string };
  const blocks: Block[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && partner[i] === j) {
      let text = "";
      while (i < a.length && partner[i] === j) {
        text += a[i];
        i++;
        j++;
      }
      blocks.push({ keep: text });
      continue;
    }
    // a change: everything up to the next token that is kept
    let del = "";
    let ins = "";
    while (i < a.length && partner[i] < 0) del += a[i++];
    const next = i < a.length ? partner[i] : b.length;
    while (j < next) ins += b[j++];
    blocks.push({ del, ins });
  }
  // [change][only spaces][change] is one change
  const merged: Block[] = [];
  for (let k = 0; k < blocks.length; k++) {
    const block = blocks[k];
    const prev = merged[merged.length - 1];
    const following = blocks[k + 1];
    if ("keep" in block && !block.keep.trim() && prev && "del" in prev && following && "del" in following) {
      prev.del += block.keep + following.del;
      prev.ins += block.keep + following.ins;
      k++; // (the change that follows is in the one before)
      continue;
    }
    merged.push({ ...block });
  }
  const segs: DiffSeg[] = [];
  for (const block of merged) {
    if ("keep" in block) {
      if (block.keep) segs.push({ kind: "keep", text: block.keep });
    } else {
      if (block.del) segs.push({ kind: "del", text: block.del });
      if (block.ins) segs.push({ kind: "ins", text: block.ins });
    }
  }
  return segs;
}

const SIMILAR = 0.45;

/** The paragraphs of a gap, base `a` and proposed `b`, paired in order when they are alike enough to be the same paragraph changed. */
function pairGap(a: { i: number; text: string }[], b: { j: number; text: string }[], out: ParaPair[]) {
  const n = a.length;
  const m = b.length;
  if (!n || !m) {
    for (const x of a) out.push({ kind: "del", base: x.i });
    for (const y of b) out.push({ kind: "ins", prop: y.j });
    return;
  }
  // the pairs that keep the order and add up to the most likeness (n and m are small: a few paragraphs)
  const sim: number[][] = a.map((x) => b.map((y) => similarity(x.text, y.text)));
  const best: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const take = sim[i][j] >= SIMILAR ? sim[i][j] + best[i + 1][j + 1] : -1;
      best[i][j] = Math.max(take, best[i + 1][j], best[i][j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  const pending: ParaPair[] = [];
  const flushPending = () => {
    out.push(...pending);
    pending.length = 0;
  };
  while (i < n || j < m) {
    if (i < n && j < m && sim[i][j] >= SIMILAR && best[i][j] === sim[i][j] + best[i + 1][j + 1]) {
      flushPending();
      const segs = wordDiff(a[i].text, b[j].text);
      out.push({ kind: "mod", base: a[i].i, prop: b[j].j, segs });
      i++;
      j++;
    } else if (i < n && (j >= m || best[i][j] === best[i + 1][j])) {
      pending.push({ kind: "del", base: a[i].i });
      i++;
    } else {
      pending.push({ kind: "ins", prop: b[j].j });
      j++;
    }
  }
  flushPending();
}

/**
 * The paragraphs of the base put beside those of the proposal, in reading order. A paragraph whose text did not change is `same`
 * (even if its bold or italic did: the emphasis is not followed here).
 */
export function diffBlocks(base: string[], proposed: string[]): ParaPair[] {
  const textOf = (md: string) => blockText(md);
  const a = base.map(textOf);
  const b = proposed.map(textOf);
  const partner = alignParagraphs(a.map(key), b.map(key));
  const out: ParaPair[] = [];
  let ia = 0;
  let ib = 0;
  const gap = (a1: number, b1: number) => {
    const left: { i: number; text: string }[] = [];
    const right: { j: number; text: string }[] = [];
    for (let i = ia; i < a1; i++) left.push({ i, text: a[i] });
    for (let j = ib; j < b1; j++) right.push({ j, text: b[j] });
    pairGap(left, right, out);
  };
  for (let i = 0; i < a.length; i++) {
    const j = partner[i];
    if (j < 0) continue;
    gap(i, j);
    // (the same words, but not the same characters: a space of another kind, an apostrophe: a change like another)
    out.push(a[i] === b[j] ? { kind: "same", base: i, prop: j } : { kind: "mod", base: i, prop: j, segs: wordDiff(a[i], b[j]) });
    ia = i + 1;
    ib = j + 1;
  }
  gap(a.length, b.length);
  return out;
}

/** Whether the proposal differs from the base in the words (not counting the emphasis). */
export const hasChanges = (pairs: ParaPair[]): boolean => pairs.some((p) => p.kind !== "same" && !(p.kind === "mod" && p.segs.every((s) => s.kind === "keep")));

// ---------- from the coordinates of the files to those of the editor, and back ----------

export type Spot = { block: number; offset: number };

/** Where a place in the text as the files hold it is in the text as the editor holds it, and the other way round. */
export class SceneMap {
  private byBase = new Map<number, ParaPair>();
  private byProp = new Map<number, ParaPair>();
  readonly identity: boolean;

  constructor(readonly pairs: ParaPair[]) {
    for (const p of pairs) {
      if (p.kind !== "ins") this.byBase.set(p.base, p);
      if (p.kind !== "del") this.byProp.set(p.prop, p);
    }
    this.identity = pairs.every((p) => p.kind === "same" && p.base === p.prop);
  }

  /** A place of the base in the proposal: null when its paragraph is taken out; a place inside what was taken out is where it was. */
  toProposed(block: number, offset: number): Spot | null {
    const p = this.byBase.get(block);
    if (!p || p.kind === "del" || p.kind === "ins") return null;
    if (p.kind === "same") return { block: p.prop, offset };
    let b = 0;
    let q = 0;
    for (const s of p.segs) {
      if (s.kind === "keep") {
        if (offset <= b + s.text.length) return { block: p.prop, offset: q + (offset - b) };
        b += s.text.length;
        q += s.text.length;
      } else if (s.kind === "del") {
        if (offset <= b + s.text.length) return { block: p.prop, offset: q };
        b += s.text.length;
      } else q += s.text.length;
    }
    return { block: p.prop, offset: q };
  }

  /** A place of the proposal in the base: null when its paragraph is put in; a place inside what was put in is where it was put. */
  toBase(block: number, offset: number): Spot | null {
    const p = this.byProp.get(block);
    if (!p || p.kind === "ins" || p.kind === "del") return null;
    if (p.kind === "same") return { block: p.base, offset };
    let b = 0;
    let q = 0;
    for (const s of p.segs) {
      if (s.kind === "keep") {
        if (offset <= q + s.text.length) return { block: p.base, offset: b + (offset - q) };
        b += s.text.length;
        q += s.text.length;
      } else if (s.kind === "ins") {
        if (offset <= q + s.text.length) return { block: p.base, offset: b };
        q += s.text.length;
      } else b += s.text.length;
    }
    return { block: p.base, offset: b };
  }
}

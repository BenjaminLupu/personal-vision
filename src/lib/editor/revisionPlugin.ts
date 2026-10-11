// Revising in PersonalVision (BACKLOG.md, B39), in the editor of a scene. While the mode "Propose changes" is on, the editor holds the text
// as the author has typed it, and the files hold the text before: this plugin keeps the two side by side (what differs: which paragraph
// is which, and where each word moved), and draws what the author changed as a reviser's change is drawn in Word: what was put in in
// green, what was taken out still there, struck through in red. With the mode off it does nothing (the state is null).
import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { docToBlocks } from "./convert";
import { positionIn, textblocks, offsetIn } from "./positions";
import { doc } from "$lib/stores/document.svelte";
import { blockText } from "$lib/search/engine";
import { revise } from "$lib/stores/revise.svelte";
import { exchange } from "$lib/stores/exchange.svelte";
import { diffBlocks, SceneMap, type ParaPair } from "$lib/revision/diff";

type RevisionState = { pairs: ParaPair[]; map: SceneMap } | null;

export const revisionKey = new PluginKey<RevisionState>("revision");

// (the last comparison is kept: the same text is not compared twice)
let last: { base: string; proposed: string; pairs: ParaPair[] } | null = null;

function compare(base: string[], proposed: string[]): ParaPair[] {
  const b = base.join("\u0001");
  const p = proposed.join("\u0001");
  if (last && last.base === b && last.proposed === p) return last.pairs;
  const pairs = diffBlocks(base, proposed);
  last = { base: b, proposed: p, pairs };
  return pairs;
}

function compute(sceneId: string, state: EditorState, noteLabel?: string): RevisionState {
  if (!revise.on) return null;
  const scene = doc.findScene(sceneId);
  if (!scene) return null;
  const base = noteLabel === undefined ? scene.paragraphs : scene.notes?.find((n) => n.label === noteLabel)?.paragraphs;
  if (!base) return null;
  const pairs = compare(base, docToBlocks(state.doc, noteLabel === undefined ? {} : { empty: false }));
  return { pairs, map: new SceneMap(pairs) };
}

/** How the text of the files is laid on the text of the editor, when there is a difference (null: they are the same, or the mode is off). */
export function sceneMap(state: EditorState): SceneMap | null {
  const map = revisionKey.getState(state)?.map;
  return map && !map.identity ? map : null;
}

/** The position, in the document of the editor, of a place of the text of the files (null: the text there was taken out, or is not there). */
export function positionOf(state: EditorState, block: number, offset: number, end: boolean): number | null {
  const map = sceneMap(state);
  let b = block;
  let o = offset;
  if (map) {
    const spot = map.toProposed(block, offset);
    if (!spot) return null;
    b = spot.block;
    o = spot.offset;
  }
  const target = textblocks(state.doc)[b];
  return target ? target.pos + 1 + positionIn(target.node, o, end) : null;
}

/** The place of the text of the files that a position of the editor is at (null: it is in what was put in, or in a paragraph that was). */
export function baseOffsetAt(state: EditorState, pos: number): { block: number; offset: number } | null {
  const blocks = textblocks(state.doc);
  const at = blocks.findIndex((b) => pos >= b.pos && pos <= b.pos + b.node.nodeSize);
  if (at < 0) return null;
  const offset = offsetIn(blocks[at].node, pos - blocks[at].pos - 1);
  const map = sceneMap(state);
  if (!map) return { block: at, offset };
  return map.toBase(at, offset);
}

function deletedText(text: string, block: boolean, key?: string, classes = ""): HTMLElement {
  const el = document.createElement(block ? "div" : "span");
  el.className = (block ? "chg-del chg-del-block" : "chg-del") + classes;
  el.setAttribute("contenteditable", "false");
  el.dataset.revision = "del";
  if (key) el.dataset.chg = key;
  if (block) {
    const p = document.createElement("p");
    p.textContent = text || "\u00a0";
    el.append(p);
  } else {
    el.textContent = text;
  }
  return el;
}

/** `noteLabel`: the editor is the one of a footnote (its paragraphs are the text of the note). */
export function revisionPlugin(sceneId: string, noteLabel?: string): Plugin<RevisionState> {
  return new Plugin<RevisionState>({
    key: revisionKey,
    state: {
      init: (_config, state) => compute(sceneId, state, noteLabel),
      apply: (tr, value, _old, state) => (tr.docChanged || tr.getMeta("revision") ? compute(sceneId, state, noteLabel) : value)
    },
    props: {
      decorations(state) {
        const current = revisionKey.getState(state);
        if (!current || current.map.identity) return null;
        const blocks = textblocks(state.doc);
        const decorations: Decoration[] = [];
        const pairs = current.pairs;
        // which waiting proposal each stretch is (so that the bar in the margin, the frame and the small buttons of the proposal find it)
        const keys = new Map<string, string>();
        for (const item of exchange.placed) {
          if (item.place!.sceneId !== sceneId || item.place!.note !== noteLabel || !revise.isMineName(item.batch)) continue;
          const place = item.place!;
          if (place.count !== undefined) for (let i = 0; i < Math.max(place.count, 1); i++) keys.set(`p:${place.block + i}`, item.key);
          else if (!place.title && !item.change.call) keys.set(`i:${place.block}:${place.start}`, item.key);
        }
        const currentKey = exchange.current?.key;
        const hotKey = exchange.hotKey;
        const classesOf = (key: string | undefined) => (key && key === currentKey ? " chg-current" : "") + (key && key === hotKey ? " hot" : "");
        const attrsOf = (key: string | undefined, extra: Record<string, string>) => (key ? { ...extra, "data-chg": key } : extra);
        let baseBefore = 0; // the number of paragraphs of the files that are before the pair
        pairs.forEach((pair, k) => {
          if (pair.kind === "same") {
            baseBefore = pair.base + 1;
            return;
          }
          if (pair.kind === "mod") {
            baseBefore = pair.base + 1;
            const target = blocks[pair.prop];
            if (!target) return;
            const whole = keys.get(`p:${pair.base}`);
            let q = 0;
            let b = 0;
            for (const seg of pair.segs) {
              const key = whole ?? keys.get(`i:${pair.base}:${b}`);
              if (seg.kind === "keep") {
                q += seg.text.length;
                b += seg.text.length;
              } else if (seg.kind === "ins") {
                const from = target.pos + 1 + positionIn(target.node, q, false);
                const to = target.pos + 1 + positionIn(target.node, q + seg.text.length, true);
                if (to > from) decorations.push(Decoration.inline(from, to, attrsOf(key, { class: "chg-ins" + classesOf(key), "data-revision": "ins" })));
                q += seg.text.length;
              } else {
                const at = target.pos + 1 + positionIn(target.node, q, true);
                const text = seg.text;
                const classes = classesOf(key);
                decorations.push(Decoration.widget(at, () => deletedText(text, false, key, classes), { side: -1, key: `del:${pair.prop}:${q}:${text}:${key ?? ""}:${classes}` }));
                b += seg.text.length;
              }
            }
            return;
          }
          if (pair.kind === "ins") {
            const target = blocks[pair.prop];
            // (the paragraphs put in at the place `baseBefore` of the files are one change)
            const key = keys.get(`p:${baseBefore}`) ?? keys.get(`p:${baseBefore - 1}`);
            if (target) decorations.push(Decoration.node(target.pos, target.pos + target.node.nodeSize, attrsOf(key, { class: "chg-ins-block" + classesOf(key), "data-revision": "ins" })));
            return;
          }
          // a paragraph taken out: it is still there, struck through, before the paragraph that follows it
          const following = pairs.slice(k + 1).find((p) => p.kind !== "del") as Exclude<ParaPair, { kind: "del" }> | undefined;
          const target = following ? blocks[following.prop] : undefined;
          const at = target ? target.pos : state.doc.content.size;
          const scene = doc.findScene(sceneId);
          const source = noteLabel === undefined ? scene?.paragraphs : scene?.notes?.find((n) => n.label === noteLabel)?.paragraphs;
          const text = blockText(source?.[pair.base] ?? "");
          const key = keys.get(`p:${pair.base}`);
          const classes = classesOf(key);
          decorations.push(Decoration.widget(at, () => deletedText(text, true, key, classes), { side: -1, key: `delp:${pair.base}:${text}:${key ?? ""}:${classes}` }));
          baseBefore = pair.base + 1;
        });
        return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
      }
    }
  });
}

// The search of the novel (GUIDE.md, A4): what is asked, what is found, which
// occurrence is the current one. The panel sets it, the editors highlight it,
// the navigation counts it.
import { doc } from "./document.svelte";
import { rightTabs } from "./rightTabs.svelte";
import { activeEditor } from "./activeEditor.svelte";
import { makeMatcher, searchChapters, type Hit, type SearchOptions } from "$lib/search/engine";

class SearchStore {
  query = $state("");
  replacement = $state("");
  options = $state<SearchOptions>({ caseSensitive: false, wholeWord: false, regex: false, ignoreAccents: true });

  private built = $derived(makeMatcher(this.query, this.options));
  matcher = $derived(this.built.matcher);
  /** Why the search cannot run (an unreadable regular expression), or "". */
  error = $derived(this.built.error ?? "");
  /** Every occurrence in the loaded chapters, in reading order. */
  hits = $derived(searchChapters(doc.chapters, this.matcher));

  /** Which occurrence is the current one (an index in `hits`, kept inside its bounds). */
  private at = $state(0);
  index = $derived(this.hits.length ? Math.min(Math.max(this.at, 0), this.hits.length - 1) : -1);
  current = $derived<Hit | null>(this.index >= 0 ? this.hits[this.index] : null);

  perScene = $derived(count(this.hits, (h) => h.sceneId));
  perChapter = $derived(count(this.hits, (h) => h.chapterId));

  /** A global replacement can be undone (the command is offered in the panel). */
  hasGlobalUndo = $state(false);

  /** Asks the panel to put the focus in the search field (Ctrl+F). */
  focusRequest = $state(0);

  /** Opens the search tab and puts the focus in its field; a selection in the text becomes the query. */
  open() {
    const view = activeEditor.view;
    const sel = view?.state.selection;
    const picked = view && sel && !sel.empty ? view.state.doc.textBetween(sel.from, sel.to, " ") : "";
    if (picked && picked.length <= 200) this.query = picked;
    rightTabs.openTab("search");
    this.focusRequest++;
  }
  select(index: number) {
    this.at = index;
  }
  /** Moves to the next (1) or previous (-1) occurrence, going round at the ends. */
  step(delta: 1 | -1) {
    const n = this.hits.length;
    if (n) this.at = (this.index + delta + n) % n;
  }
  /** Makes the first occurrence after a place — a block of a scene and an offset in its text — the current one. */
  selectAfter(sceneId: string, block: number, offset: number) {
    const order = sceneOrder();
    const here = order.get(sceneId) ?? 0;
    const found = this.hits.findIndex((h) => {
      const rank = order.get(h.sceneId) ?? 0;
      return rank > here || (rank === here && (h.block > block || (h.block === block && h.start >= offset)));
    });
    this.at = found >= 0 ? found : 0;
  }
  /** The occurrence to start from: the first one in the scene where the cursor is or after
   * it, else the first of the novel. */
  nearest(): number {
    if (!this.hits.length) return 0;
    const order = sceneOrder();
    const from = order.get(doc.currentSceneId) ?? 0;
    const found = this.hits.findIndex((h) => (order.get(h.sceneId) ?? 0) >= from);
    return found >= 0 ? found : 0;
  }
}

/** Each scene's rank in the novel. */
function sceneOrder(): Map<string, number> {
  const order = new Map<string, number>();
  for (const c of doc.chapters) for (const s of c.scenes) order.set(s.id, order.size);
  return order;
}

function count(hits: Hit[], key: (h: Hit) => string): Map<string, number> {
  const out = new Map<string, number>();
  for (const h of hits) out.set(key(h), (out.get(key(h)) ?? 0) + 1);
  return out;
}

export const search = new SearchStore();

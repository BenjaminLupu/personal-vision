// The Dictionary tab (French): the word looked up, what the dictionary says of it, and the words looked up before. The data is in the program
// (see `dictionary.rs`), so it works with no network.
import * as api from "$lib/project/api";
import { rightTabs } from "./rightTabs.svelte";
import type { Lookup } from "$lib/dictionary/model";

const KEPT = 30;

class DictionaryStore {
  /** The text in the field of the tab. */
  query = $state("");
  result = $state.raw<Lookup | null>(null);
  loading = $state(false);
  error = $state("");
  /** The words looked up, the last one first. */
  history = $state<string[]>([]);
  /** The request in progress: an answer that comes after a newer request is not shown. */
  private seq = 0;
  /** Asked to the tab by a word of the text: the field takes the focus. */
  focusRequest = $state(0);

  /** Looks a word up (the field takes it, the tab shows the answer). */
  async search(word: string) {
    const w = word.trim();
    this.query = w;
    if (!w) {
      this.result = null;
      this.error = "";
      return;
    }
    const mine = ++this.seq;
    this.loading = true;
    this.error = "";
    try {
      const found = await api.dictionaryLookup(w);
      if (mine !== this.seq) return;
      this.result = found;
      this.history = [w, ...this.history.filter((h) => h !== w)].slice(0, KEPT);
    } catch (e) {
      if (mine === this.seq) {
        this.result = null;
        this.error = api.describeError(e);
      }
    } finally {
      if (mine === this.seq) this.loading = false;
    }
  }

  /** The tab comes out on a word (the menu of the text). */
  open(word: string) {
    rightTabs.openTab("dictionary");
    this.focusRequest++;
    void this.search(word);
  }

  clearHistory() {
    this.history = [];
  }
}

export const dictionary = new DictionaryStore();

// The window of the import (BACKLOG.md, B28 to B31): three lines — the Word document, the file of correspondence of the
// styles (optional) and the folder of the new project — and the buttons Import and Cancel. This holds what is chosen; the
// window (components/shell/ImportDialog.svelte) shows it and the session (project/session.ts) does the import.
import * as api from "$lib/project/api";
import { parseStyleMap } from "$lib/import/styleMap";
import type { StyleMap } from "$lib/import/docx";

const STYLE_MAP_KEY = "pv-import-style-map";

/** The file of correspondence that was chosen last, so that the box opens where it is (the line starts empty all the same). */
function lastStyleMap(): string | undefined {
  try {
    return localStorage.getItem(STYLE_MAP_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}
function rememberStyleMap(path: string) {
  try {
    localStorage.setItem(STYLE_MAP_KEY, path);
  } catch {
    /* unavailable: it will not be remembered */
  }
}

class ImportDialog {
  open = $state(false);
  docx = $state<string | null>(null);
  /** The file of correspondence, read: its path, the styles it gives, what was not understood in it; or why it cannot be used. */
  styleMap = $state<{ file: string; map: StyleMap; problems: string[] } | null>(null);
  styleMapError = $state<string | null>(null);
  folder = $state<string | null>(null);
  /** The tracked changes of the document are kept as proposals (the text is the text before them); else they are accepted. */
  revisions = $state(true);
  busy = $state(false);
  /** Why the import did not happen (reading the document, writing the project). */
  error = $state<string | null>(null);

  /** Both the document and the folder are chosen, and the file of correspondence, if there is one, can be used. */
  ready = $derived(this.docx !== null && this.folder !== null && !this.styleMapError && !this.busy);

  show() {
    this.docx = null;
    this.styleMap = null;
    this.styleMapError = null;
    this.folder = null;
    this.error = null;
    this.busy = false;
    this.open = true;
  }
  close() {
    if (this.busy) return;
    this.open = false;
  }

  async pickDocx() {
    const file = await api.pickDocxFile();
    if (file) {
      this.docx = file;
      this.error = null;
    }
  }

  async pickStyleMap() {
    const file = await api.pickStyleMapFile(lastStyleMap());
    if (!file) return;
    this.error = null;
    try {
      const parsed = parseStyleMap(await api.readTextFile(file));
      this.styleMap = { file, ...parsed };
      this.styleMapError = null;
      rememberStyleMap(file);
    } catch (e) {
      // the file is shown, with what is wrong with it; the import waits for another file or for none
      this.styleMap = { file, map: { title: [], chapter: [], scene: [], asterism: [] }, problems: [] };
      this.styleMapError = api.describeError(e);
    }
  }
  clearStyleMap() {
    this.styleMap = null;
    this.styleMapError = null;
  }

  async pickFolder(title: string) {
    const folder = await api.pickProjectFolder(title);
    if (folder) {
      this.folder = folder;
      this.error = null;
    }
  }
}

export const importDialog = new ImportDialog();

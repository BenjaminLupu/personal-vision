// The window of the import (BACKLOG.md, B28 to B31, B71): the Word document, the role of each of its styles, and the folder of the
// new project, with the buttons Import and Cancel. This holds what is chosen; the window (components/shell/ImportDialog.svelte)
// shows it and the session (project/session.ts) does the import.
import * as api from "$lib/project/api";
import { rowsFromModel, styleMapFromRows, type RoleChoice, type StyleRow } from "$lib/import/styleRoles";
import type { StyleMap } from "$lib/import/docx";

class ImportDialog {
  open = $state(false);
  docx = $state<string | null>(null);
  /** The styles of the document, each with the role it will be given (null: the document is not read yet). */
  rows = $state<StyleRow[] | null>(null);
  /** The document is being read, to list its styles. */
  reading = $state(false);
  folder = $state<string | null>(null);
  busy = $state(false);
  /** Why the import did not happen (reading the document, writing the project). */
  error = $state<string | null>(null);

  /** Both the document and the folder are chosen, and the document has been read. */
  ready = $derived(this.docx !== null && this.rows !== null && this.folder !== null && !this.reading && !this.busy);

  /** The correspondence that the roles chosen make. */
  styleMap(): StyleMap | null {
    return this.rows ? styleMapFromRows(this.rows) : null;
  }

  show() {
    this.docx = null;
    this.rows = null;
    this.reading = false;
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
    if (!file) return;
    this.docx = file;
    this.error = null;
    this.rows = null;
    this.reading = true;
    try {
      const rows = rowsFromModel(await api.importDocx(file));
      // (another document may have been chosen while this one was read)
      if (this.docx === file) this.rows = rows;
    } catch (e) {
      if (this.docx === file) {
        this.docx = null;
        this.error = api.describeError(e);
      }
    } finally {
      this.reading = false;
    }
  }

  setRole(name: string, role: RoleChoice) {
    const row = this.rows?.find((r) => r.name === name);
    if (row) {
      row.role = role;
      row.toCheck = false; // (chosen by the author: nothing more to check)
    }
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

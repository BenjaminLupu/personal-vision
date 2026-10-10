// Chapters that were changed directly while Claude was working, without going through the proposals (the application saw
// the file change under its lock). Each is kept with the text it had before, so that the author can put it back: the banner of
// the page (components/editor/DirectEditBanner.svelte) offers it, and project/session.ts does it.
export type DirectEdit = { filename: string; before: string };

class DirectEdits {
  list = $state<DirectEdit[]>([]);

  /** A chapter was changed: the text it had is kept: the first one only, however many times Claude writes it. */
  note(filename: string, before: string) {
    if (this.list.some((e) => e.filename === filename)) return;
    this.list = [...this.list, { filename, before }];
  }

  clear() {
    this.list = [];
  }
}

export const directEdits = new DirectEdits();

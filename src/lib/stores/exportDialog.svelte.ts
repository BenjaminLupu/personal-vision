// The window of the export, shown only when proposals are waiting (BACKLOG.md, B38): whether they go in the Word document as
// tracked changes, which ones (Claude's, a Word document's) and whether their reasons become comments. The export asks
// (`ask`) and goes on with the answer; Cancel answers null.
const KEY = "pv-export-proposals";

/** What the author chose last, so that the window opens as it was left (it starts with nothing included). */
function remembered(): { include: boolean; comments: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { include: v.include === true, comments: v.comments !== false };
  } catch {
    return { include: false, comments: true };
  }
}

export type ExportChoice = { claude: boolean; word: boolean; comments: boolean };

class ExportDialog {
  open = $state(false);
  /** How many proposals wait from Claude and from a Word document. */
  claude = $state(0);
  word = $state(0);
  /** Some of them give a reason, which can be a comment. */
  reasons = $state(false);
  /** Some proposals no longer fit the text: they cannot be exported. */
  lost = $state(0);

  include = $state(false);
  withClaude = $state(true);
  withWord = $state(true);
  comments = $state(true);

  private resolve: ((choice: ExportChoice | null) => void) | null = null;

  ask(counts: { claude: number; word: number; reasons: boolean; lost: number }): Promise<ExportChoice | null> {
    this.claude = counts.claude;
    this.word = counts.word;
    this.reasons = counts.reasons;
    this.lost = counts.lost;
    const last = remembered();
    this.include = last.include;
    this.comments = last.comments;
    this.withClaude = counts.claude > 0;
    this.withWord = counts.word > 0;
    this.open = true;
    return new Promise((resolve) => (this.resolve = resolve));
  }

  confirm() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ include: this.include, comments: this.comments }));
    } catch {
      /* unavailable: it will not be remembered */
    }
    const choice: ExportChoice | null = this.include && (this.withClaude || this.withWord) ? { claude: this.withClaude && this.claude > 0, word: this.withWord && this.word > 0, comments: this.comments && this.reasons } : { claude: false, word: false, comments: false };
    this.finish(choice);
  }

  cancel() {
    this.finish(null);
  }

  private finish(choice: ExportChoice | null) {
    this.open = false;
    this.resolve?.(choice);
    this.resolve = null;
  }
}

export const exportDialog = new ExportDialog();

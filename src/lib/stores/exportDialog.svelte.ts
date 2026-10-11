// The window of the export, shown when proposals are waiting (BACKLOG.md, B38) or when the project has comments (B32): whether the
// proposals go in the Word document as tracked changes, which ones (Claude's, a Word document's), whether their reasons become
// comments, and whether the comments of the project go in as comments of the margin. The export asks (`ask`) and goes on with the
// answer; Cancel answers null.
const KEY = "pv-export-proposals";

/** What the author chose last, so that the window opens as it was left (it starts with nothing included). */
function remembered(): { include: boolean; comments: boolean; project: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { include: v.include === true, comments: v.comments !== false, project: v.project !== false };
  } catch {
    return { include: false, comments: true, project: true };
  }
}

/** `projectComments`: the comments of the project go in the document (with their replies; a closed thread is resolved). */
export type ExportChoice = { claude: boolean; word: boolean; comments: boolean; projectComments: boolean };

class ExportDialog {
  open = $state(false);
  /** How many proposals wait from Claude and from a Word document. */
  claude = $state(0);
  word = $state(0);
  /** Some of them give a reason, which can be a comment. */
  reasons = $state(false);
  /** Some proposals no longer fit the text: they cannot be exported. */
  lost = $state(0);
  /** The comments of the project (threads), and how many of them are closed. */
  threads = $state(0);
  closed = $state(0);

  include = $state(false);
  withClaude = $state(true);
  withWord = $state(true);
  comments = $state(true);
  withThreads = $state(true);

  private resolve: ((choice: ExportChoice | null) => void) | null = null;

  ask(counts: { claude: number; word: number; reasons: boolean; lost: number; threads: number; closed: number }): Promise<ExportChoice | null> {
    this.claude = counts.claude;
    this.word = counts.word;
    this.reasons = counts.reasons;
    this.lost = counts.lost;
    this.threads = counts.threads;
    this.closed = counts.closed;
    const last = remembered();
    this.include = last.include;
    this.comments = last.comments;
    this.withThreads = last.project;
    this.withClaude = counts.claude > 0;
    this.withWord = counts.word > 0;
    this.open = true;
    return new Promise((resolve) => (this.resolve = resolve));
  }

  confirm() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ include: this.include, comments: this.comments, project: this.withThreads }));
    } catch {
      /* unavailable: it will not be remembered */
    }
    const proposals = this.include && (this.withClaude || this.withWord);
    const choice: ExportChoice = {
      claude: proposals && this.withClaude && this.claude > 0,
      word: proposals && this.withWord && this.word > 0,
      comments: proposals && this.comments && this.reasons,
      projectComments: this.withThreads && this.threads > 0
    };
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

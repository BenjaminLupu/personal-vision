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
export type ExportChoice = { claude: boolean; word: boolean; mine: boolean; comments: boolean; projectComments: boolean };

class ExportDialog {
  open = $state(false);
  /** How many proposals wait from Claude, from a Word document, and from the revisions made in PersonalVision (B39). */
  claude = $state(0);
  word = $state(0);
  mine = $state(0);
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
  withMine = $state(true);
  comments = $state(true);
  withThreads = $state(true);

  private resolve: ((choice: ExportChoice | null) => void) | null = null;
  /** What the author chose last for the box of the proposals (not changed by the window opening with it checked for the revisions made here). */
  private lastInclude = false;

  ask(counts: { claude: number; word: number; mine: number; reasons: boolean; lost: number; threads: number; closed: number }): Promise<ExportChoice | null> {
    this.claude = counts.claude;
    this.word = counts.word;
    this.mine = counts.mine;
    this.reasons = counts.reasons;
    this.lost = counts.lost;
    this.threads = counts.threads;
    this.closed = counts.closed;
    const last = remembered();
    this.lastInclude = last.include;
    this.include = last.include || counts.mine > 0; // (the revisions that were made here go in the document unless they are left out)
    this.comments = last.comments;
    this.withThreads = last.project;
    this.withClaude = counts.claude > 0;
    this.withWord = counts.word > 0;
    this.withMine = counts.mine > 0;
    this.open = true;
    return new Promise((resolve) => (this.resolve = resolve));
  }

  confirm() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ include: this.mine > 0 ? this.lastInclude : this.include, comments: this.comments, project: this.withThreads }));
    } catch {
      /* unavailable: it will not be remembered */
    }
    const proposals = this.include && (this.withClaude || this.withWord || this.withMine);
    const choice: ExportChoice = {
      claude: proposals && this.withClaude && this.claude > 0,
      word: proposals && this.withWord && this.word > 0,
      mine: proposals && this.withMine && this.mine > 0,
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

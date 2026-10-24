// Importing the tracked changes of a Word document that comes back from a reader (BACKLOG.md): they become proposals in
// the open project, to be accepted or refused in the Changes tab like Claude's. Nothing in the text is touched.
import { t, tn } from "$lib/i18n";
import { doc } from "$lib/stores/document.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { exchange } from "$lib/stores/exchange.svelte";
import { rightTabs } from "$lib/stores/rightTabs.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { comments } from "$lib/stores/comments.svelte";
import { parseChapter } from "$lib/project/markdown";
import * as api from "$lib/project/api";
import { buildExport, type ExportChapter } from "$lib/export/docx";
import { serializeBatch, MAX_CHANGES_PER_BATCH } from "$lib/exchange/format";
import { buildRevisions, type ProjectChapter, type Revision, type RevisionReport } from "./revisions";
import { notImported, waitingLine } from "./revisionsText";
import { closedLine } from "./report";
import { commentsFromWord } from "./comments";

const pad = (n: number) => String(n).padStart(2, "0");
/** `2026-10-09-1500`, the way the batches of proposals are named. */
const stamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;

/** What the report says, in a few lines. */
export function reportText(file: string, imported: number, r: RevisionReport, known = 0, comment?: { added: number; replies: number; known: number; closed: number; toAttach: number }): string {
  const lines = [t("Revisions of “{file}”.", { file }), "", waitingLine(imported, r)];
  if (known) lines.push(tn(known, "{n} change was already waiting or already dealt with: it is not brought back.", "{n} changes were already waiting or already dealt with: they are not brought back."));
  if (comment && (comment.added || comment.known)) {
    lines.push("");
    if (comment.added) lines.push(tn(comment.added, "{n} comment was imported, with its replies.", "{n} comments were imported, with their replies."));
    if (comment.replies && !comment.added) lines.push(tn(comment.replies, "{n} new reply was added to the comments that were here.", "{n} new replies were added to the comments that were here."));
    if (comment.closed) lines.push(closedLine(comment.closed));
    if (comment.known) lines.push(tn(comment.known, "{n} comment was already here: it is not brought back.", "{n} comments were already here: they are not brought back."));
    if (comment.toAttach) lines.push(tn(comment.toAttach, "{n} comment could not be put on its words: it is listed under “To be attached” in the Comments tab.", "{n} comments could not be put on their words: they are listed under “To be attached” in the Comments tab."));
  }
  const left = notImported(r);
  if (left.length) lines.push("", t("Not imported:"), ...left.map((l) => `• ${l}`));
  return lines.join(String.fromCharCode(10));
}

/**
 * Writes the changes as proposals in the open project, in as many batches as needed (a batch holds at most MAX_CHANGES_PER_BATCH
 * changes), and opens the Changes tab. `file` is the document they come from.
 */
export async function depositWordChanges(changes: Revision[], file: string) {
  const now = new Date();
  for (let from = 0, n = 1; from < changes.length; from += MAX_CHANGES_PER_BATCH, n++) {
    const part = changes.slice(from, from + MAX_CHANGES_PER_BATCH).map(({ kind: _kind, ...c }) => c);
    let name = `${stamp(now)}-word-${n}`;
    for (let k = 2; exchange.batches.some((b) => b.name.replace(/\.yaml$/, "") === name); k++) name = `${stamp(now)}-word-${n}-${k}`; // (never over a batch that is there)
    await api.writeExchange(`proposals/${name}.yaml`, serializeBatch({ session: "word", by: "Word", source: "word", created: now.toISOString(), request: t("Revisions of “{file}”.", { file }), changes: part }));
  }
  await exchange.refresh();
  if (changes.length) rightTabs.openTab("changes");
}

/** `given`: the document to read, when it is not to be asked for. */
export async function importRevisions(given?: string) {
  const project = doc.project;
  if (!project) {
    toast.show(t("Open a project to import revisions first."));
    return;
  }
  if (!api.inTauri()) {
    toast.show(t("Importing revisions needs the application (not the browser)."));
    return;
  }
  if (exchange.locked) {
    toast.show(t("Claude is working on the text: it is read-only. You can “Take back control” at any time."));
    return;
  }
  const path = given ?? (await api.pickDocxFile());
  if (!path) return;
  activeEditor.flushAll();

  const unreadable = doc.chapters.filter((c) => c.note);
  if (unreadable.length) {
    toast.show(t("Import impossible: “{file}” cannot be read (not UTF-8?).", { file: unreadable[0].filename ?? "" }));
    return;
  }
  const online = doc.chapters.filter((c) => c.unloaded);
  if (online.length) {
    const message = tn(online.length, "{n} chapter is “online only” (OneDrive). Reading it will download it.", "{n} chapters are “online only” (OneDrive). Reading them will download them.");
    if (!(await api.confirmAction(message, t("Import"), t("Import")))) return;
  }

  try {
    const chapters: ProjectChapter[] = [];
    const exported: ExportChapter[] = [];
    for (const [i, c] of doc.chapters.entries()) {
      const source = c.unloaded ? parseChapter(await api.readChapter(c.filename!, true), doc.numbering) : { name: c.name, scenes: c.scenes, raw: c.raw, unnumbered: c.unnumbered, part: c.part };
      const scenes = source.scenes.map((s, j) => ({ id: `c${i}s${j}`, title: s.title, kind: s.kind, paragraphs: [...s.paragraphs], notes: s.notes ? JSON.parse(JSON.stringify(s.notes)) : undefined }));
      chapters.push({ id: `c${i}`, name: source.name, filename: c.filename ?? "", unloaded: false, scenes });
      exported.push({ name: source.name, scenes: scenes.map((s) => ({ kind: s.kind, title: s.title, paragraphs: s.paragraphs, notes: s.notes })), raw: source.raw, unnumbered: source.unnumbered, part: source.part });
    }
    const model = await api.importDocxRevisions(path);
    const built = buildExport({ projectTitle: doc.projectTitle, chapters: exported, numbering: doc.numbering, chapterTitles: doc.chapterTitles, partTitles: doc.partTitles, noChapters: doc.noChapters });
    const built2 = buildRevisions(model, built, chapters, doc.projectTitle);
    // what is already waiting in a batch, or was accepted or refused before, is not brought back (the same document can be imported again)
    const here = new Set([...exchange.batches.flatMap((b) => b.changes.map((c) => c.id)), ...exchange.wordHandled]);
    const changes = built2.changes.filter((c) => !here.has(c.id));
    const report = built2.report;
    const known = built2.changes.length - changes.length;
    const file = path.split(/[\\/]/).pop() ?? "";

    await depositWordChanges(changes, file);
    // the comments of the document: put on their words, not twice
    const read = commentsFromWord(model, built, chapters, doc.projectTitle, { imported: false });
    const merged = comments.addImported(read.comments);
    await comments.flush();
    if (merged.added && !changes.length) rightTabs.openTab("comments");
    await api.showMessage(reportText(file, changes.length, report, known, { ...merged, toAttach: read.report.toAttach }), t("Revisions of a Word document"));
  } catch (e) {
    toast.show(t("Import impossible — {error}", { error: api.describeError(e) }));
  }
}

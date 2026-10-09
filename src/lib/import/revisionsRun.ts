// Importing the tracked changes of a Word document that comes back from a reader (BACKLOG.md): they become proposals in
// the open project, to be accepted or refused in the Changes tab like Claude's. Nothing in the text is touched.
import { t, tn } from "$lib/i18n";
import { doc } from "$lib/stores/document.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { exchange } from "$lib/stores/exchange.svelte";
import { rightTabs } from "$lib/stores/rightTabs.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { parseChapter } from "$lib/project/markdown";
import * as api from "$lib/project/api";
import { buildExport, type ExportChapter } from "$lib/export/docx";
import { serializeBatch, MAX_CHANGES_PER_BATCH } from "$lib/exchange/format";
import { buildRevisions, type ProjectChapter, type RevisionReport } from "./revisions";

const pad = (n: number) => String(n).padStart(2, "0");
/** `2026-10-09-1500`, the way the batches of proposals are named. */
const stamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;

/** What the report says, in a few lines. */
export function reportText(file: string, imported: number, r: RevisionReport, known = 0): string {
  const lines = [
    t("Revisions of “{file}”.", { file }),
    "",
    imported
      ? tn(imported, "{n} change is waiting in the Changes tab", "{n} changes are waiting in the Changes tab") +
        ` (${[tn(r.deletions, "{n} deletion", "{n} deletions"), tn(r.additions, "{n} addition", "{n} additions"), tn(r.modifications, "{n} modification", "{n} modifications")].join(", ")}).`
      : t("No change was imported.")
  ];
  if (known) lines.push(tn(known, "{n} change was already waiting or already dealt with: it is not brought back.", "{n} changes were already waiting or already dealt with: they are not brought back."));
  const left: string[] = [];
  if (r.structural) left.push(tn(r.structural, "{n} change of paragraphs that is not read", "{n} changes of paragraphs that are not read"));
  if (r.inTitles) left.push(tn(r.inTitles, "{n} paragraph in a title", "{n} paragraphs in titles"));
  if (r.inRawTexts) left.push(tn(r.inRawTexts, "{n} paragraph in a raw text", "{n} paragraphs in raw texts"));
  if (r.withNotes) left.push(tn(r.withNotes, "{n} change of a footnote call", "{n} changes of footnote calls"));
  if (r.formatting) left.push(tn(r.formatting, "{n} change of formatting", "{n} changes of formatting"));
  if (r.ambiguous) left.push(tn(r.ambiguous, "{n} passage that cannot be told apart from another one", "{n} passages that cannot be told apart from another one"));
  if (r.tooLong) left.push(tn(r.tooLong, "{n} change that is too long", "{n} changes that are too long"));
  // (a paragraph that is not the one that was exported: the text was changed since the document that was revised)
  const changed = r.differs + r.unmatched;
  if (changed) left.push(tn(changed, "{n} paragraph whose text was modified since the exported document that was revised", "{n} paragraphs whose text was modified since the exported document that was revised"));
  if (left.length) lines.push("", t("Not imported:"), ...left.map((l) => `• ${l}`));
  return lines.join("\n");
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
      const source = c.unloaded ? parseChapter(await api.readChapter(c.filename!, true), doc.numbering) : { name: c.name, scenes: c.scenes, raw: c.raw };
      const scenes = source.scenes.map((s, j) => ({ id: `c${i}s${j}`, title: s.title, kind: s.kind, paragraphs: [...s.paragraphs], notes: s.notes ? JSON.parse(JSON.stringify(s.notes)) : undefined }));
      chapters.push({ id: `c${i}`, name: source.name, filename: c.filename ?? "", unloaded: false, scenes });
      exported.push({ name: source.name, scenes: scenes.map((s) => ({ kind: s.kind, title: s.title, paragraphs: s.paragraphs, notes: s.notes })), raw: source.raw });
    }
    const model = await api.importDocxRevisions(path);
    const built = buildExport({ projectTitle: doc.projectTitle, chapters: exported, numbering: doc.numbering, chapterTitles: doc.chapterTitles, noChapters: doc.noChapters });
    const built2 = buildRevisions(model, built, chapters, doc.projectTitle);
    // what is already waiting in a batch, or was accepted or refused before, is not brought back (the same document can be imported again)
    const here = new Set([...exchange.batches.flatMap((b) => b.changes.map((c) => c.id)), ...exchange.wordHandled]);
    const changes = built2.changes.filter((c) => !here.has(c.id));
    const report = built2.report;
    const known = built2.changes.length - changes.length;
    const file = path.split(/[\\/]/).pop() ?? "";

    // as many batches as needed: a batch holds at most MAX_CHANGES_PER_BATCH changes
    const now = new Date();
    for (let from = 0, n = 1; from < changes.length; from += MAX_CHANGES_PER_BATCH, n++) {
      const part = changes.slice(from, from + MAX_CHANGES_PER_BATCH).map(({ kind: _kind, ...c }) => c);
      let name = `${stamp(now)}-word-${n}`;
      for (let k = 2; exchange.batches.some((b) => b.name.replace(/\.yaml$/, "") === name); k++) name = `${stamp(now)}-word-${n}-${k}`; // (never over a batch that is there)
      await api.writeExchange(`proposals/${name}.yaml`, serializeBatch({ session: "word", by: "Word", source: "word", created: now.toISOString(), request: t("Revisions of “{file}”.", { file }), changes: part }));
    }
    await exchange.refresh();
    if (changes.length) rightTabs.openTab("changes");
    await api.showMessage(reportText(file, changes.length, report, known), t("Revisions of a Word document"));
  } catch (e) {
    toast.show(t("Import impossible — {error}", { error: api.describeError(e) }));
  }
}

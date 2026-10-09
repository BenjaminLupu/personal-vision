// Exporter (GUIDE.md, F1): the whole novel as a Word file, with the default styles of Word. It is the text as the
// editor holds it — typing not yet saved included — that is written; a chapter that is only online (OneDrive) is
// read first, after asking, since reading it downloads it.
import { t, tn } from "$lib/i18n";
import { doc } from "$lib/stores/document.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { settings } from "$lib/stores/settings.svelte";
import { parseChapter } from "$lib/project/markdown";
import * as api from "$lib/project/api";
import { proofingOf } from "$lib/project/meta";
import { buildExport, type ExportChapter } from "./docx";

/** A file name that every system accepts. */
export const safeFileName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "");

/** The date as it is put in a file name: AAAA-MM-JJ (no colons, which file names cannot hold). */
export const dateStamp = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function defaultExportName(projectTitle: string, folderName: string, now = new Date()): string {
  const base = safeFileName(projectTitle.trim() || folderName) || "roman";
  return `${base} - ${dateStamp(now)}.docx`;
}

export async function exportDocx() {
  const project = doc.project;
  if (!project) {
    toast.show(t("Open a project to export first."));
    return;
  }
  activeEditor.flushAll(); // the last typing is in the document

  const unreadable = doc.chapters.filter((c) => c.note);
  if (unreadable.length) {
    toast.show(t("Export impossible: “{file}” cannot be read (not UTF-8?).", { file: unreadable[0].filename ?? "" }));
    return;
  }
  const online = doc.chapters.filter((c) => c.unloaded);
  if (online.length) {
    const message = tn(online.length, "{n} chapter is “online only” (OneDrive). The export will download it.", "{n} chapters are “online only” (OneDrive). The export will download them.");
    if (!(await api.confirmAction(message, t("Export"), t("Export")))) return;
  }

  try {
    const chapters: ExportChapter[] = [];
    for (const c of doc.chapters) {
      if (c.unloaded) {
        const parsed = parseChapter(await api.readChapter(c.filename!, true), doc.numbering);
        chapters.push({ name: parsed.name, scenes: parsed.scenes, raw: parsed.raw });
      } else chapters.push({ name: c.name, scenes: c.scenes, raw: c.raw });
    }
    const model = buildExport({ projectTitle: doc.projectTitle, chapters, numbering: doc.numbering, chapterTitles: doc.chapterTitles, noChapters: doc.noChapters }, settings.author, proofingOf(doc.language));
    const path = await api.pickExportFile(defaultExportName(doc.projectTitle, project.name));
    if (!path) return;
    await api.exportDocx(path, model);
    const file = path.split(/[\\/]/).pop() ?? "";
    // the name of the file is a link: a click opens the document, and the message stays long enough to be reached
    toast.show(t("Novel exported: {file}", { file }), {
      lasts: 8000,
      link: { text: file, run: () => void api.openDocument(path).catch((e) => toast.show(t("Cannot open the document — {error}", { error: api.describeError(e) }))) }
    });
  } catch (e) {
    toast.show(t("Export impossible — {error}", { error: api.describeError(e) }));
  }
}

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
    toast.show(t("Ouvrez d’abord un projet à exporter."));
    return;
  }
  activeEditor.flushAll(); // the last typing is in the document

  const unreadable = doc.chapters.filter((c) => c.note);
  if (unreadable.length) {
    toast.show(t("Export impossible : « {file} » est illisible (fichier non UTF-8 ?).", { file: unreadable[0].filename ?? "" }));
    return;
  }
  const online = doc.chapters.filter((c) => c.unloaded);
  if (online.length) {
    const message = tn(online.length, "{n} chapitre est « en ligne uniquement » (OneDrive). L’export va le télécharger.", "{n} chapitres sont « en ligne uniquement » (OneDrive). L’export va les télécharger.");
    if (!(await api.confirmAction(message, t("Exporter"), t("Exporter")))) return;
  }

  try {
    const chapters: ExportChapter[] = [];
    for (const c of doc.chapters) {
      if (c.unloaded) {
        const parsed = parseChapter(await api.readChapter(c.filename!, true), doc.numbering);
        chapters.push({ name: parsed.name, scenes: parsed.scenes });
      } else chapters.push({ name: c.name, scenes: c.scenes });
    }
    const model = buildExport({ projectTitle: doc.projectTitle, chapters, numbering: doc.numbering, chapterTitles: doc.chapterTitles, noChapters: doc.noChapters }, settings.author);
    const path = await api.pickExportFile(defaultExportName(doc.projectTitle, project.name));
    if (!path) return;
    await api.exportDocx(path, model);
    toast.show(t("Roman exporté : {file}", { file: path.split(/[\\/]/).pop() ?? "" }));
  } catch (e) {
    toast.show(t("Export impossible — {error}", { error: api.describeError(e) }));
  }
}

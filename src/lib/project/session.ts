// Opening a project: reads every local chapter through the backend, parses it,
// and hands the result to the document store. Online-only chapters are listed
// but never read (reading one would download it — GUIDE.md, D1).
import { doc, type Chapter, type Scene } from "$lib/stores/document.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { parseChapter } from "./markdown";
import { parseNumbering, type Numbering } from "./styles";
import * as api from "./api";

/** "03-les-hauts-plateaux.md" → "les hauts plateaux" (all we know of a chapter we cannot read). */
function nameFromFilename(filename: string): string {
  return filename.replace(/\.md$/i, "").replace(/^\d+[-_ ]*/, "").replace(/[-_]+/g, " ") || "…";
}

async function readOne(file: api.ChapterFile, numbering: Numbering): Promise<Chapter> {
  const base = { id: file.filename, filename: file.filename, mounted: false };
  if (file.state === "online-only") {
    return { ...base, name: nameFromFilename(file.filename), unloaded: true, scenes: [] };
  }
  try {
    const parsed = parseChapter(await api.readChapter(file.filename), numbering);
    const scenes: Scene[] = parsed.scenes.map((s, i) => ({ id: `${file.filename}#${i}`, title: s.title, collapsed: false, paragraphs: s.paragraphs }));
    return { ...base, name: parsed.name, unloaded: false, scenes };
  } catch (e) {
    return { ...base, name: nameFromFilename(file.filename), unloaded: false, note: "illisible", scenes: [] };
  }
}

async function load(info: api.ProjectInfo) {
  const { numbering, warning } = parseNumbering(info.styles);
  const chapters = await Promise.all(info.chapters.map((f) => readOne(f, numbering)));
  doc.loadProject({ path: info.path, name: info.name, provider: info.provider }, chapters, numbering);
  const unreadable = chapters.filter((c) => c.note).length;
  if (warning) toast.show(warning);
  else if (unreadable) toast.show(`${unreadable} chapitre(s) illisible(s) (fichier non UTF-8 ?).`);
}

export async function openProject(path: string): Promise<boolean> {
  try {
    await load(await api.openProjectAt(path));
    return true;
  } catch (e) {
    toast.show(api.describeError(e));
    return false;
  }
}

export async function openProjectFromDialog() {
  if (!api.inTauri()) {
    toast.show("L’ouverture d’un projet nécessite l’application (pas le navigateur).");
    return;
  }
  const path = await api.pickProjectFolder();
  if (path) await openProject(path);
}

/** Opens the folder given on the command line, if any, and follows changes
 * made outside the app. Returns a function that stops listening. */
export async function startProjectSession(): Promise<() => void> {
  if (!api.inTauri()) return () => {};
  const startup = await api.startupProject();
  if (startup) await openProject(startup);
  const unlisten = await api.onProjectChanged(async () => {
    if (!doc.project) return;
    if (await openProject(doc.project.path)) toast.show("Projet rechargé : modification externe.");
  });
  return unlisten;
}

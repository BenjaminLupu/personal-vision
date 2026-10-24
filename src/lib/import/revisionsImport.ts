// A Word document with tracked changes, imported as a project (BACKLOG.md): the text of the project is the text as it was
// before the changes (every one of them refused), and each change is a proposal waiting in the Changes tab, as if it came from
// Claude, only it says it comes from Word, from whom and when. Pure: it takes what the backend read and says the files of the
// project and the proposals; the session writes them.
//
// How: the document is read with its changes (`DocxRun.rev`, `DocxPara.mark_rev`); the project is built from the text before
// them, by the import as it is; the proposals are then worked out by the same reading as the changes of a document that comes
// back from a reader (`revisions.ts`), against the project that was just made: its paragraphs are put beside those of the document.
import { buildExport } from "$lib/export/docx";
import { parseChapter } from "$lib/project/markdown";
import { numberingFor } from "$lib/project/styles";
import { buildImport, noteLabel, type DocxModel, type DocxPara, type DocxRun, type ImportOptions, type ImportResult } from "./docx";
import { buildRevisions, type ProjectChapter, type Revision, type RevisionReport } from "./revisions";
import { commentsFromWord, type CommentsReadReport, type ImportedComment } from "./comments";

const isInserted = (r: DocxRun) => r.rev?.kind === "ins";

/**
 * The runs of a paragraph without the stray spaces (no double space, none at either end), as the import tidies a text, but
 * decided on the text as it was before the changes: that is the text of the project, and the places of the changes are counted
 * in it. An inserted text only loses its double spaces. A trailing space that an inserted text follows goes to it.
 */
export function tidyRevisionRuns(runs: DocxRun[]): DocxRun[] {
  const out: DocxRun[] = [];
  let previousEndsWithSpace = true;
  let lastOriginal = -1; // (the place in `out` of the last run of the text as it was)
  for (const run of runs) {
    const inserted = isInserted(run);
    if (run.note) {
      out.push(run);
      if (!inserted) {
        previousEndsWithSpace = false;
        lastOriginal = out.length - 1;
      }
      continue;
    }
    let text = run.text.replace(/ {2,}/g, " ");
    if (!inserted && previousEndsWithSpace) text = text.replace(/^ +/, "");
    if (!text) continue;
    out.push(text === run.text ? run : { ...run, text });
    if (!inserted) {
      previousEndsWithSpace = text.endsWith(" ");
      lastOriginal = out.length - 1;
    }
  }
  const last = lastOriginal >= 0 ? out[lastOriginal] : undefined;
  if (last && !last.note) {
    const trimmed = last.text.replace(/ +$/, "");
    if (trimmed !== last.text) {
      const next = out[lastOriginal + 1];
      if (trimmed) out[lastOriginal] = { ...last, text: trimmed };
      else out.splice(lastOriginal, 1);
      // (the text that is put in after it is separated from what comes before it by this space)
      const at = trimmed ? lastOriginal + 1 : lastOriginal;
      if (next && isInserted(next) && !next.note && !next.text.startsWith(" ")) out[at] = { ...next, text: " " + next.text };
    }
  }
  return out;
}

const tidyParas = (paras: DocxPara[]): DocxPara[] => paras.map((p) => ({ ...p, runs: tidyRevisionRuns(p.runs) }));

/** The same document with its paragraphs (and those of its notes) tidied. */
function tidyModel(model: DocxModel): DocxModel {
  return { ...model, paragraphs: tidyParas(model.paragraphs), notes: Object.fromEntries(Object.entries(model.notes).map(([k, v]) => [k, tidyParas(v)])) };
}

/** Whether there is a tracked change in the document (a text put in or taken out, a paragraph mark added or removed). */
export function hasRevisions(model: DocxModel): boolean {
  const some = (paras: DocxPara[]) => paras.some((p) => p.mark_rev || p.runs.some((r) => r.rev));
  return some(model.paragraphs) || Object.values(model.notes).some(some);
}

/**
 * The paragraphs as they were before the changes: what was put in is left out, what was taken out is back; a paragraph whose
 * mark was added runs on into the next (its break was not there), the mark of the next one being the one that stays.
 */
function original(paras: DocxPara[]): DocxPara[] {
  const out: DocxPara[] = [];
  let carried: DocxRun[] = [];
  for (const p of paras) {
    const runs = [...carried, ...p.runs.filter((r) => !isInserted(r)).map(({ rev: _rev, ...r }) => r)];
    if (p.mark_rev === "ins") {
      carried = runs;
      continue;
    }
    carried = [];
    out.push({ styles: p.styles, runs, ...(p.bullet ? { bullet: true } : {}) });
  }
  if (carried.length && paras.length) out.push({ styles: paras[paras.length - 1].styles, runs: carried });
  return out;
}

/** The document as it was before the changes. */
export function withoutRevisions(model: DocxModel): DocxModel {
  return { ...model, paragraphs: original(model.paragraphs), notes: Object.fromEntries(Object.entries(model.notes).map(([k, v]) => [k, original(v)])) };
}

export type ImportedRevisions = { changes: Revision[]; report: RevisionReport };

/** The project that an import made, as the search sees it (`chapters`), and as the export would write it (`built`). */
function projectOf(result: ImportResult): { chapters: ProjectChapter[]; built: ReturnType<typeof buildExport> } {
  const numbering = numberingFor(result.language);
  const parsed = result.files.map((f) => parseChapter(f.text, numbering));
  const chapters: ProjectChapter[] = parsed.map((c, i) => ({
    id: `c${i}`,
    name: c.name,
    filename: result.files[i].filename,
    unloaded: false,
    scenes: c.scenes.map((s, j) => ({ id: `c${i}s${j}`, title: s.title, kind: s.kind, paragraphs: [...s.paragraphs], notes: s.notes }))
  }));
  const built = buildExport({
    projectTitle: result.projectTitle,
    chapters: parsed.map((c) => ({ name: c.name, scenes: c.scenes, raw: c.raw, unnumbered: c.unnumbered, part: c.part })),
    numbering,
    chapterTitles: true, // (the headings are in the document: they are put beside theirs, whatever the project shows)
    noChapters: result.noChapters
  });
  return { chapters, built };
}

/** The comments of a Word document, as the ones of the project that its import made (BACKLOG.md, B32). */
export function importedComments(model: DocxModel, result: ImportResult): { comments: ImportedComment[]; report: CommentsReadReport } {
  const { chapters, built } = projectOf(result);
  return commentsFromWord(model, built, chapters, result.projectTitle, { imported: true });
}

/**
 * The project that a Word document makes, read with its changes, and the proposals for them (`revisions` is null when there is
 * none; the whole result is null when there is no text).
 */
export function buildImportWithRevisions(model: DocxModel, options: ImportOptions): { result: ImportResult; revisions: ImportedRevisions | null } | null {
  if (!hasRevisions(model)) {
    const result = buildImport(model, options);
    return result ? { result, revisions: null } : null;
  }
  const tidy = tidyModel(model);
  const result = buildImport(withoutRevisions(tidy), options);
  if (!result) return null;

  const { chapters, built } = projectOf(result);
  const idOfLabel = new Map(Object.keys(model.notes).map((id) => [noteLabel(id), id]));
  const revisions = buildRevisions(tidy, built, chapters, result.projectTitle, { imported: { noteIdOf: (label) => idOfLabel.get(label) } });
  return { result, revisions };
}

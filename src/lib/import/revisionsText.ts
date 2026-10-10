// What is said about the tracked changes of a Word document: the same words after the import of a returned document and
// after the import of a document that has changes in it (see `revisionsRun.ts` and `report.ts`).
import { t, tn } from "$lib/i18n";
import type { RevisionReport } from "./revisions";

/** "3 changes are waiting in the Changes tab (1 deletion, 1 addition, 1 modification)." */
export function waitingLine(imported: number, r: RevisionReport): string {
  if (!imported) return t("No change was imported.");
  const kinds = [tn(r.deletions, "{n} deletion", "{n} deletions"), tn(r.additions, "{n} addition", "{n} additions"), tn(r.modifications, "{n} modification", "{n} modifications")];
  return `${tn(imported, "{n} change is waiting in the Changes tab", "{n} changes are waiting in the Changes tab")} (${kinds.join(", ")}).`;
}

/** What was not imported, as counts (only the ones that are not zero). `fromImport`: the project was made from the document. */
export function notImported(r: RevisionReport, fromImport = false): string[] {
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
  if (changed) {
    left.push(
      fromImport
        ? tn(changed, "{n} paragraph with changes that could not be put back in the text of the project", "{n} paragraphs with changes that could not be put back in the text of the project")
        : tn(changed, "{n} paragraph whose text was modified since the exported document that was revised", "{n} paragraphs whose text was modified since the exported document that was revised")
    );
  }
  return left;
}

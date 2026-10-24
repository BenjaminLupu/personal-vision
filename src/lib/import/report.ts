// The report of an import (BACKLOG.md, B31): what the new project is made of, what the import left aside, and what to look at.
// It is shown in a window at the end of the import, and kept in the project (`resources/import.md`).
import { t, tn } from "$lib/i18n";
import type { TextLanguage } from "$lib/project/meta";
import type { RevisionReport } from "./revisions";
import { notImported, waitingLine } from "./revisionsText";

/** What the import counted. The names of the file and of the file of correspondence are put in by the session. */
export type ImportReport = {
  source: string;
  styleMapFile: string | null;
  language: TextLanguage;
  /** The language was the document's (French or English), or the interface's. */
  languageFromDocument: boolean;
  projectTitle: string;
  counts: { chapters: number; unnumberedChapters?: number; scenelessTexts?: number; parts?: number; scenes: number; rawTexts: number; epigraphs?: number; asterisms: number; notes: number; rawParagraphs: number; listItems: number };
  ignored: {
    images: number;
    tables: number;
    list_paragraphs: number;
    toc_paragraphs: number;
    comments: number;
    footnotes: number;
    endnotes: number;
    insertions: number;
    deletions: number;
    headers_and_footers: number;
    screams_outside_dialogue?: number;
    lowered_outside_dialogue?: number;
  };
  /** Each style of the document with its paragraphs, and what the import took it for. */
  styles: { name: string; count: number; role: "title" | "chapter" | "scene" | "asterism" | "epigraph" | "unnumbered" | "sceneless" | "part" | "text" }[];
  /** Paragraphs in the style of the asterism that have text: they are text. */
  asterismsWithText: number;
  /** Calls of notes that were left out (the note is not in the document, or the call is in a title). */
  notesLost: number;
  /** The tracked changes of the document, kept as proposals (when they were read): how many wait in the Changes tab, and what was not read. */
  revisions?: { imported: number; report: RevisionReport };
  /** The comments of the document, imported (B32): threads, replies among the comments, and the threads that are to be attached. */
  comments?: { threads: number; replies: number; closed: number; toAttach: number };
  /** Titles that had a number written in them, taken out. */
  numbersRemoved: number;
  /** Titles of chapters read from the line after an empty chapter paragraph (the chapter is numbered by Word). */
  titlesJoined?: number;
  /** Styles of the file of correspondence that the document does not have. */
  notFound: string[];
  /** Things in the file of correspondence that were not understood. */
  problems: string[];
};

const ROLE_NAMES = (): Record<ImportReport["styles"][number]["role"], string> => ({
  title: t("title of the book"),
  chapter: t("chapter"),
  scene: t("scene"),
  asterism: t("asterism"),
  epigraph: t("epigraph"),
  unnumbered: t("unnumbered chapter"),
  sceneless: t("text without scenes"),
  part: t("part"),
  text: t("text")
});

/** What the import did not take, as a list of counts (only the ones that are not zero). */
function leftAside(r: ImportReport): string[] {
  const i = r.ignored;
  const list: string[] = [];
  if (i.comments) list.push(tn(i.comments, "{n} comment", "{n} comments"));
  if (i.tables) list.push(tn(i.tables, "{n} table", "{n} tables"));
  if (i.images) list.push(tn(i.images, "{n} image or drawing", "{n} images or drawings"));
  if (i.list_paragraphs) list.push(tn(i.list_paragraphs, "{n} paragraph of a numbered list (its text is kept, not its number)", "{n} paragraphs of numbered lists (their text is kept, not their numbers)"));
  if (i.toc_paragraphs) list.push(tn(i.toc_paragraphs, "{n} paragraph of a table of contents", "{n} paragraphs of tables of contents"));
  if (i.headers_and_footers) list.push(tn(i.headers_and_footers, "{n} header or footer", "{n} headers or footers"));
  // (capitals and smaller sizes are a voice only in a line of dialogue: elsewhere they are plain text)
  if (i.screams_outside_dialogue) list.push(tn(i.screams_outside_dialogue, "{n} passage in capitals outside a line of dialogue (it is plain text)", "{n} passages in capitals outside a line of dialogue (they are plain text)"));
  if (i.lowered_outside_dialogue) list.push(tn(i.lowered_outside_dialogue, "{n} passage in a smaller size outside a line of dialogue (it is plain text)", "{n} passages in a smaller size outside a line of dialogue (they are plain text)"));
  return list;
}

function made(r: ImportReport): string {
  const c = r.counts;
  // (only what there is: no "0 raw text")
  const parts = [
    c.chapters && tn(c.chapters, "{n} chapter", "{n} chapters"),
    c.parts && tn(c.parts, "{n} part", "{n} parts"),
    c.scenelessTexts && tn(c.scenelessTexts, "{n} text without scenes", "{n} texts without scenes"),
    c.unnumberedChapters && tn(c.unnumberedChapters, "{n} unnumbered chapter", "{n} unnumbered chapters"),
    c.scenes && tn(c.scenes, "{n} scene", "{n} scenes"),
    c.asterisms && tn(c.asterisms, "{n} asterism", "{n} asterisms"),
    c.epigraphs && tn(c.epigraphs, "{n} epigraph", "{n} epigraphs"),
    c.rawTexts && tn(c.rawTexts, "{n} raw text", "{n} raw texts"),
    c.listItems && tn(c.listItems, "{n} list item", "{n} list items"),
    c.notes && tn(c.notes, "{n} footnote", "{n} footnotes")
  ].filter(Boolean);
  return parts.join(", ");
}

/** The things to look at after an import. */
function toWatch(r: ImportReport): string[] {
  const list: string[] = [];
  if (r.counts.rawTexts) list.push(t("Text that is in no chapter or scene is in a raw text (a dashed frame): cut it with “Sc” and “Cp” in the Format tab to put it in order."));
  if (r.asterismsWithText) list.push(tn(r.asterismsWithText, "{n} paragraph in the style of the asterism has text: it is text, not an asterism.", "{n} paragraphs in the style of the asterism have text: they are text, not asterisms."));
  if (r.notesLost) list.push(tn(r.notesLost, "{n} call of a note was left out (its note is not in the document, or it was in a title).", "{n} calls of notes were left out (their notes are not in the document, or they were in titles)."));
  if (r.notFound.length) list.push(t("Styles of the file of correspondence that the document does not have: {names}.", { names: r.notFound.map((n) => `“${n}”`).join(", ") }));
  for (const p of r.problems) list.push(t("In the file of correspondence: {problem}.", { problem: p }));
  return list;
}

/** What is said of threads that are closed: where they are. */
export const closedLine = (n: number) =>
  tn(n, "{n} of them is closed (resolved in Word): turn on “Show the closed comments” to see it.", "{n} of them are closed (resolved in Word): turn on “Show the closed comments” to see them.");

/** What is said of the comments that were imported. */
function commentLines(c: NonNullable<ImportReport["comments"]>): string[] {
  const lines = [tn(c.threads, "{n} comment of the document was imported, with its replies.", "{n} comments of the document were imported, with their replies.")];
  if (c.closed) lines.push(closedLine(c.closed));
  if (c.toAttach) lines.push(tn(c.toAttach, "{n} of them could not be put on its words: it is listed under “To be attached” in the Comments tab.", "{n} of them could not be put on their words: they are listed under “To be attached” in the Comments tab."));
  return lines;
}

/** What the window at the end of the import says: short. */
export function reportSummary(r: ImportReport): string {
  const lines = [t("“{file}” is now a new project: {made}.", { file: r.source, made: made(r) })];
  const aside = leftAside(r);
  if (aside.length) lines.push(t("Left aside: {list}.", { list: aside.join(", ") }));
  if (r.ignored.insertions || r.ignored.deletions) lines.push(t("The tracked changes were accepted: the text is the final text."));
  if (r.revisions) {
    lines.push(t("The text is the text as it was before the tracked changes of the document, which are proposals to accept or refuse."), waitingLine(r.revisions.imported, r.revisions.report));
    const left = notImported(r.revisions.report, true);
    if (left.length) lines.push([t("Not imported:"), ...left.map((l) => `• ${l}`)].join("\n"));
  }
  if (r.comments) lines.push(...commentLines(r.comments).map((l, n) => (n ? "• " + l : l)));
  lines.push(...toWatch(r).map((w) => "• " + w));
  lines.push(t("The details are in resources/import.md."));
  return lines.join("\n\n");
}

/** The file kept in the project: everything the window says, and the styles of the document. */
export function reportMarkdown(r: ImportReport): string {
  const out: string[] = [`# ${t("Import report")}`, ""];
  out.push(t("Document: {file}", { file: r.source }) + "  ");
  out.push(r.styleMapFile ? t("File of correspondence: {file}", { file: r.styleMapFile }) : t("No file of correspondence: the styles of Word were used."));
  out.push("", `- ${t("Language of the text: {language} ({from})", { language: r.language === "en" ? "English" : "français", from: r.languageFromDocument ? t("the language of the document") : t("the language of the interface") })}`);
  if (r.projectTitle) out.push(`- ${t("Title of the book: {title}", { title: r.projectTitle })}`);
  out.push("", `## ${t("What the project is made of")}`, "", `- ${made(r)}.`);
  if (r.counts.rawTexts) out.push(`- ${tn(r.counts.rawParagraphs, "{n} paragraph in raw texts", "{n} paragraphs in raw texts")}.`);
  if (r.numbersRemoved) out.push(`- ${tn(r.numbersRemoved, "{n} title had a number written in it: it was taken out.", "{n} titles had a number written in them: they were taken out.")}`);
  if (r.titlesJoined) out.push(`- ${tn(r.titlesJoined, "{n} chapter title was read from the line that follows an empty chapter paragraph.", "{n} chapter titles were read from the line that follows an empty chapter paragraph.")}`);
  out.push(`- ${t("The titles of the chapters are hidden (they stay in the files).")}`);

  const aside = leftAside(r);
  out.push("", `## ${t("Left aside")}`, "");
  if (aside.length) out.push(...aside.map((a) => `- ${a}`));
  else out.push(t("Nothing."));
  if (r.ignored.insertions || r.ignored.deletions) {
    out.push(`- ${tn(r.ignored.insertions, "{n} insertion", "{n} insertions")}, ${tn(r.ignored.deletions, "{n} deletion", "{n} deletions")}.`);
    out.push(`- ${t("The tracked changes were accepted: the text is the final text.")}`);
  }
  if (r.ignored.endnotes) out.push(`- ${tn(r.ignored.endnotes, "{n} endnote was made a footnote.", "{n} endnotes were made footnotes.")}`);
  if (r.revisions) {
    out.push("", `## ${t("Tracked changes")}`, "", t("The text is the text as it was before the tracked changes of the document, which are proposals to accept or refuse."), "");
    out.push(`- ${waitingLine(r.revisions.imported, r.revisions.report)}`);
    const left = notImported(r.revisions.report, true);
    if (left.length) out.push(`- ${t("Not imported:")}`, ...left.map((l) => `  - ${l}`));
  }

  if (r.comments) out.push("", `## ${t("Comments")}`, "", ...commentLines(r.comments).map((l) => `- ${l}`));

  const watch = toWatch(r);
  if (watch.length) out.push("", `## ${t("To look at")}`, "", ...watch.map((w) => `- ${w}`));

  const names = ROLE_NAMES();
  out.push("", `## ${t("Styles of the document")}`, "", `| ${t("Style")} | ${t("Paragraphs")} | ${t("Taken for")} |`, "|---|---:|---|");
  for (const s of r.styles) out.push(`| ${s.name.replace(/\|/g, "\\|")} | ${s.count} | ${names[s.role]} |`);
  return out.join("\n") + "\n";
}

// Exporter (GUIDE.md, F1): the whole novel as a Word file, with the default styles of Word. It is the text as the
// editor holds it — typing not yet saved included — that is written; a chapter that is only online (OneDrive) is
// read first, after asking, since reading it downloads it.
import { t, tn } from "$lib/i18n";
import { doc } from "$lib/stores/document.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { settings } from "$lib/stores/settings.svelte";
import { exchange } from "$lib/stores/exchange.svelte";
import { exportDialog, type ExportChoice } from "$lib/stores/exportDialog.svelte";
import { parseChapter } from "$lib/project/markdown";
import * as api from "$lib/project/api";
import { proofingOf } from "$lib/project/meta";
import { buildExport, type ExportChapter } from "./docx";
import { conformance, guessRoles, parseRoles, resolveTemplate, templateName, type ResolvedTemplate, type TemplateReport } from "./template";
import { withProposals, wordDate, type ProposalInput, type ProposalReport } from "./proposals";
import { withComments, type CommentInput, type CommentsReport } from "./comments";
import { comments } from "$lib/stores/comments.svelte";
import { MADE_HERE, nameInWord } from "$lib/comments/model";
import { REVISION_SOURCE } from "$lib/stores/revise.svelte";

/** A file name that every system accepts. */
export const safeFileName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "");

/** The date as it is put in a file name: AAAA-MM-JJ (no colons, which file names cannot hold). */
export const dateStamp = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The time as it is put in a file name: 15h40 (no colon, which file names cannot hold; it sorts like the time). */
export const timeStamp = (d: Date) => `${String(d.getHours()).padStart(2, "0")}h${String(d.getMinutes()).padStart(2, "0")}`;

/** The name proposed for the export: the title, the date and the time, so that two exports of the same day do not meet. */
export function defaultExportName(projectTitle: string, folderName: string, now = new Date()): string {
  const base = safeFileName(projectTitle.trim() || folderName) || "roman";
  return `${base} - ${dateStamp(now)} ${timeStamp(now)}.docx`;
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

  // proposals that are waiting can go in the document as tracked changes (B38): the author is asked
  const waiting = exchange.placed;
  // (where a proposal comes from: Claude, a Word document, or the revisions made in PersonalVision, by the author or by a reader)
  const originOf = (batch: string): "claude" | "word" | "mine" => {
    const source = exchange.batches.find((b) => b.name === batch)?.source;
    return source === "word" ? "word" : source === REVISION_SOURCE ? "mine" : "claude";
  };
  let choice: ExportChoice = { claude: false, word: false, mine: false, comments: false, projectComments: false };
  if (waiting.length || comments.list.length) {
    const asked = await exportDialog.ask({
      claude: waiting.filter((c) => originOf(c.batch) === "claude").length,
      word: waiting.filter((c) => originOf(c.batch) === "word").length,
      mine: waiting.filter((c) => originOf(c.batch) === "mine").length,
      reasons: waiting.some((c) => (c.change.why ?? "").trim() !== ""),
      lost: exchange.obsolete.length,
      threads: comments.list.length,
      closed: comments.list.filter((c) => c.done).length
    });
    if (!asked) return;
    choice = asked;
  }

  // the Word template of the project, when it has one: the document is written with its styles (the file of the roles says which)
  let styles: { template: ResolvedTemplate; report: TemplateReport; name: string } | null = null;
  try {
    const info = await api.exportTemplate();
    if (info) {
      const roles = info.roles ? parseRoles(info.roles) : guessRoles(info.styles);
      styles = { ...resolveTemplate(info.styles, roles), name: templateName(info.roles) || "export-template.docx" };
    }
  } catch (e) {
    toast.show(t("The Word template of the project cannot be used — {error}", { error: api.describeError(e) }));
    return;
  }

  try {
    const chapters: ExportChapter[] = [];
    for (const c of doc.chapters) {
      if (c.unloaded) {
        const parsed = parseChapter(await api.readChapter(c.filename!, true), doc.numbering);
        chapters.push({ name: parsed.name, scenes: parsed.scenes, raw: parsed.raw, unnumbered: parsed.unnumbered, part: parsed.part });
      } else chapters.push({ name: c.name, scenes: c.scenes, raw: c.raw, unnumbered: c.unnumbered, part: c.part });
    }
    let model = buildExport({ projectTitle: doc.projectTitle, chapters, numbering: doc.numbering, chapterTitles: doc.chapterTitles, partTitles: doc.partTitles, noChapters: doc.noChapters, template: styles?.template }, settings.author, proofingOf(doc.language));
    let included: ProposalReport | null = null;
    if (choice.claude || choice.word || choice.mine) {
      const items: ProposalInput[] = [];
      for (const pending of waiting) {
        if (!choice[originOf(pending.batch)]) continue;
        const batch = exchange.batches.find((b) => b.name === pending.batch);
        const chapter = doc.chapters.findIndex((c) => c.scenes.some((s) => s.id === pending.place!.sceneId));
        if (chapter < 0) continue;
        const scene = doc.chapters[chapter].scenes.findIndex((s) => s.id === pending.place!.sceneId);
        // (a revision made in PersonalVision is signed "Name (PersonalVision)", as the comments are)
        const by = pending.change.by || batch?.by || "Claude";
        const signed = originOf(pending.batch) === "mine" && by !== "PersonalVision" ? `${by}${MADE_HERE}` : by;
        items.push({ change: pending.change, place: pending.place!, chapter, scene, by: signed, date: wordDate(pending.change.at || batch?.created) });
      }
      const done = withProposals(model, items, { comments: choice.comments });
      model = done.model;
      included = done.report;
    }
    // the comments of the project (B32): after the proposals, so that their marks are in the document with the tracked changes
    let commented: CommentsReport | null = null;
    if (choice.projectComments) {
      const items: CommentInput[] = [];
      let orphans = 0;
      for (const c of comments.list) {
        const found = comments.located.get(c.id);
        const sceneId = found?.ok ? found.place.sceneId : "";
        const chapter = doc.chapters.findIndex((ch) => ch.scenes.some((s) => s.id === sceneId));
        if (!found?.ok || chapter < 0) {
          orphans++;
          continue;
        }
        const place = found.place;
        items.push({
          by: nameInWord(c),
          at: wordDate(c.at),
          body: c.body,
          done: !!c.done,
          replies: c.replies.map((r) => ({ by: nameInWord(r), at: wordDate(r.at), body: r.body })),
          chapter,
          scene: doc.chapters[chapter].scenes.findIndex((s) => s.id === sceneId),
          place: { block: place.block, start: place.start, end: place.end, ...(place.endBlock !== undefined ? { endBlock: place.endBlock } : {}), ...(place.note !== undefined ? { note: place.note } : {}), ...(place.title ? { title: place.title } : {}) },
          text: c.anchor.text
        });
      }
      const done = withComments(model, items);
      model = done.model;
      commented = { ...done.report, orphans: done.report.orphans + orphans };
    }
    const path = await api.pickExportFile(defaultExportName(doc.projectTitle, project.name));
    if (!path) return;
    await api.exportDocx(path, model);
    const file = path.split(/[\\/]/).pop() ?? "";
    // the name of the file is a link: a click opens the document, and the message stays long enough to be reached
    const how =
      (included?.exported ? ` — ${tn(included.exported, "{n} proposal as a tracked change", "{n} proposals as tracked changes")}` : "") +
      (commented?.exported ? ` — ${tn(commented.exported, "{n} comment", "{n} comments")}` : "") +
      (styles ? ` — ${t("template “{name}”", { name: styles.name })}` : "");
    toast.show(t("Novel exported: {file}", { file }) + how, {
      lasts: 8000,
      link: { text: file, run: () => void api.openDocument(path).catch((e) => toast.show(t("Cannot open the document — {error}", { error: api.describeError(e) }))) }
    });
    // the check of the template: a style that it has not got is the text style, said once the document is written
    if (styles) {
      const problems = conformance(styles.report);
      if (problems.length) await api.showMessage([t("Some styles of the template are missing or do not number:"), ...problems.map((l) => `• ${l}`)].join("\n"), t("Export (.docx)"));
    }
    if (included) {
      const left = leftOut(included);
      if (left.length) await api.showMessage([t("Some proposals are not in the document:"), ...left.map((l) => `• ${l}`)].join("\n"), t("Export (.docx)"));
    }
    if (commented) {
      const left = commentsLeftOut(commented);
      if (left.length) await api.showMessage([t("Some comments are not in the document:"), ...left.map((l) => `• ${l}`)].join("\n"), t("Export (.docx)"));
    }
  } catch (e) {
    toast.show(t("Export impossible — {error}", { error: api.describeError(e) }));
  }
}

/** What the export did not write of the comments of the project, as counts (only the ones that are not zero). */
export function commentsLeftOut(r: CommentsReport): string[] {
  const list: string[] = [];
  if (r.orphans) list.push(tn(r.orphans, "{n} comment whose passage is not found (to be attached)", "{n} comments whose passage is not found (to be attached)"));
  if (r.titles) list.push(tn(r.titles, "{n} comment on a title that is not in the document (hidden)", "{n} comments on titles that are not in the document (hidden)"));
  if (r.mismatch) list.push(tn(r.mismatch, "{n} comment that does not match the exported text", "{n} comments that do not match the exported text"));
  return list;
}

/** What the export did not write of the proposals, as counts (only the ones that are not zero). */
export function leftOut(r: ProposalReport): string[] {
  const list: string[] = [];
  if (r.paragraphs) list.push(tn(r.paragraphs, "{n} change of whole paragraphs that holds the call of a note", "{n} changes of whole paragraphs that hold the call of a note"));
  if (r.titles) list.push(tn(r.titles, "{n} change of a title that is not in the document (hidden)", "{n} changes of titles that are not in the document (hidden)"));
  if (r.mismatch) list.push(tn(r.mismatch, "{n} proposal that does not match the exported text", "{n} proposals that do not match the exported text"));
  if (r.overlapping) list.push(tn(r.overlapping, "{n} proposal on the same words as another", "{n} proposals on the same words as another"));
  return list;
}

// The Word template of the export (BACKLOG.md): the author chooses a `.docx`, which is kept in the project, and a small file
// (`resources/export-styles.yaml`) says which style of that template is used for each role of the novel. The export then writes the
// novel with those styles, and the numbers of the chapters and the scenes are Word's (the styles carry their lists): they are not
// written in the text. Pure: it works out the styles to use from the list of the styles of the template and the file of the roles.
import { parse } from "yaml";
import { t } from "$lib/i18n";
import { canonicalStyle } from "$lib/import/styleMap";

/** A style of the template, as the backend lists them. */
export type TemplateStyle = { id: string; name: string; kind: string; basedOn?: string | null; numbered: boolean };

export const ROLES = ["title", "chapter", "chapter-title", "unnumbered", "part", "scene", "text", "asterism", "epigraph", "bullet", "footnote-text", "footnote-reference"] as const;
export type Role = (typeof ROLES)[number];
export type Roles = Partial<Record<Role, string>>;

/** The styles that the export writes with, by their ids, and which of them number by themselves. */
export type ResolvedTemplate = {
  title?: string;
  chapter?: string;
  chapterTitle?: string;
  /** The style of the unnumbered chapters (B58): else the chapter style, without its number. */
  unnumbered?: string;
  /** The style of the parts (B62): else the chapter style, without its number. */
  part?: string;
  scene?: string;
  text: string;
  asterism?: string;
  /** The style of the epigraphs (else the export's own "Epigraph"). */
  epigraph?: string;
  bullet?: string;
  /** The style of the bullets carries a list (else the paragraph carries a list of the export's own). */
  bulletNumbered: boolean;
  footnoteText: string;
  footnoteReference: string;
  /** The chapter style, the scene style: their numbers are Word's (else the number is written in the text, as in the default export). */
  chapterNumbered: boolean;
  sceneNumbered: boolean;
  /** `heading n` styles, for the free headings of a text (levels 3 to 6). */
  headings: Record<number, string | undefined>;
};

export type TemplateReport = {
  /** What each role is written with, in the order of the roles: the style of the template, or null. */
  used: { role: Role; style: string | null; wanted: string | null }[];
  /** A role that the file names with a style that the template has not got: the text style is used. */
  missing: { role: Role; wanted: string }[];
  /** A chapter or scene style that does not number by itself: the number is written in the text. */
  notNumbered: Role[];
};

/** The names that Word shows (in French) for the built-in styles that the file keeps under their English name. */
const SHOWN_AS: Record<string, string> = {
  "liste à puces": "list bullet",
  "liste à puce": "list bullet",
  "paragraphe de liste": "list paragraph",
  "note de bas de page": "footnote text",
  "appel de note de bas de page": "footnote reference",
  "appel note de bas de page": "footnote reference",
  "corps de texte": "body text"
};

/** A style name in one form, whatever the language it is shown in (the file keeps the built-in styles under an English name). */
const canon = (name: string): string => {
  const c = canonicalStyle(name);
  return SHOWN_AS[c] ?? c;
};

const find = (styles: TemplateStyle[], wanted: string): TemplateStyle | undefined => {
  const key = canon(wanted);
  return styles.find((s) => s.id === wanted) ?? styles.find((s) => (s.kind === "paragraph" || s.kind === "character") && (canon(s.name) === key || canon(s.id) === key));
};

/** The roles that a file says, by the name of the style. Throws a message for a file that is not a list of roles. */
export function parseRoles(text: string): Roles {
  let data: unknown;
  try {
    data = parse(text);
  } catch (e) {
    throw new Error(t("the file of styles is not valid YAML: {error}", { error: e instanceof Error ? e.message : String(e) }));
  }
  if (data === null || data === undefined) return {};
  if (typeof data !== "object" || Array.isArray(data)) throw new Error(t("the file of styles must be a list of “role: style”"));
  const out: Roles = {};
  for (const role of ROLES) {
    const value = (data as Record<string, unknown>)[role];
    if (typeof value === "string" && value.trim()) out[role] = value.trim();
  }
  return out;
}

/** A first guess of the roles from the names of the styles of the template (built-in names, or the author's own named like the role). */
export function guessRoles(styles: TemplateStyle[]): Roles {
  const para = styles.filter((s) => s.kind === "paragraph");
  const named = (...names: string[]) => para.find((s) => names.some((n) => canon(s.name) === n || canon(s.id) === n));
  const out: Roles = {};
  const set = (role: Role, s: TemplateStyle | undefined) => {
    if (s) out[role] = s.name;
  };
  set("title", named("title", "titre"));
  const chapter = named("chapitre", "chapter", "chapitres");
  set("chapter", chapter ?? named("heading 1"));
  set("part", named("partie", "part"));
  set("unnumbered", named("chapitre hors numérotation", "unnumbered chapter", "section libre", "section"));
  // ("chapter-title" is not guessed: the title is written in the chapter paragraph, after the number that the style gives it. A
  // template that wants it on a line of its own says so in the file of the roles.)
  const scene = named("scène", "scene", "scènes", "scenes", "scène");
  set("scene", scene ?? named("heading 2"));
  set("text", named("normal") ?? para[0]);
  set("asterism", named("astérisme", "asterisme", "asterism", "séparateur", "separator", "scene break"));
  set("epigraph", named("épigraphe", "epigraphe", "epigraph"));
  set("bullet", named("list bullet") ?? named("list paragraph")); // (a list style of its own first)
  set("footnote-text", named("footnote text"));
  set("footnote-reference", styles.find((s) => s.kind === "character" && canon(s.name) === "footnote reference"));
  return out;
}

/** The name of the Word file that the template was made from, when the file of the roles says it. */
export function templateName(text: string | null | undefined): string {
  if (!text) return "";
  try {
    const data = parse(text) as Record<string, unknown> | null;
    return typeof data?.template === "string" ? data.template : "";
  } catch {
    return "";
  }
}

/** The file of the roles as it is written in the project, with its explanations. */
export function serializeRoles(roles: Roles, source: string): string {
  const lines = [
    t("# The styles of the Word template “{file}” that the export uses, one for each role of the novel.", { file: source }),
    t("# A style is named as Word shows it (“Heading 1”, “Chapitre”). A role that is left empty uses the text style."),
    t("# The numbers of the chapters and the scenes are Word's: the styles of the template carry them, they are not written in the text."),
    `template: ${JSON.stringify(source)}`,
    ""
  ];
  const notes: Record<Role, string> = {
    title: t("the title of the book"),
    chapter: t("a chapter (its number comes from the style)"),
    "chapter-title": t("the title of a chapter, in a paragraph after it (leave empty: the title is in the chapter paragraph)"),
    part: t("a part (leave empty: the chapter style, without its number)"),
    unnumbered: t("an unnumbered chapter, a prologue or an epilogue (leave empty: the chapter style, without its number)"),
    scene: t("a scene: its title"),
    text: t("the paragraphs of the text"),
    asterism: t("the asterism between two scenes (leave empty: centred text)"),
    epigraph: t("an epigraph (leave empty: the style “Epigraph” of the export, a narrow block at the right)"),
    bullet: t("an item of a list of bullets"),
    "footnote-text": t("the text of a footnote"),
    "footnote-reference": t("the number of a footnote call")
  };
  for (const role of ROLES) lines.push(`${role}: ${JSON.stringify(roles[role] ?? "")}  # ${notes[role]}`);
  return lines.join("\n") + "\n";
}

/** The styles to write with, and the report: which role found its style, which did not. */
export function resolveTemplate(styles: TemplateStyle[], roles: Roles): { template: ResolvedTemplate; report: TemplateReport } {
  const missing: TemplateReport["missing"] = [];
  const used: TemplateReport["used"] = [];
  const pick = (role: Role): TemplateStyle | undefined => {
    const wanted = roles[role];
    if (!wanted) {
      used.push({ role, style: null, wanted: null });
      return undefined;
    }
    const style = find(styles, wanted);
    if (!style) missing.push({ role, wanted });
    used.push({ role, style: style?.name ?? null, wanted });
    return style;
  };
  const byRole = Object.fromEntries(ROLES.map((r) => [r, pick(r)])) as Record<Role, TemplateStyle | undefined>;
  const defaultText = styles.find((s) => s.kind === "paragraph" && (s.id === "Normal" || canon(s.name) === "normal"));
  const headings: Record<number, string | undefined> = {};
  for (const n of [3, 4, 5, 6]) headings[n] = styles.find((s) => s.kind === "paragraph" && canon(s.name) === `heading ${n}`)?.id;
  const notNumbered: Role[] = [];
  const chapterNumbered = !!byRole.chapter?.numbered;
  const sceneNumbered = !!byRole.scene?.numbered;
  if (byRole.chapter && !chapterNumbered) notNumbered.push("chapter");
  if (byRole.scene && !sceneNumbered) notNumbered.push("scene");
  const template: ResolvedTemplate = {
    title: byRole.title?.id,
    chapter: byRole.chapter?.id,
    chapterTitle: byRole["chapter-title"]?.id,
    unnumbered: byRole.unnumbered?.id,
    part: byRole.part?.id,
    scene: byRole.scene?.id,
    text: byRole.text?.id ?? defaultText?.id ?? "Normal",
    asterism: byRole.asterism?.id,
    epigraph: byRole.epigraph?.id,
    bullet: byRole.bullet?.id,
    bulletNumbered: !!byRole.bullet?.numbered,
    footnoteText: byRole["footnote-text"]?.id ?? "FootnoteText",
    footnoteReference: byRole["footnote-reference"]?.id ?? "FootnoteReference",
    chapterNumbered,
    sceneNumbered,
    headings
  };
  return { template, report: { used, missing, notNumbered } };
}

/** What is not as the file of the roles wants, as lines: a style that the template has not got, a style that does not number by itself. */
export function conformance(report: TemplateReport): string[] {
  const roleName: Record<string, string> = {
    title: t("title of the book"),
    chapter: t("chapter"),
    "chapter-title": t("title of a chapter"),
    unnumbered: t("unnumbered chapter"),
    part: t("part"),
    scene: t("scene"),
    text: t("text"),
    asterism: t("asterism"),
    epigraph: t("epigraph"),
    bullet: t("list item"),
    "footnote-text": t("text of a footnote"),
    "footnote-reference": t("number of a footnote call")
  };
  const lines = report.missing.map((m) => t("{role}: the style “{style}” is not in the template (the text style is used)", { role: roleName[m.role] ?? m.role, style: m.wanted }));
  for (const role of report.notNumbered) lines.push(t("{role}: the style does not number by itself (the number is written in the text)", { role: roleName[role] ?? role }));
  return lines;
}

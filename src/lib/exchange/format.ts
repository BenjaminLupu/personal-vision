// The files Claude and the application exchange (PROTOCOLE-IA.md), under resources/revisions/: what they
// hold and how they are read. Everything here is pure. A file that cannot be understood is never
// half-used: a bad lock is no lock, and a bad batch of proposals is refused whole, with the reason.
import { t } from "$lib/i18n";
import { parse, stringify } from "yaml";

export type Lock = { session: string; by: string; task: string; started: string; expires: string };
export type AckState = "locked" | "revoked";
export type Ack = { session: string; state: AckState; at: string };

/** One proposed modification: `before` becomes `after` in one scene, found by the words around it. */
export type Change = {
  id: string;
  file: string;
  scene: string;
  aroundBefore: string;
  before: string;
  after: string;
  aroundAfter: string;
  why: string;
  /** Who proposes it, when it is not the author of the batch: the reader of a Word document (`by`), and when (`at`, ISO 8601). */
  by?: string;
  at?: string;
  /** A change of whole paragraphs (BACKLOG.md, B36): `before` and `after` are the paragraphs, separated by a blank line, `&nbsp;`
   * standing for an empty one; `around_before` is the end of the paragraph above, `around_after` the start of the paragraph below. */
  paragraphs?: boolean;
  /** A change of a title (B37): `before` is the title as it is, `after` the new one (plain text, whole); `scene` names the scene, or is `[chapter]` for the title of the chapter of `file`. */
  title?: "chapter" | "scene" | "project";
  /** The call of a footnote (B41): `add` inserts one at the place the words around tell, its note being the paragraphs of `after`; `remove` takes out the call that stands between the words around (and its note). */
  call?: "add" | "remove";
};

/** `source`: where the batch comes from when it is not Claude's own work (`word`: the tracked changes of a Word document). */
export type Batch = { name: string; session: string; by: string; created: string; request: string; changes: Change[]; source?: string };
export type BatchResult = { ok: true; batch: Batch } | { ok: false; name: string; error: string };

export type Decision = "accepted" | "rejected";
export type Decisions = Record<string, Decision>;

export const MAX_CHANGES_PER_BATCH = 500;
const MAX_TEXT = 2000;
/** The paragraphs of a change of whole paragraphs together: a long addition by a co-author. */
const MAX_PARAGRAPHS_TEXT = 200_000;

function read(text: string | null | undefined): Record<string, unknown> | null {
  if (!text) return null;
  try {
    const value = parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const str = (v: unknown) => (typeof v === "string" ? v : v instanceof Date ? v.toISOString() : "");

/** The lock Claude set; null when there is none or the file cannot be understood (a lock nobody can read blocks nobody). */
export function parseLock(text: string | null | undefined): Lock | null {
  const o = read(text);
  if (!o) return null;
  const session = str(o.session);
  const expires = str(o.expires);
  if (!session || Number.isNaN(Date.parse(expires))) return null;
  return { session, by: str(o.by) || "Claude", task: str(o.task), started: str(o.started), expires };
}

/** A lock is held until its expiry; Claude pushes it back at each step, so one that ran out was abandoned. */
export const lockHeld = (lock: Lock | null, now: number = Date.now()): boolean => !!lock && Date.parse(lock.expires) > now;

/** How long after a lock a change of a chapter still counts as made while Claude was working (the files arrive a moment later). */
export const CLAUDE_GRACE_MS = 60_000;

/**
 * Whether Claude is, or has just been, at work on the text: it holds its lock, or held it less than a minute ago (`lastHeld`,
 * a time, 0 for never). A change of a chapter file at that moment was not made through the proposals.
 */
export const claudeWindowOpen = (lock: Lock | null, lastHeld: number, now: number = Date.now()): boolean => lockHeld(lock, now) || (lastHeld > 0 && now - lastHeld < CLAUDE_GRACE_MS);

export function parseAck(text: string | null | undefined): Ack | null {
  const o = read(text);
  if (!o) return null;
  const state = o.state === "locked" || o.state === "revoked" ? o.state : null;
  return state && str(o.session) ? { session: str(o.session), state, at: str(o.at) } : null;
}

export const serializeAck = (ack: Ack): string => stringify({ session: ack.session, state: ack.state, at: ack.at });

/** The plain text of a field, or an error when it is not a string. Nothing (null) is the empty text. */
function field(o: Record<string, unknown>, key: string): string {
  const v = o[key];
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw new Error(t("“{key}” must be a text", { key }));
  return v;
}

function parseChange(raw: unknown, position: number): Change {
  const where = t("change no. {n}", { n: position + 1 });
  try {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error(t("this is not a change"));
    const o = raw as Record<string, unknown>;
    const id = field(o, "id");
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new Error(t("“id” is missing or holds something other than letters, digits, - and _"));
    const file = field(o, "file");
    if (!file.toLowerCase().endsWith(".md") || /[/\\]/.test(file)) throw new Error(t("“file” must be a chapter file name (.md)"));
    const scene = field(o, "scene");
    if (!scene.trim()) throw new Error(t("“scene” is missing"));
    const change: Change = {
      id,
      file,
      scene,
      aroundBefore: field(o, "around_before"),
      before: field(o, "before"),
      after: field(o, "after"),
      aroundAfter: field(o, "around_after"),
      why: field(o, "why")
    };
    if (field(o, "by")) change.by = field(o, "by");
    if (field(o, "at")) change.at = field(o, "at");
    if (o.paragraphs === true) change.paragraphs = true;
    if (o.title === "chapter" || o.title === "scene" || o.title === "project") change.title = o.title;
    if (o.call === "add" || o.call === "remove") change.call = o.call;
    for (const [key, value] of Object.entries({ around_before: change.aroundBefore, before: change.before, after: change.after, around_after: change.aroundAfter })) {
      // (the paragraphs of a change of whole paragraphs are the very point of it: they may be many)
      const whole = (change.paragraphs && (key === "before" || key === "after")) || (change.call === "add" && key === "after");
      if (value.length > (whole ? MAX_PARAGRAPHS_TEXT : MAX_TEXT)) throw new Error(t("“{key}” is too long", { key }));
      if (!whole && /\n\s*\n/.test(value)) throw new Error(t("“{key}” runs over several paragraphs: a change stays within one paragraph", { key }));
    }
    if (change.before === change.after && !change.call) throw new Error(t("“before” and “after” are the same"));
    if (!change.before && !change.aroundBefore && !change.aroundAfter && !change.title) throw new Error(t("an addition needs text around it (“around_before” or “around_after”) to find its place"));
    return change;
  } catch (e) {
    throw new Error(`${where} (${(e as Error).message})`);
  }
}

/** A batch of proposals; refused whole, with the reason, when anything in it is wrong. */
export function parseBatch(name: string, text: string): BatchResult {
  const fail = (error: string): BatchResult => ({ ok: false, name, error });
  let value: unknown;
  try {
    value = parse(text);
  } catch (e) {
    return fail(t("the file is not valid YAML ({reason})", { reason: (e as Error).message.split("\n")[0] }));
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail(t("the file does not hold a batch of changes"));
  const o = value as Record<string, unknown>;
  if (o.version !== undefined && o.version !== 1) return fail(t("unknown version {version}", { version: String(o.version) }));
  if (!Array.isArray(o.changes)) return fail(t("“changes” is missing"));
  if (o.changes.length > MAX_CHANGES_PER_BATCH) return fail(t("more than {max} changes in a single batch", { max: MAX_CHANGES_PER_BATCH }));
  try {
    const changes = o.changes.map(parseChange);
    const seen = new Set<string>();
    for (const c of changes) {
      if (seen.has(c.id)) throw new Error(t("the identifier “{id}” is used twice", { id: c.id }));
      seen.add(c.id);
    }
    return { ok: true, batch: { name, session: str(o.session), by: str(o.by) || "Claude", created: str(o.created), request: str(o.request), changes, ...(str(o.source) ? { source: str(o.source) } : {}) } };
  } catch (e) {
    return fail((e as Error).message);
  }
}

/** The decisions of the author, keyed by `lot/id` (the batch's file name without `.yaml`, then the change's id). */
export const decisionKey = (batchName: string, changeId: string) => `${batchName.replace(/\.yaml$/, "")}/${changeId}`;

export function parseDecisions(text: string | null | undefined): Decisions {
  const o = read(text);
  const decided = o && typeof o.decided === "object" && o.decided && !Array.isArray(o.decided) ? (o.decided as Record<string, unknown>) : {};
  const out: Decisions = {};
  for (const [key, value] of Object.entries(decided)) if (value === "accepted" || value === "rejected") out[key] = value;
  return out;
}

/** The tracked changes of Word documents that were dealt with, accepted or refused (by their identity, which comes from their content):
 * kept when a batch is archived, so that importing the same document again does not bring them back. */
export function parseHandled(text: string | null | undefined): string[] {
  const o = read(text);
  return o && Array.isArray(o.word) ? o.word.filter((x): x is string => typeof x === "string") : [];
}

/**
 * The corrections the author made to the proposed text of proposals that are not decided yet (the text in green, corrected in the page),
 * by key: the text that replaces the `after` of the proposal. The file of the batch is not touched.
 */
export function parseEdits(text: string | null | undefined): Record<string, string> {
  const o = read(text);
  const edits = o && typeof o.edits === "object" && o.edits && !Array.isArray(o.edits) ? (o.edits as Record<string, unknown>) : {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(edits)) if (typeof value === "string") out[key] = value;
  return out;
}

export const serializeDecisions = (decisions: Decisions, handled: Iterable<string> = [], edits: Record<string, string> = {}): string => {
  const word = [...handled];
  return stringify({ version: 1, decided: decisions, ...(word.length ? { word } : {}), ...(Object.keys(edits).length ? { edits } : {}) });
};

/** A batch as the file that holds it (written by the application itself, for the tracked changes of a Word document). */
export const serializeBatch = (batch: Omit<Batch, "name">): string =>
  stringify({
    version: 1,
    session: batch.session,
    by: batch.by,
    ...(batch.source ? { source: batch.source } : {}),
    created: batch.created,
    request: batch.request,
    changes: batch.changes.map((c) => ({
      id: c.id,
      file: c.file,
      scene: c.scene,
      around_before: c.aroundBefore,
      before: c.before,
      after: c.after,
      around_after: c.aroundAfter,
      why: c.why,
      ...(c.by ? { by: c.by } : {}),
      ...(c.at ? { at: c.at } : {}),
      ...(c.paragraphs ? { paragraphs: true } : {}),
      ...(c.title ? { title: c.title } : {}),
      ...(c.call ? { call: c.call } : {})
    }))
  });

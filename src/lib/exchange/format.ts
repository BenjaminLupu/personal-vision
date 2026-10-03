// The files Claude and the application exchange (PROTOCOLE-IA.md), under resources/ai/: what they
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
};

export type Batch = { name: string; session: string; by: string; created: string; request: string; changes: Change[] };
export type BatchResult = { ok: true; batch: Batch } | { ok: false; name: string; error: string };

export type Decision = "accepted" | "rejected";
export type Decisions = Record<string, Decision>;

export const MAX_CHANGES_PER_BATCH = 500;
const MAX_TEXT = 2000;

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
  if (typeof v !== "string") throw new Error(t("« {key} » doit être un texte", { key }));
  return v;
}

function parseChange(raw: unknown, position: number): Change {
  const where = t("modification n° {n}", { n: position + 1 });
  try {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error(t("ce n'est pas une modification"));
    const o = raw as Record<string, unknown>;
    const id = field(o, "id");
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new Error(t("« id » manque ou contient autre chose que des lettres, chiffres, - et _"));
    const file = field(o, "file");
    if (!file.toLowerCase().endsWith(".md") || /[/\\]/.test(file)) throw new Error(t("« file » doit être un nom de chapitre (.md)"));
    const scene = field(o, "scene");
    if (!scene.trim()) throw new Error(t("« scene » manque"));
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
    for (const [key, value] of Object.entries({ around_before: change.aroundBefore, before: change.before, after: change.after, around_after: change.aroundAfter })) {
      if (value.length > MAX_TEXT) throw new Error(t("« {key} » est trop long", { key }));
      if (/\n\s*\n/.test(value)) throw new Error(t("« {key} » traverse plusieurs paragraphes : une modification reste dans un seul paragraphe", { key }));
    }
    if (change.before === change.after) throw new Error(t("« before » et « after » sont identiques"));
    if (!change.before && !change.aroundBefore && !change.aroundAfter) throw new Error(t("un ajout a besoin de texte autour (« around_before » ou « around_after ») pour trouver sa place"));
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
    return fail(t("le fichier n'est pas du YAML valide ({reason})", { reason: (e as Error).message.split("\n")[0] }));
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail(t("le fichier ne contient pas de lot de modifications"));
  const o = value as Record<string, unknown>;
  if (o.version !== undefined && o.version !== 1) return fail(t("version {version} inconnue", { version: String(o.version) }));
  if (!Array.isArray(o.changes)) return fail(t("« changes » manque"));
  if (o.changes.length > MAX_CHANGES_PER_BATCH) return fail(t("plus de {max} modifications dans un seul lot", { max: MAX_CHANGES_PER_BATCH }));
  try {
    const changes = o.changes.map(parseChange);
    const seen = new Set<string>();
    for (const c of changes) {
      if (seen.has(c.id)) throw new Error(t("l'identifiant « {id} » est utilisé deux fois", { id: c.id }));
      seen.add(c.id);
    }
    return { ok: true, batch: { name, session: str(o.session), by: str(o.by) || "Claude", created: str(o.created), request: str(o.request), changes } };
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

export const serializeDecisions = (decisions: Decisions): string => stringify({ version: 1, decided: decisions });

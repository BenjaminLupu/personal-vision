// A reader for the gettext `.po` files that hold the translations of the interface (GUIDE.md, section 3, Langue).
// Only what the catalogs use: `msgid`, `msgid_plural`, `msgstr`, `msgstr[n]`, strings continued over several
// lines, escapes, and comments. The text to translate (the msgid) is the English of the interface.

export type Entry = { plural?: string; forms: string[] };
export type Catalog = Map<string, Entry>;

/** The key of a text in a catalog: its English, with the context that tells two meanings of it apart (gettext's own way). */
export const keyOf = (english: string, context?: string) => (context ? `${context}\u0004${english}` : english);

function unquote(raw: string): string {
  const inner = raw.trim().slice(1, -1);
  return inner.replace(/\\(["\\nt])/g, (_, c: string) => (c === "n" ? "\n" : c === "t" ? "\t" : c));
}

export function parsePo(text: string): Catalog {
  const catalog: Catalog = new Map();
  let id: string | null = null;
  let context: string | null = null;
  let plural: string | undefined;
  let forms: string[] = [];
  let target: { kind: "ctx" } | { kind: "id" } | { kind: "plural" } | { kind: "str"; index: number } | null = null;
  let fuzzy = false;
  let nextFuzzy = false;

  const flush = () => {
    // the header (empty msgid) and entries marked "fuzzy" or left untranslated are not used
    if (id !== null && id !== "" && !fuzzy && forms.some((f) => f !== "")) catalog.set(keyOf(id, context ?? undefined), { plural, forms });
    id = null;
    context = null;
    plural = undefined;
    forms = [];
    target = null;
    fuzzy = false;
  };

  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const l = line.trim();
    if (!l) {
      flush();
      continue;
    }
    if (l.startsWith("#")) {
      if (l.startsWith("#,") && l.includes("fuzzy")) nextFuzzy = true;
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = /^msgctxt\s+(".*")$/.exec(l))) {
      flush();
      context = unquote(m[1]);
      fuzzy = nextFuzzy;
      nextFuzzy = false;
      target = { kind: "ctx" };
    } else if ((m = /^msgid\s+(".*")$/.exec(l))) {
      if (id !== null) flush();
      id = unquote(m[1]);
      fuzzy = fuzzy || nextFuzzy;
      nextFuzzy = false;
      target = { kind: "id" };
    } else if ((m = /^msgid_plural\s+(".*")$/.exec(l))) {
      plural = unquote(m[1]);
      target = { kind: "plural" };
    } else if ((m = /^msgstr(?:\[(\d+)\])?\s+(".*")$/.exec(l))) {
      const index = m[1] ? Number(m[1]) : 0;
      forms[index] = unquote(m[2]);
      target = { kind: "str", index };
    } else if (l.startsWith('"') && target) {
      const more = unquote(l);
      if (target.kind === "ctx") context = (context ?? "") + more;
      else if (target.kind === "id") id = (id ?? "") + more;
      else if (target.kind === "plural") plural = (plural ?? "") + more;
      else forms[target.index] = (forms[target.index] ?? "") + more;
    }
  }
  flush();
  return catalog;
}

// Every text of the interface in the code (written in English) has its French in `lang/fr.po`, and the catalog holds
// nothing the code no longer uses. The code is read for its calls to `t("…")` and `tn(n, "…", "…")`, whose texts are written as plain
// double-quoted strings (that is what makes them findable here).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { catalogOf } from "./index";
import { keyOf } from "./po";

const SRC = join(process.cwd(), "src");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(svelte|ts)$/.test(name) && !/\.test\.ts$/.test(name) && !/[\\/]i18n$/.test(dir) ? [path] : [];
  });
}

/** The arguments of a call, split at the commas of its own level (strings, brackets and templates are skipped). */
function argsAt(code: string, open: number): string[] {
  const args: string[] = [];
  let depth = 0;
  let start = open + 1;
  for (let i = open + 1; i < code.length; i++) {
    const c = code[i];
    if (c === '"' || c === "'" || c === "`") {
      for (i++; i < code.length && code[i] !== c; i++) if (code[i] === "\\") i++;
    } else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) {
      if (depth === 0) {
        args.push(code.slice(start, i).trim());
        return args;
      }
      depth--;
    } else if (c === "," && depth === 0) {
      args.push(code.slice(start, i).trim());
      start = i + 1;
    }
  }
  return args;
}

const literal = (arg: string | undefined): string | null => (arg && /^"(?:[^"\\]|\\.)*"$/.test(arg) ? (JSON.parse(arg) as string) : null);

type Use = { where: string; key: string; plural?: string };

function uses(): { found: Use[]; problems: string[] } {
  const found: Use[] = [];
  const problems: string[] = [];
  for (const path of sources(SRC)) {
    const code = readFileSync(path, "utf8");
    for (const m of code.matchAll(/(?<![\w.$])(tn?)\(/g)) {
      const where = `${path.slice(SRC.length + 1)}:${code.slice(0, m.index).split("\n").length}`;
      const args = argsAt(code, m.index! + m[0].length - 1);
      if (m[1] === "t") {
        const text = literal(args[0]);
        if (text === null) problems.push(`${where}: t(…) wants a plain double-quoted string, found ${args[0]}`);
        else found.push({ where, key: keyOf(text, literal(args[2]) ?? undefined) });
      } else {
        const singular = literal(args[1]);
        const plural = literal(args[2]);
        if (singular === null || plural === null) problems.push(`${where}: tn(…) wants two plain double-quoted strings`);
        else found.push({ where, key: singular, plural });
      }
    }
  }
  return { found, problems };
}

describe("the French catalog", () => {
  const { found, problems } = uses();
  const french = catalogOf("fr");

  it("reads every text of the code as a plain string", () => {
    expect(problems).toEqual([]);
    expect(found.length).toBeGreaterThan(200);
  });

  it("has a translation for every text of the code", () => {
    expect(found.filter((u) => !french.get(u.key)?.forms[0]).map((u) => `${u.where}: ${u.key.replace("\u0004", " | ")}`)).toEqual([]);
  });

  it("has both forms, and the plural of the code, for every text with a number", () => {
    const wrong = found
      .filter((u) => u.plural !== undefined)
      .filter((u) => {
        const e = french.get(u.key);
        return !e || e.plural !== u.plural || !e.forms[0] || !e.forms[1];
      })
      .map((u) => `${u.where}: ${u.key}`);
    expect(wrong).toEqual([]);
  });

  it("keeps only texts that the code uses", () => {
    const used = new Set(found.map((u) => u.key));
    expect([...french.keys()].filter((k) => !used.has(k)).map((k) => k.replace("\u0004", " | "))).toEqual([]);
  });

  it("fills in the same {values} in the French as in the English", () => {
    const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
    const wrong = [...french].flatMap(([key, e]) => {
      const english = key.split("\u0004").pop()!;
      return e.forms.filter((f) => f && names(f) !== names(english) && !e.plural).map(() => english);
    });
    expect(wrong).toEqual([]);
  });
});

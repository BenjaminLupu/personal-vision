import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseChapter } from "./markdown";
import { parseInline, plainText } from "./inline";
import { DEFAULT_NUMBERING, parseNumbering, prefixFor, stripPrefix } from "./styles";

describe("numbering formats (styles.yaml)", () => {
  it("falls back to the defaults when there is no file or no property", () => {
    expect(parseNumbering(null).numbering).toEqual(DEFAULT_NUMBERING);
    expect(parseNumbering("heading1: {}\n").numbering).toEqual(DEFAULT_NUMBERING);
  });

  it("reads formats and the enabled flag per heading level", () => {
    const yaml = `heading1:\n  numbering:\n    enabled: true\n    format: "Part {n}. "\nheading2:\n  numbering:\n    enabled: false\n`;
    expect(parseNumbering(yaml).numbering).toEqual({ chapter: "Part {n}. ", scene: null });
  });

  it("keeps working, with a warning, on invalid YAML", () => {
    const res = parseNumbering("heading1: [unclosed");
    expect(res.numbering).toEqual(DEFAULT_NUMBERING);
    expect(res.warning).toMatch(/styles\.yaml illisible/);
  });

  it("builds and strips prefixes only when they match the format exactly", () => {
    expect(prefixFor("-{n}- ", 12)).toBe("-12- ");
    expect(prefixFor(null, 12)).toBe("");
    expect(stripPrefix("-12- Arrivée au port", "-{n}- ")).toBe("Arrivée au port");
    expect(stripPrefix("12 hommes en colère", "-{n}- ")).toBe("12 hommes en colère");
    expect(stripPrefix("Chapitre 3 – Le départ", "Chapitre {n} – ")).toBe("Le départ");
    expect(stripPrefix("Chapitre 3 - Le départ", "Chapitre {n} – ")).toBe("Chapitre 3 - Le départ"); // hyphen, not en dash
    expect(stripPrefix("(1) a.b", "({n}) ")).toBe("a.b");
  });
});

describe("chapter files", () => {
  const sample = [
    "# Chapitre 4 – Le départ",
    "",
    "## -7- Arrivée au port",
    "",
    "Premier paragraphe.",
    "",
    "— Dialogue, dit-elle.",
    "suite de la même ligne",
    "",
    "## -8- …",
    "",
    "Un *mot* en italique.",
    ""
  ].join("\n");

  it("reads the title, the scenes and their paragraphs", () => {
    const ch = parseChapter(sample, DEFAULT_NUMBERING);
    expect(ch.name).toBe("Le départ");
    expect(ch.scenes.map((s) => s.title)).toEqual(["Arrivée au port", "…"]);
    expect(ch.scenes[0].paragraphs).toEqual(["Premier paragraphe.", "— Dialogue, dit-elle. suite de la même ligne"]);
    expect(ch.scenes[1].paragraphs).toEqual(["Un *mot* en italique."]);
  });

  it("gives an untitled chapter and untitled scenes the default title", () => {
    const ch = parseChapter("# Chapitre 1 – …\n\n## -1- …\n\ntexte\n", DEFAULT_NUMBERING);
    expect(ch.name).toBe("…");
    expect(ch.scenes[0].title).toBe("…");
    expect(parseChapter("#\n\n##\n\nx\n", DEFAULT_NUMBERING)).toEqual({ name: "…", scenes: [{ title: "…", paragraphs: ["x"] }] });
  });

  it("copes with Windows line endings and a missing title", () => {
    const ch = parseChapter("## -1- Seule\r\n\r\nTexte\r\n", DEFAULT_NUMBERING);
    expect(ch).toEqual({ name: "…", scenes: [{ title: "Seule", paragraphs: ["Texte"] }] });
  });

  it("puts text found before the first scene in an untitled scene, and reads an empty chapter", () => {
    expect(parseChapter("# Chapitre 2 – Vide\n\nOrphelin.\n", DEFAULT_NUMBERING).scenes).toEqual([{ title: "…", paragraphs: ["Orphelin."] }]);
    expect(parseChapter("# Chapitre 2 – Vide\n", DEFAULT_NUMBERING)).toEqual({ name: "Vide", scenes: [] });
  });

  it("leaves numbers alone when numbering is off for that level", () => {
    const ch = parseChapter("# Chapitre 2 – Titre\n\n## -3- Scène\n", { chapter: null, scene: "-{n}- " });
    expect(ch.name).toBe("Chapitre 2 – Titre");
    expect(ch.scenes[0].title).toBe("Scène");
  });

  it("keeps a hard line break (two trailing spaces)", () => {
    expect(parseChapter("## s\n\nvers un  \nvers deux\n", DEFAULT_NUMBERING).scenes[0].paragraphs).toEqual(["vers un\nvers deux"]);
  });
});

describe("inline Markdown", () => {
  it("renders emphasis, strong and escapes", () => {
    expect(parseInline("a *b* **c** \\*d\\*")).toEqual([
      { text: "a " },
      { text: "b", em: true },
      { text: " " },
      { text: "c", strong: true },
      { text: " *d*" }
    ]);
  });

  it("treats an unclosed marker as literal text", () => {
    expect(plainText("un * solitaire")).toBe("un * solitaire");
    expect(parseInline("a *b").map((s) => [s.text, s.em])).toEqual([
      ["a ", undefined],
      ["*b", undefined]
    ]);
  });

  it("turns a newline into a line break and counts text without marks", () => {
    expect(parseInline("a\nb").map((s) => s.br ?? s.text)).toEqual(["a", true, "b"]);
    expect(plainText("**Gras** et *italique*")).toBe("Gras et italique");
  });
});

// Real-text check against the private test project (outside the repository,
// never committed): set PV_FIXTURE to its folder to run it.
const fixture = process.env.PV_FIXTURE;
describe.skipIf(!fixture || !existsSync(fixture!))("real test project (PV_FIXTURE)", () => {
  it("every chapter file reads as numbered, titled and non-empty", () => {
    const styles = existsSync(join(fixture!, "resources", "styles.yaml")) ? readFileSync(join(fixture!, "resources", "styles.yaml"), "utf8") : null;
    const { numbering } = parseNumbering(styles);
    const files = readdirSync(fixture!).filter((f) => f.endsWith(".md")).sort();
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const ch = parseChapter(readFileSync(join(fixture!, f), "utf8"), numbering);
      expect(ch.scenes.length, f).toBeGreaterThan(0);
      for (const s of ch.scenes) expect(s.paragraphs.length, f).toBeGreaterThan(0);
      expect(ch.name, f).not.toMatch(/^Chapitre \d+/); // prefix removed
    }
  });
});

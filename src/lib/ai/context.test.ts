import { describe, expect, it } from "vitest";
import { contextFor, historyTurn, systemPrompt, userTurn, type NovelView } from "./context";
import { effortFor, offeredModels, specOf, KNOWN_MODELS } from "./models";

const view = (over: Partial<NovelView> = {}): NovelView => ({
  projectTitle: "Mon roman",
  chapters: [
    {
      id: "c1",
      name: "Début",
      unloaded: false,
      scenes: [
        { id: "s1", title: "Le port", paragraphs: ["Un.", "Deux."] },
        { id: "star", title: "*", kind: "asterism", paragraphs: [] },
        { id: "s2", title: "La lettre", paragraphs: ["Trois."] }
      ]
    },
    { id: "c2", name: "Suite", unloaded: false, scenes: [{ id: "s3", title: "Plus tard", paragraphs: ["Quatre."] }] },
    { id: "c3", name: "En ligne", unloaded: true, scenes: [] }
  ],
  currentChapterId: "c1",
  currentSceneId: "s1",
  showChapterTitles: true,
  noChapters: false,
  ...over
});

describe("what the assistant is shown", () => {
  it("the selection as it is, nothing without one", () => {
    expect(contextFor("selection", view(), "  un passage  ")).toEqual({ text: "un passage", label: "la sélection" });
    expect(contextFor("selection", view(), "   ")).toBeNull();
  });

  it("the scene the cursor is in, with its title", () => {
    expect(contextFor("scene", view(), "")).toEqual({ text: "## Le port\n\nUn.\n\nDeux.", label: "la scène « Le port »" });
    expect(contextFor("scene", view({ currentSceneId: "star" }), "")).toBeNull(); // an asterism is not a scene
    expect(contextFor("scene", view({ currentSceneId: "" }), "")).toBeNull();
  });

  it("the chapter, with the asterisms between its scenes", () => {
    expect(contextFor("chapter", view(), "")?.text).toBe("# Début\n\n## Le port\n\nUn.\n\nDeux.\n\n*\n\n## La lettre\n\nTrois.");
  });

  it("the whole novel: its title, every chapter that can be read, no chapter that is only online", () => {
    const text = contextFor("novel", view(), "")!.text;
    expect(text.startsWith("# Mon roman\n\n# Début")).toBe(true);
    expect(text).toContain("# Suite");
    expect(text).not.toContain("En ligne");
  });

  it("hides the chapter titles when the project does", () => {
    expect(contextFor("chapter", view({ showChapterTitles: false }), "")?.text.startsWith("## Le port")).toBe(true);
    const flat = contextFor("chapter", view({ noChapters: true }), "")!;
    expect(flat.text.startsWith("## Le port")).toBe(true);
    expect(flat.label).toBe("le texte");
  });

  it("has nothing to send when no chapter can be read", () => {
    expect(contextFor("chapter", view({ currentChapterId: "c3" }), "")).toBeNull();
    expect(contextFor("novel", view({ chapters: [] }), "")).toBeNull();
  });
});

describe("the conversation", () => {
  it("carries the text with the latest request only", () => {
    const ctx = { text: "Un.", label: "la scène « Le port »" };
    expect(userTurn("Plus sombre ?", ctx)).toBe('<texte portée="la scène « Le port »">\nUn.\n</texte>\n\nPlus sombre ?');
    expect(historyTurn("Plus sombre ?", ctx)).toBe("[Texte joint : la scène « Le port »]\n\nPlus sombre ?");
    expect(userTurn("Bonjour", null)).toBe("Bonjour");
    expect(historyTurn("Bonjour", null)).toBe("Bonjour");
  });

  it("tells the assistant it only suggests", () => {
    const prompt = systemPrompt("Mon roman");
    expect(prompt).toContain("« Mon roman »");
    expect(prompt).toContain("Tu ne peux pas modifier le texte");
    expect(systemPrompt("")).not.toContain("s'intitule");
  });
});

describe("the models", () => {
  it("offers the known models the API lists, or all the known ones when it cannot be asked", () => {
    expect(offeredModels(["claude-sonnet-5-5", "claude-opus-5-5", "claude-inconnu"]).map((m) => m.id)).toEqual(["claude-sonnet-5-5", "claude-opus-5-5"]);
    expect(offeredModels(null)).toEqual(KNOWN_MODELS);
    expect(offeredModels(["rien-de-connu"])).toEqual(KNOWN_MODELS);
  });

  it("keeps the effort asked for when the model has it, else the model's default, and none where there is no such setting", () => {
    expect(effortFor("claude-opus-5-5", "max")).toBe("max");
    expect(effortFor("claude-opus-5-5", null)).toBe("medium");
    expect(effortFor("claude-haiku-4-5", "high")).toBeNull();
    expect(effortFor("claude-inconnu", "high")).toBeNull();
    expect(specOf("claude-sonnet-5-5")?.label).toBe("Sonnet 5.5");
  });
});

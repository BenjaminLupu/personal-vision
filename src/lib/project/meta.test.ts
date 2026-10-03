import { describe, expect, it } from "vitest";
import { parseProjectMeta, serializeProjectMeta } from "./meta";

describe("the project's settings", () => {
  it("have no title when the file is missing, empty, unreadable or has none", () => {
    expect(parseProjectMeta(null).title).toBe("");
    expect(parseProjectMeta("").title).toBe("");
    expect(parseProjectMeta("autre: 1\n").title).toBe("");
    expect(parseProjectMeta("title: [oups\n").title).toBe("");
    expect(parseProjectMeta("title: 12\n").title).toBe("");
  });

  it("keep a title as typed, whatever it holds", () => {
    for (const title of ["Le Grand Jeu", "Un « titre »: avec deux-points # et guillemets \"x\"", "  espaces  ", "ligne\nsuite", "yes", "123"]) {
      expect(parseProjectMeta(serializeProjectMeta(title)).title).toBe(title);
    }
  });
});

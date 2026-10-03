import { describe, expect, it } from "vitest";
import { dateStamp, defaultExportName, safeFileName } from "./run";

describe("the name proposed for the exported file", () => {
  it("is the title of the project, or the folder's name, and the date", () => {
    const day = new Date(2026, 9, 3, 15, 40);
    expect(dateStamp(day)).toBe("2026-10-03");
    expect(defaultExportName("Le Grand Jeu", "le-grand-jeu", day)).toBe("Le Grand Jeu - 2026-10-03.docx");
    expect(defaultExportName("  ", "mon-roman", day)).toBe("mon-roman - 2026-10-03.docx");
    expect(defaultExportName("", "", day)).toBe("roman - 2026-10-03.docx");
  });

  it("holds nothing a file name cannot", () => {
    expect(safeFileName('Qui ? "Moi" : <toi>/lui')).toBe("Qui - -Moi- - -toi--lui");
    expect(safeFileName("Fin...")).toBe("Fin");
  });
});

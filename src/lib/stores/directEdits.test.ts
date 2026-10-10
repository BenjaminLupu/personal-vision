import { describe, expect, it } from "vitest";
import { directEdits } from "./directEdits.svelte";

describe("the chapters changed directly while Claude was working", () => {
  it("keeps the text a chapter had the first time, however many times it is written", () => {
    directEdits.clear();
    directEdits.note("03-a.md", "avant");
    directEdits.note("03-a.md", "pendant");
    directEdits.note("04-b.md", "autre");
    expect(directEdits.list).toEqual([
      { filename: "03-a.md", before: "avant" },
      { filename: "04-b.md", before: "autre" }
    ]);
    directEdits.clear();
    expect(directEdits.list).toEqual([]);
  });
});
